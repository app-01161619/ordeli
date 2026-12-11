-- ============================================================================
-- Ordelook "business ready" upgrade  (2026-11-07)
--
-- HOW TO RUN: Supabase Dashboard -> SQL Editor -> paste this whole file -> Run.
-- It is safe to run more than once.
--
-- What it adds
--   1. Shop map location becomes optional (latitude / longitude may be empty).
--   2. seller_record_payment_idempotent(): lets payments recorded while offline
--      sync safely. A retry of the same payment can never be recorded twice.
--   3. delete_seller_account_data(): removes a shop and everything it owns in
--      the one safe order (several links between tables are ON DELETE RESTRICT,
--      so a plain "delete the user" fails). Only the server (service_role) can
--      call it. It powers the in-app "Delete my account" button.
--
-- It relies on these functions that already exist in your live database:
--   seller_record_payment(p_order_id, p_amount, p_payment_type)
--   set_seller_payment_method(p_payment_id, p_payment_method)
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1) Shop map location is optional
-- ----------------------------------------------------------------------------
alter table public.sellers add column if not exists shop_latitude  double precision;
alter table public.sellers add column if not exists shop_longitude double precision;
alter table public.sellers alter column shop_latitude  drop not null;
alter table public.sellers alter column shop_longitude drop not null;


-- ----------------------------------------------------------------------------
-- 2) Offline-safe, idempotent payment recording
-- ----------------------------------------------------------------------------
create table if not exists public.offline_payment_syncs (
  client_payment_id uuid primary key,
  seller_id         uuid not null references public.sellers(id) on delete cascade,
  order_id          uuid references public.orders(id) on delete cascade,
  payment_id        uuid references public.payments(id) on delete set null,
  created_at        timestamptz not null default now()
);

create index if not exists offline_payment_syncs_seller_idx
  on public.offline_payment_syncs (seller_id);

alter table public.offline_payment_syncs enable row level security;

revoke all on table public.offline_payment_syncs from anon;
grant select, insert, update on table public.offline_payment_syncs to authenticated;

drop policy if exists offline_payment_syncs_select_own on public.offline_payment_syncs;
create policy offline_payment_syncs_select_own
  on public.offline_payment_syncs for select to authenticated
  using (seller_id = (select auth.uid()));

drop policy if exists offline_payment_syncs_insert_own on public.offline_payment_syncs;
create policy offline_payment_syncs_insert_own
  on public.offline_payment_syncs for insert to authenticated
  with check (seller_id = (select auth.uid()));

drop policy if exists offline_payment_syncs_update_own on public.offline_payment_syncs;
create policy offline_payment_syncs_update_own
  on public.offline_payment_syncs for update to authenticated
  using (seller_id = (select auth.uid()))
  with check (seller_id = (select auth.uid()));


-- Runs as the signed-in seller (SECURITY INVOKER), so every check inside
-- seller_record_payment still applies exactly as before.
create or replace function public.seller_record_payment_idempotent(
  p_client_payment_id uuid,
  p_order_id          uuid,
  p_amount            numeric,
  p_payment_method    text,
  p_payment_type      text default 'additional'
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_seller     uuid := (select auth.uid());
  v_existing   public.offline_payment_syncs%rowtype;
  v_result     jsonb;
  v_payment_id uuid;
begin
  if v_seller is null then
    raise exception 'You must be signed in.' using errcode = '28000';
  end if;
  if p_client_payment_id is null then
    raise exception 'A client payment id is required.';
  end if;
  if p_payment_method is null or p_payment_method not in ('cash', 'bank_transfer', 'digital_wallet') then
    raise exception 'Choose a valid payment method.';
  end if;

  -- Claim the id first. A repeated or concurrent call with the same id waits for
  -- this transaction and then sees the finished result instead of paying twice.
  insert into public.offline_payment_syncs (client_payment_id, seller_id, order_id)
  values (p_client_payment_id, v_seller, p_order_id)
  on conflict (client_payment_id) do nothing;

  select * into v_existing
  from public.offline_payment_syncs
  where client_payment_id = p_client_payment_id;

  if not found or v_existing.seller_id <> v_seller then
    raise exception 'This payment id cannot be used.';
  end if;

  if v_existing.payment_id is not null then
    return jsonb_build_object('payment_id', v_existing.payment_id, 'deduplicated', true);
  end if;

  v_result := to_jsonb(
    public.seller_record_payment(p_order_id, p_amount, coalesce(p_payment_type, 'additional'))
  );
  v_payment_id := nullif(v_result ->> 'payment_id', '')::uuid;
  if v_payment_id is null then
    raise exception 'The payment was not recorded.';
  end if;

  perform public.set_seller_payment_method(v_payment_id, p_payment_method);

  update public.offline_payment_syncs
  set payment_id = v_payment_id
  where client_payment_id = p_client_payment_id;

  return v_result || jsonb_build_object('deduplicated', false);
end;
$$;

revoke all on function public.seller_record_payment_idempotent(uuid, uuid, numeric, text, text) from public, anon;
grant execute on function public.seller_record_payment_idempotent(uuid, uuid, numeric, text, text) to authenticated;


-- ----------------------------------------------------------------------------
-- 3) Safe, complete account deletion (server only)
-- ----------------------------------------------------------------------------
-- Several foreign keys are ON DELETE RESTRICT (orders -> customers / events,
-- order_items -> products / qr_codes, qr_codes -> products), so rows have to be
-- removed in this order. Everything happens in one transaction: if any step
-- fails, nothing is deleted.
--
-- Returns the storage file paths and team-member login ids the server should
-- clean up afterwards.
create or replace function public.delete_seller_account_data(p_seller_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment_paths text[];
  v_stage_paths   text[];
  v_product_paths text[];
  v_logo_path     text;
  v_member_users  uuid[];
begin
  if p_seller_id is null then
    raise exception 'A seller id is required.';
  end if;

  if not exists (select 1 from public.sellers where id = p_seller_id) then
    raise exception 'Seller not found.' using errcode = 'P0002';
  end if;

  -- Collect file paths before the rows disappear.
  select coalesce(array_agg(p.proof_path), '{}') into v_payment_paths
  from public.payments p
  where p.seller_id = p_seller_id and p.proof_path is not null;

  select coalesce(array_agg(sl.proof_photo_path), '{}') into v_stage_paths
  from public.stage_logs sl
  join public.order_items oi on oi.id = sl.order_item_id
  where oi.seller_id = p_seller_id and sl.proof_photo_path is not null;

  select coalesce(array_agg(pr.image_path), '{}') into v_product_paths
  from public.products pr
  where pr.seller_id = p_seller_id and pr.image_path is not null;

  select s.shop_logo_path into v_logo_path
  from public.sellers s
  where s.id = p_seller_id;

  select coalesce(array_agg(m.auth_user_id), '{}') into v_member_users
  from public.production_members m
  where m.seller_id = p_seller_id and m.auth_user_id is not null;

  -- Children first (see the note above about RESTRICT links).
  delete from public.orders    where seller_id = p_seller_id;  -- cascades: items, payments, stage logs, reviews, SMS drafts
  delete from public.qr_codes  where seller_id = p_seller_id;
  delete from public.customers where seller_id = p_seller_id;
  delete from public.events    where seller_id = p_seller_id;
  delete from public.products  where seller_id = p_seller_id;  -- cascades: production stages
  delete from public.sellers   where id = p_seller_id;         -- cascades: branches, team members, the rest

  return jsonb_build_object(
    'payment_proofs',    to_jsonb(v_payment_paths),
    'production_proofs', to_jsonb(v_stage_paths),
    'product_images',    to_jsonb(v_product_paths),
    'shop_logos',        case when v_logo_path is null then '[]'::jsonb else jsonb_build_array(v_logo_path) end,
    'member_user_ids',   to_jsonb(v_member_users)
  );
end;
$$;

revoke all on function public.delete_seller_account_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_seller_account_data(uuid) to service_role;
