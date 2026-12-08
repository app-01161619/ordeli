import { logoMark, ILLUSTRATIONS } from "/js/illustrations.js";
import { celebrate } from "/js/delight.js";

// Prefer the copy hosted with the app (created by scripts/vendor-libs.mjs); fall back to the public CDN.
async function loadCreateClient() {
  try {
    if (!window.supabase?.createClient) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/vendor/supabase.umd.js";
        script.onload = resolve;
        script.onerror = () => { script.remove(); reject(new Error("not hosted")); };
        document.head.appendChild(script);
      });
    }
    if (window.supabase?.createClient) return window.supabase.createClient;
  } catch (_) {}
  return (await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.115.0/+esm")).createClient;
}
const createClient = await loadCreateClient();

const SUPABASE_URL = "https://kbgdxhshxkhuelbxlggc.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_KJDx4oVgNF6z_5SYvyI-uw_h58jlimx";

const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  }
);

const $ = (id) => document.getElementById(id);

// A missing coordinate arrives as null. Number(null) is 0, which would wrongly look like a real location.
function hasCoordinate(value) {
  return value !== null && value !== undefined && String(value).trim() !== "" && Number.isFinite(Number(value));
}

// Friendly in-page dialogs instead of the blocking browser alert/confirm.
function openCustomerDialog({ message, confirmText = "OK", cancelText = "Cancel", showCancel = true, danger = false }) {
  return new Promise((resolve) => {
    const previouslyFocused = document.activeElement;
    const backdrop = document.createElement("div");
    backdrop.className = "cust-dialog-backdrop";
    const dialog = document.createElement("form");
    dialog.className = "cust-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", String(message).slice(0, 80));
    const text = document.createElement("p");
    text.textContent = String(message ?? "");
    const actions = document.createElement("div");
    actions.className = "cust-dialog-actions";
    let cancelButton = null;
    if (showCancel) {
      cancelButton = document.createElement("button");
      cancelButton.type = "button";
      cancelButton.className = "secondary-button";
      cancelButton.textContent = cancelText;
      actions.appendChild(cancelButton);
    }
    const okButton = document.createElement("button");
    okButton.type = "submit";
    okButton.textContent = confirmText;
    if (danger) okButton.classList.add("cust-dialog-danger");
    actions.appendChild(okButton);
    dialog.append(text, actions);
    backdrop.appendChild(dialog);
    const onKey = (event) => {
      if (event.key === "Escape" && showCancel) { event.preventDefault(); finish(false); }
    };
    const finish = (value) => {
      document.removeEventListener("keydown", onKey, true);
      backdrop.remove();
      try { previouslyFocused?.focus?.(); } catch (_) {}
      resolve(value);
    };
    dialog.addEventListener("submit", (event) => { event.preventDefault(); finish(true); });
    cancelButton?.addEventListener("click", () => finish(false));
    backdrop.addEventListener("mousedown", (event) => { if (event.target === backdrop && showCancel) finish(false); });
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(backdrop);
    okButton.focus();
  });
}
function askConfirm(message, options = {}) { return openCustomerDialog({ ...options, message, showCancel: true }); }
function showNotice(message) { return openCustomerDialog({ message, showCancel: false }); }

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
let trackingPayload = null;
let trackingOrderVisible = false;
let fulfillmentState = null;
let fulfillmentBusy = false;
let paymentProofState = null;
let paymentProofBusy = false;
let customerReviewState = null;
let selectedReviewRating = 0;
let customerReviewBusy = false;
let customerCancellationState = null;
let customerCancellationBusy = false;
let customerRescheduleBusy = false;

function getTrackingToken() {
  const pathname = window.location.pathname.replace(/\/+$/, "");
  const queryToken = new URLSearchParams(window.location.search).get("token");
  if (queryToken) return queryToken;

  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const hashToken = hashParams.get("token");
  if (hashToken) return hashToken;

  const match = pathname.match(/^\/t\/([^/]+)$/i);
  if (match) {
    try { return decodeURIComponent(match[1]); }
    catch { return null; }
  }
  return window.__ORDELI_TRACKING_TOKEN || null;
}

function formatDateTime(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-PH", {
    month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit"
  }).format(d);
}

function paymentTypeLabel(type) {
  switch (type) {
    case "downpayment": return "Downpayment";
    case "additional": return "Additional Payment";
    case "balance": return "Payment Proof";
    default: return "Payment";
  }
}

function paymentStatusLabel(entry) {
  if (entry.proof_status === "pending_verification") return "Pending Verification";
  if (entry.proof_status === "rejected") return "Rejected";
  return "Confirmed";
}

function renderPaymentHistory(history) {
  const list = $("paymentHistoryList");
  const empty = $("paymentHistoryEmpty");
  if (!list || !empty) return;
  list.replaceChildren();
  const entries = Array.isArray(history) ? history : [];
  empty.hidden = entries.length > 0;
  if (!entries.length) return;
  const fragment = document.createDocumentFragment();
  entries.forEach((entry) => {
    const row = document.createElement("div");
    row.className = `payment-history-row ${entry.proof_status === "rejected" ? "is-rejected" : ""}`;
    const main = document.createElement("div");
    const title = document.createElement("strong");
    const sourceLabel = entry.source === "customer" ? "Uploaded by you" : `Added by ${trackingPayload?.shop?.name || "shop"}`;
    const methodLabel = entry.payment_method ? ` · ${entry.payment_method.replaceAll("_", " ")}` : "";
    title.textContent = `${sourceLabel}${methodLabel}`;
    const meta = document.createElement("span");
    meta.textContent = `${paymentTypeLabel(entry.payment_type)} · ${paymentStatusLabel(entry)}${entry.created_at ? ` · ${formatDateTime(entry.created_at)}` : ""}`;
    main.append(title, meta);
    const amount = document.createElement("strong");
    amount.className = "payment-history-amount";
    amount.textContent = formatPrice(entry.amount);
    row.append(main, amount);
    if (entry.proof_status === "rejected" && entry.rejection_reason) {
      const reason = document.createElement("p");
      reason.textContent = `Reason: ${entry.rejection_reason}`;
      row.appendChild(reason);
    }
    fragment.appendChild(row);
  });
  list.appendChild(fragment);
}

function formatPrice(value) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency", currency: "PHP"
  }).format(Number(value) || 0);
}

async function loadCustomerMedia(type, imageEl, wrapEl) {
  if (!imageEl || !wrapEl) return;
  const token = getTrackingToken();
  if (!token) return;
  try {
    const response = await fetch(`/api/customer-media?token=${encodeURIComponent(token)}&type=${encodeURIComponent(type)}`, { cache: "no-store" });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.url) { if (type !== "shop-logo") wrapEl.hidden = true; return; }
    imageEl.src = data.url;
    wrapEl.hidden = false;
    wrapEl.classList.add("has-image");
  } catch (_) { if (type !== "shop-logo") wrapEl.hidden = true; }
}

function trackingProductionStatusLabel(value) {
  switch (value) {
    case "completed": return "Completed";
    case "cancelled": return "Cancelled";
    case "pending": return "Pending";
    default: return "In Progress";
  }
}

function trackingPaymentStatusLabel(value) {
  switch (value) {
    case "fully_paid": return "Fully Paid";
    case "partially_paid": return "Partially Paid";
    case "pending_verification": return "Payment Pending Verification";
    case "rejected": return "Payment Proof Rejected";
    default: return "Unpaid";
  }
}

function showTrackingContent() {
  $("trackingLoadingState").hidden = true;
  $("trackingErrorState").hidden = true;
  $("trackingContent").hidden = false;
}

function showTrackingError(message) {
  $("trackingLoadingState").hidden = true;
  $("trackingContent").hidden = true;
  $("trackingErrorState").hidden = false;
  $("trackingErrorMessage").textContent = message || "This tracking link could not be loaded.";
}

function shopInitials(name) {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "S";
  return (words[0][0] + (words.length > 1 ? words[1][0] : "")).toUpperCase();
}

// The ring fills to show how far along production is. It animates from empty.
function updateProgressRing(stages, completed, inactive) {
  const ring = $("trackingProgressRing");
  if (!ring) return;
  const total = stages.length;
  if (!total || inactive) { ring.hidden = true; return; }
  const done = stages.filter((stage) => stage.status === "finished").length;
  ring.hidden = false;
  ring.classList.toggle("is-complete", completed || done >= total);
  $("trackingProgressText").textContent = `${done}/${total}`;
  ring.setAttribute("aria-label", `${done} of ${total} steps finished`);
  ring.style.setProperty("--ring", "0");
  window.requestAnimationFrame(() => window.requestAnimationFrame(() => ring.style.setProperty("--ring", String(Math.round((done / total) * 100)))));
}

// A little confetti the first time a customer opens an order that is finished.
function celebrateIfFinished(item, inactive) {
  if (inactive || !item.production_completed) return;
  const token = getTrackingToken();
  const key = `ordeli-celebrated:${token}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch (_) {}
  window.setTimeout(() => celebrate({ y: 0.3, count: 30 }), 450);
}

function decorateTrackingChrome() {
  const brand = document.querySelector(".tracking-brand");
  if (brand && !brand.querySelector(".logo-badge")) brand.insertAdjacentHTML("afterbegin", logoMark());
  const errorIcon = document.querySelector(".tracking-error-icon");
  if (errorIcon) {
    const illustration = document.createElement("div");
    illustration.className = "tracking-error-illo";
    illustration.setAttribute("aria-hidden", "true");
    illustration.innerHTML = ILLUSTRATIONS.search;
    errorIcon.replaceWith(illustration);
  }
}
decorateTrackingChrome();

function renderTrackingStages(stages) {
  const list = $("trackingStageList");
  list.replaceChildren();
  if (!stages.length) {
    const empty = document.createElement("p");
    empty.className = "tracking-stage-empty";
    empty.textContent = "No production stages have been added yet.";
    list.appendChild(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  stages.forEach((stage, index) => {
    const row = document.createElement("div");
    row.className = `tracking-stage-row is-${stage.status || "upcoming"}`;
    row.style.setProperty("--i", String(index));
    const icon = document.createElement("span");
    icon.className = "tracking-stage-icon";
    icon.setAttribute("aria-hidden", "true");
    const body = document.createElement("div");
    body.className = "tracking-stage-body";
    const name = document.createElement("strong");
    name.textContent = stage.name || `Stage ${stage.stage_order || ""}`;
    const status = document.createElement("span");
    status.textContent = stage.status === "finished" ? "Finished" : stage.status === "in_progress" ? "In Progress" : "Upcoming";
    const meta = document.createElement("div");
    meta.className = "tracking-stage-meta";
    meta.append(status);
    if (stage.status === "finished" && stage.finished_at) {
      const finishedAt = document.createElement("time");
      finishedAt.className = "tracking-stage-status-time";
      finishedAt.dateTime = stage.finished_at;
      finishedAt.textContent = formatDateTime(stage.finished_at);
      meta.append(finishedAt);
    }
    body.append(name, meta);

    // Only render the button when Supabase confirms that a proof photo exists.
    if (stage.status === "finished" && stage.has_photo === true) {
      const proofButton = document.createElement("button");
      proofButton.type = "button";
      proofButton.className = "tracking-photo-button";
      proofButton.textContent = "View Photo";
      proofButton.setAttribute("aria-label", `View ${name.textContent} production proof photo`);
      proofButton.addEventListener("click", () => viewCustomerProductionProof(stage.stage_order, proofButton));
      body.appendChild(proofButton);
    }

    row.append(icon, body);
    fragment.appendChild(row);
  });
  list.appendChild(fragment);
}

async function viewCustomerProductionProof(stageOrder, button) {
  const token = getTrackingToken();
  if (!token || !stageOrder || !button) return;
  if (button.dataset.loading === "1") return;

  button.dataset.loading = "1";
  const original = button.textContent;
  button.disabled = true;
  button.textContent = "Loading Photo…";
  try {
    const endpoint = `/api/customer-stage-proof?token=${encodeURIComponent(token)}&stage_order=${encodeURIComponent(Number(stageOrder))}`;
    let data = null;
    let response = await fetch(endpoint, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store"
    }).catch(() => null);

    if (response?.ok) data = await response.json().catch(() => null);

    // Direct hardened RPC fallback keeps the production-proof bucket private
    // when the Worker is unavailable or not configured.
    if (!data?.available || !data?.url) {
      const { data: fallback, error } = await supabase.rpc("get_customer_stage_proof", {
        p_public_token: token,
        p_stage_order: Number(stageOrder)
      });
      if (error) throw error;
      data = fallback;
    }

    if (!data?.available || !data?.url) {
      throw new Error("No proof photo is available for this stage.");
    }

    const viewer = $("customerPhotoViewer");
    const image = $("customerPhotoViewerImage");
    const caption = $("customerPhotoViewerCaption");
    if (!viewer || !image) throw new Error("Photo viewer is unavailable.");
    image.src = data.url;
    image.onload = () => image.classList.add("is-loaded");
    image.onerror = () => image.classList.remove("is-loaded");
    if (caption) caption.textContent = `${data.stage_name || `Stage ${stageOrder}`} · Production proof`;
    if (typeof viewer.showModal === "function") viewer.showModal();
    else viewer.removeAttribute("hidden");
  } catch (error) {
    console.error("Customer production proof failed:", error);
    showNotice(error?.message || "Unable to open the proof photo.");
  } finally {
    button.dataset.loading = "0";
    button.disabled = false;
    button.textContent = original;
  }
}

function renderTrackingOrderItems(items) {
  const list = $("trackingOrderItems");
  list.replaceChildren();
  const fragment = document.createDocumentFragment();
  items.forEach((entry) => {
    const row = document.createElement("div");
    row.className = `tracking-order-item ${entry.cancelled ? "is-cancelled" : ""}`;
    const left = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = entry.product_name || "Product";
    const quantity = document.createElement("span");
    quantity.textContent = ` × ${Number(entry.quantity) || 0}`;
    left.append(name, quantity);
    const status = document.createElement("span");
    status.textContent = trackingProductionStatusLabel(entry.production_status);
    row.append(left, status);
    fragment.appendChild(row);
  });
  list.appendChild(fragment);
}



function formatEventDate(value) {
  if (!value) return "";
  const d = new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat("en-PH", { weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(d);
}

function formatEventTime(start, end) {
  const fmt = (v) => v ? new Intl.DateTimeFormat("en-PH", { hour: "numeric", minute: "2-digit" }).format(new Date(`1970-01-01T${v}`)) : "";
  return `${fmt(start)}${end ? `–${fmt(end)}` : ""}`;
}

function fulfillmentLabel(value) {
  return value === "shop" ? "Pickup at Shop" : value === "location" ? "Pickup at Location" : value === "courier" ? "Courier Delivery" : "Not Selected";
}

function getAvailablePickupEvents(state) {
  const rawEvents = Array.isArray(state?.events)
    ? state.events
    : Array.isArray(trackingPayload?.events)
      ? trackingPayload.events
      : [];

  return rawEvents
    .filter((event) => event?.id)
    .sort((a, b) => {
      const dateA = `${a.event_date || ""}T${a.start_time || "00:00:00"}`;
      const dateB = `${b.event_date || ""}T${b.start_time || "00:00:00"}`;
      return dateA.localeCompare(dateB);
    });
}

function renderFulfillment() {
  const card = $("trackingFulfillmentCard");
  if (!card) return;

  renderCustomerReschedule();

  const state = fulfillmentState || {};
  const activeItems = (trackingPayload?.order_items || []).filter((item) => !item.cancelled);
  const productionComplete = activeItems.length > 0
    ? activeItems.every((item) => item.production_status === "completed")
    : Boolean(state.production_completed);

  card.hidden = !productionComplete;
  if (!productionComplete) return;

  const trackingPayment = trackingPayload?.payment || {};
  const paid = Number(trackingPayment.paid);
  const total = Number(trackingPayment.total);
  const fullyPaid = Number.isFinite(paid) && Number.isFinite(total)
    ? paid >= total
    : Boolean(state.fully_paid);
  const lifecycleBlocked = Boolean(state.handed_over_at || trackingPayload?.order?.handed_over_at);
  const ready = fullyPaid && !lifecycleBlocked;

  const fulfillmentType = state.fulfillment_type || trackingPayload?.order?.fulfillment_type || "not_selected";
  const savedSelection = ["shop", "location", "courier"].includes(fulfillmentType);
  const shop = state.shop || trackingPayload?.shop || {};
  const shopAddress = shop.address || "";
  const shopName = shop.name || "the shop";

  const requirement = $("fulfillmentRequirement");
  const current = $("fulfillmentCurrent");
  const savedContent = $("fulfillmentSavedContent");
  const options = $("fulfillmentOptions");
  const eventPicker = $("fulfillmentEventPicker");
  const branchPicker = $("fulfillmentBranchPicker");
  const branchSelect = $("fulfillmentBranchSelect");
  const saveButton = $("saveFulfillmentButton");
  const notice = $("fulfillmentNotice");
  const statusCard = $("trackingFulfillmentNoticeCard");

  if (statusCard) statusCard.hidden = true;

  // Optional inline notice; older customer markup does not include this element.
  current.textContent = savedSelection ? fulfillmentLabel(fulfillmentType) : "Not selected yet";
  savedContent.replaceChildren();

  if (savedSelection) {
    requirement.textContent = "Your fulfillment method has been saved.";
    options.hidden = true;
    eventPicker.hidden = true;
    if (branchPicker) branchPicker.hidden = true;
    saveButton.hidden = true;
    if (notice) notice.textContent = "";

    const wrapper = document.createElement("div");
    wrapper.className = "fulfillment-saved-message";

    if (fulfillmentType === "shop") {
      const branch = state.pickup_branch || (Array.isArray(state.branches) ? state.branches.find((b) => b.id === state.pickup_branch_id) : null);
      const pickupName = branch?.name || shopName;
      const pickupAddress = branch?.address || shopAddress;
      const latitude = branch?.latitude ?? shop.latitude;
      const longitude = branch?.longitude ?? shop.longitude;
      const message = document.createElement("p");
      message.textContent = `Please pick up your order at ${pickupName}.`;
      const label = document.createElement("span");
      label.className = "fulfillment-detail-label";
      label.textContent = branch ? "Pickup branch" : "Shop address";
      const address = document.createElement("strong");
      address.className = "fulfillment-address-value";
      address.textContent = pickupAddress || "The pickup address is currently unavailable.";
      wrapper.append(message, label, address);
      if (hasCoordinate(latitude) && hasCoordinate(longitude)) {
        const mapLink = document.createElement("a");
        mapLink.className = "fulfillment-map-link";
        mapLink.href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${latitude},${longitude}`)}`;
        mapLink.target = "_blank";
        mapLink.rel = "noopener noreferrer";
        mapLink.textContent = "Open location in Maps";
        wrapper.appendChild(mapLink);
      }
    } else if (fulfillmentType === "location") {
      const events = getAvailablePickupEvents(state);
      const selectedEventId = state.event_id || trackingPayload?.order?.event_id || null;
      const event = state.event || events.find((e) => e.id === selectedEventId) || null;

      const message = document.createElement("p");
      if (event) {
        const location = event.location || event.name || "the pickup location";
        const date = formatEventDate(event.event_date);
        const time = formatEventTime(event.start_time, event.end_time);
        message.textContent = `Please pick up your order at ${location}${date ? ` on ${date}` : ""}${time ? ` from ${time}` : ""}.`;
      } else {
        message.textContent = "Your pickup location has been saved, but the event details are unavailable right now.";
      }
      wrapper.append(message);
    } else if (fulfillmentType === "courier") {
      const message = document.createElement("p");
      message.textContent = "Thank you for your purchase!";
      const delivery = document.createElement("p");
      delivery.textContent = `Please wait for ${shopName} to contact you to arrange your delivery.`;
      wrapper.append(message, delivery);
    }

    savedContent.appendChild(wrapper);
    savedContent.hidden = false;
    savedContent.removeAttribute("hidden");
    return;
  }

  savedContent.hidden = true;
  options.hidden = !ready;
  eventPicker.hidden = true;
  if (branchPicker) branchPicker.hidden = true;
  if (branchSelect) branchSelect.replaceChildren();
  saveButton.hidden = !ready;

  if (!ready) {
    requirement.textContent = lifecycleBlocked
      ? "This order has already been handed over."
      : fullyPaid
        ? "Your order is ready for fulfillment selection."
        : "Production is complete. Fulfillment options will unlock after payment is fully confirmed.";
    if (notice) notice.textContent = "";
    return;
  }

  requirement.textContent = "Your order is ready for fulfillment selection.";
  if (notice) notice.textContent = "";
  document.querySelectorAll("input[name='fulfillmentType']").forEach((r) => { r.checked = false; });

  const branches = Array.isArray(state.branches) ? state.branches.filter((branch) => branch?.id && branch.is_active !== false) : [];
  if (branchPicker && branchSelect) {
    branchSelect.replaceChildren();
    if (branches.length) {
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "Choose a branch";
      branchSelect.appendChild(placeholder);
      branches.forEach((branch) => {
        const option = document.createElement("option");
        option.value = branch.id;
        option.textContent = `${branch.name} · ${branch.address}`;
        branchSelect.appendChild(option);
      });
      branchPicker.hidden = false;
    } else {
      branchPicker.hidden = true;
    }
  }

  const select = $("fulfillmentEventSelect");
  if (select) {
    select.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Choose an event";
    select.appendChild(placeholder);

    getAvailablePickupEvents(state).forEach((event) => {
      if (!event?.id) return;
      const option = document.createElement("option");
      option.value = event.id;
      option.textContent = `${event.name || event.location || "Pickup event"} · ${formatEventDate(event.event_date)}${event.start_time ? ` · ${formatEventTime(event.start_time, event.end_time)}` : ""}`;
      option.dataset.location = event.location || "";
      select.appendChild(option);
    });
  }
}

function renderCustomerReschedule() {
  const box = $("customerRescheduleBox");
  const select = $("customerRescheduleEventSelect");
  if (!box || !select) return;
  const state = fulfillmentState || {};
  const eligible = state.pickup_status === "unclaimed" && state.fulfillment_type === "location" && !state.handed_over_at;
  box.hidden = !eligible;
  if (!eligible) return;

  select.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Choose a new event";
  select.appendChild(placeholder);
  const events = (state.events || []).filter(event => event.id && event.id !== state.event?.id);
  events.forEach(event => {
    const option = document.createElement("option");
    option.value = event.id;
    option.textContent = `${event.name} · ${formatEventDate(event.event_date)}${event.start_time ? ` · ${formatEventTime(event.start_time, event.end_time)}` : ""}`;
    select.appendChild(option);
  });
  if (!events.length) {
    select.disabled = true;
    $("customerRescheduleButton").disabled = true;
    $("customerRescheduleMessage").textContent = "There are no other upcoming pickup events available right now.";
  } else {
    select.disabled = false;
    $("customerRescheduleButton").disabled = false;
    $("customerRescheduleMessage").textContent = "";
  }
}

async function rescheduleCustomerPickup() {
  if (customerRescheduleBusy) return;
  const token = getTrackingToken();
  const eventId = $("customerRescheduleEventSelect")?.value || "";
  if (!token) return;
  if (!eventId) { $("customerRescheduleMessage").textContent = "Choose a new pickup event."; return; }
  customerRescheduleBusy = true;
  const button = $("customerRescheduleButton");
  if (button) { button.disabled = true; button.textContent = "Rescheduling…"; }
  $("customerRescheduleMessage").textContent = "Updating your pickup schedule…";
  try {
    const { error } = await supabase.rpc("reschedule_customer_pickup", {
      p_public_token: token,
      p_new_event_id: eventId
    });
    if (error) throw error;
    $("customerRescheduleMessage").textContent = "Pickup rescheduled successfully.";
    await loadCustomerTracking(token);
    await loadCustomerFulfillment(token);
  } catch (error) {
    console.error("Customer pickup reschedule failed:", error);
    $("customerRescheduleMessage").textContent = error?.message || "Unable to reschedule pickup.";
  } finally {
    customerRescheduleBusy = false;
    if (button) { button.disabled = false; button.textContent = "Reschedule Pickup"; }
  }
}

async function loadCustomerPaymentProof(publicToken) {
  try {
    const { data, error } = await supabase.rpc("get_customer_payment_proof", { p_public_token: publicToken });
    if (error) throw error;
    const trackingRemaining = Number(trackingPayload?.payment?.remaining);
    const trackingLifecycleBlocked = Boolean(trackingPayload?.order?.cancelled_at || trackingPayload?.order?.handed_over_at);
    paymentProofState = {
      ...(data || {}),
      remaining: Number.isFinite(trackingRemaining) ? trackingRemaining : Number(data?.remaining) || 0,
      eligible: !trackingLifecycleBlocked && (Number.isFinite(trackingRemaining) ? trackingRemaining > 0 : Boolean(data?.eligible))
    };
    renderPaymentProof();
  } catch (error) {
    console.error("Customer payment proof load failed:", error);
    paymentProofState = {
      remaining: Number(trackingPayload?.payment?.remaining) || 0,
      eligible: Boolean(Number(trackingPayload?.payment?.remaining) > 0),
      pending_verification: false,
      rejected: false,
      rejection_reason: null
    };
    renderPaymentProof();
  }
}

function revokePaymentPreview() {
  const preview = $("paymentProofPreview");
  if (preview?.dataset.objectUrl) {
    URL.revokeObjectURL(preview.dataset.objectUrl);
    delete preview.dataset.objectUrl;
  }
  if (preview) preview.removeAttribute("src");
  $("paymentProofPreviewWrap")?.setAttribute("hidden", "");
}

function renderPaymentProof() {
  const addButton = $("addPaymentButton");
  const box = $("paymentProofBox");
  if (!addButton || !box) return;

  const state = paymentProofState || {};
  const payloadRemaining = Number(trackingPayload?.payment?.remaining);
  const remaining = Number.isFinite(payloadRemaining) ? payloadRemaining : (Number(state.remaining) || 0);
  const lifecycleBlocked = Boolean(trackingPayload?.order?.cancelled_at || trackingPayload?.order?.handed_over_at);
  const pendingVerification = Boolean(state.pending_verification);
  const canAddPayment = !lifecycleBlocked && remaining > 0 && !pendingVerification;

  addButton.hidden = lifecycleBlocked || remaining <= 0;
  addButton.disabled = pendingVerification;
  addButton.textContent = pendingVerification ? "Payment Pending" : "Add Payment";

  const pendingNote = $("paymentPendingNote");
  if (pendingNote) {
    const shopName = trackingPayload?.shop?.name || "the shop";
    pendingNote.hidden = !pendingVerification;
    pendingNote.replaceChildren();
    if (pendingVerification) {
      const prefix = document.createTextNode("Your payment is being verified by ");
      const shopStrong = document.createElement("strong");
      shopStrong.textContent = shopName;
      const suffix = document.createTextNode(". Once the payment is verified, the amount will be deducted from your remaining balance.");
      pendingNote.append(prefix, shopStrong, suffix);
    }
  }

  const hint = $("paymentProofHint");
  if (!canAddPayment) {
    box.hidden = true;
    revokePaymentPreview();
    if (hint && !pendingVerification) hint.textContent = "";
    return;
  }

  const history = Array.isArray(trackingPayload?.payment?.history) ? trackingPayload.payment.history : [];
  const latestPayment = history.length ? history[history.length - 1] : null;
  const latestRejected = latestPayment?.proof_status === "rejected";
  if (latestRejected) {
    const reason = latestPayment?.rejection_reason || state.rejection_reason;
    hint.textContent = reason
      ? `Your previous proof was rejected: ${reason}`
      : "Your previous payment proof was rejected. Please submit a new proof.";
  } else {
    hint.textContent = `You can pay any amount up to ${formatPrice(remaining)}. Both the proof photo and amount are required.`;
  }
  $("paymentAmountHint").textContent = `Maximum for this payment: ${formatPrice(remaining)}`;
  $("submitPaymentProofButton").hidden = false;
  $("choosePaymentProofButton").disabled = false;
  $("paymentAmountInput").disabled = false;
}

function openAddPaymentForm() {
  const modal = $("addPaymentModal");
  if (!modal) return;
  const state = paymentProofState || {};
  const remaining = Number.isFinite(Number(trackingPayload?.payment?.remaining))
    ? Number(trackingPayload.payment.remaining)
    : Number(state.remaining) || 0;
  if (remaining <= 0 || state.pending_verification || trackingPayload?.order?.cancelled_at || trackingPayload?.order?.handed_over_at) return;
  paymentProofState = { ...state, eligible: true, remaining };
  const box = $("paymentProofBox");
  const host = $("paymentProofBoxModalHost");
  if (box && host && box.parentElement !== host) host.appendChild(box);
  box.hidden = false;
  renderPaymentProof();
  if (typeof modal.showModal === "function") modal.showModal();
  else modal.removeAttribute("hidden");
  $("paymentAmountInput")?.focus();
}

function closeAddPaymentModal() {
  const modal = $("addPaymentModal");
  if (!modal) return;
  try { if (modal.open && typeof modal.close === "function") modal.close(); else modal.setAttribute("hidden", ""); } catch (_) {}
}

function handlePaymentProofSelection() {
  const input = $("paymentProofFile");
  const file = input?.files?.[0];
  const previewWrap = $("paymentProofPreviewWrap");
  const preview = $("paymentProofPreview");
  const message = $("paymentProofMessage");
  if (!file || !previewWrap || !preview) return;

  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    input.value = "";
    revokePaymentPreview();
    if (message) message.textContent = "Please choose a JPG, PNG, or WebP image.";
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    input.value = "";
    revokePaymentPreview();
    if (message) message.textContent = "Please choose an image smaller than 8 MB.";
    return;
  }

  revokePaymentPreview();
  const objectUrl = URL.createObjectURL(file);
  preview.src = objectUrl;
  preview.dataset.objectUrl = objectUrl;
  previewWrap.hidden = false;
  paymentProofState = { ...(paymentProofState || {}), selected_name: file.name };
  if (message) message.textContent = `Selected: ${file.name}`;
}

async function submitCustomerPaymentProof() {
  if (paymentProofBusy) return;
  const token = getTrackingToken();
  const input = $("paymentProofFile");
  const file = input?.files?.[0];
  const amountInput = $("paymentAmountInput");
  const state = paymentProofState || {};
  const amount = Number(amountInput?.value);

  if (!token) return;
  if (!state.eligible || Number(state.remaining) <= 0) {
    $("paymentProofMessage").textContent = "There is no remaining balance available for payment.";
    return;
  }
  if (state.pending_verification) {
    $("paymentProofMessage").textContent = "A payment proof is already pending seller verification.";
    return;
  }
  if (!file) {
    $("paymentProofMessage").textContent = "Upload the payment proof screenshot first.";
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    $("paymentProofMessage").textContent = "Enter the amount you paid.";
    amountInput?.focus();
    return;
  }
  const remaining = Number(state.remaining);
  if (amount > remaining + 0.000001) {
    $("paymentProofMessage").textContent = `The amount cannot exceed the remaining balance of ${formatPrice(remaining)}.`;
    amountInput?.focus();
    return;
  }
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    $("paymentProofMessage").textContent = "Please choose a JPG, PNG, or WebP image.";
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    $("paymentProofMessage").textContent = "Please choose an image smaller than 8 MB.";
    return;
  }

  paymentProofBusy = true;
  const button = $("submitPaymentProofButton");
  if (button) { button.disabled = true; button.innerHTML = '<span class="button-spinner" aria-hidden="true"></span><span>Submitting…</span>'; }
  $("choosePaymentProofButton").disabled = true;
  amountInput.disabled = true;
  $("paymentProofFile").disabled = true;
  $("clearPaymentProofButton").disabled = true;
  $("paymentProofLoading")?.removeAttribute("hidden");
  $("paymentProofMessage").textContent = "Uploading and submitting your payment proof. Please keep this window open…";

  try {
    const form = new FormData();
    form.set("token", token);
    form.set("amount", amount.toFixed(2));
    form.set("file", file, file.name || "payment-proof");
    const response = await fetch("/api/customer-payment-proof", { method: "POST", body: form });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success) {
      throw new Error(result?.error || "Unable to submit payment proof.");
    }

    input.value = "";
    revokePaymentPreview();
    if (amountInput) amountInput.value = "";
    $("paymentProofMessage").textContent = `Payment proof for ${formatPrice(amount)} submitted. The seller will verify it.`;
    await loadCustomerTracking(token);
    await loadCustomerPaymentProof(token);
    // Close the modal after a successful submission.
    closeAddPaymentModal();
    $("paymentProofBox").hidden = true;
  } catch (error) {
    console.error("Customer payment proof submit failed:", error);
    $("paymentProofMessage").textContent = error?.message || "Unable to submit payment proof.";
  } finally {
    paymentProofBusy = false;
    const currentButton = $("submitPaymentProofButton");
    if (currentButton) { currentButton.disabled = false; currentButton.textContent = "Submit Payment"; }
    $("paymentProofLoading")?.setAttribute("hidden", "");
    $("paymentProofFile").disabled = false;
    $("clearPaymentProofButton").disabled = false;
    const currentState = paymentProofState || {};
    if (!currentState.pending_verification) {
      $("choosePaymentProofButton").disabled = false;
      amountInput.disabled = false;
    }
  }
}


async function loadCustomerPostPurchaseActions(publicToken) {
  try {
    const { data, error } = await supabase.rpc("get_customer_post_purchase_actions", { p_public_token: publicToken });
    if (error) throw error;
    customerReviewState = data?.review || null;
    customerCancellationState = data?.cancellation || null;
    renderCustomerReview();
    renderCustomerCancellation();
  } catch (error) {
    console.error("Customer post-purchase actions load failed:", error);
    customerReviewState = null;
    customerCancellationState = null;
    renderCustomerReview();
    renderCustomerCancellation();
  }
}

function renderCustomerReview() {
  const box = $("customerReviewBox");
  if (!box) return;
  const state = customerReviewState || {};
  box.hidden = !state.available;
  const hint = $("customerReviewHint");
  const button = $("submitCustomerReviewButton");
  if (!state.available) return;
  if (state.submitted) {
    if (hint) hint.textContent = "Thank you. Your review has been submitted.";
    if (button) button.hidden = true;
    document.querySelectorAll("#customerReviewStars button").forEach(b => b.disabled = true);
    $("customerReviewText").disabled = true;
    selectedReviewRating = Number(state.rating || 0);
    setReviewStars(selectedReviewRating);
    if (state.review_text) $("customerReviewText").value = state.review_text;
    return;
  }
  if (hint) hint.textContent = state.reason || "Share your experience with the seller.";
  if (button) button.hidden = false;
}

function setReviewStars(rating) {
  document.querySelectorAll("#customerReviewStars button").forEach(button => {
    button.classList.toggle("is-selected", Number(button.dataset.rating) <= Number(rating));
  });
}

async function submitCustomerReview() {
  if (customerReviewBusy) return;
  const token = getTrackingToken();
  if (!token) return;
  const rating = Number(selectedReviewRating);
  if (!rating || rating < 1 || rating > 5) {
    $("customerReviewMessage").textContent = "Choose a rating from 1 to 5 stars.";
    return;
  }
  customerReviewBusy = true;
  const button = $("submitCustomerReviewButton");
  button.disabled = true;
  $("customerReviewMessage").textContent = "Submitting your review…";
  try {
    const { error } = await supabase.rpc("submit_customer_review", {
      p_public_token: token,
      p_rating: rating,
      p_review_text: $("customerReviewText").value.trim() || null
    });
    if (error) throw error;
    await loadCustomerPostPurchaseActions(token);
    $("customerReviewMessage").textContent = "Thank you for your review.";
  } catch (error) {
    console.error("Customer review submit failed:", error);
    $("customerReviewMessage").textContent = error?.message || "Unable to submit your review.";
  } finally {
    customerReviewBusy = false;
    button.disabled = false;
  }
}

function renderCustomerCancellation() {
  const box = $("customerCancellationBox");
  if (!box) return;
  const state = customerCancellationState || {};
  box.hidden = !state.available;
  if (!state.available) return;
  $("customerCancellationHint").textContent = state.hint || "This item is still eligible for cancellation.";
  if (state.cancelled) {
    box.hidden = false;
    $("customerCancelItemButton").hidden = true;
    $("customerCancellationHint").textContent = "This item has been cancelled.";
  }
}

async function cancelCustomerItem() {
  if (customerCancellationBusy) return;
  const token = getTrackingToken();
  if (!token) return;
  const confirmed = await askConfirm("Cancel this product from the order? This cannot be undone.", { confirmText: "Cancel product", cancelText: "Keep it", danger: true });
  if (!confirmed) return;
  customerCancellationBusy = true;
  const button = $("customerCancelItemButton");
  button.disabled = true;
  $("customerCancellationMessage").textContent = "Cancelling…";
  try {
    const { error } = await supabase.rpc("cancel_customer_order_item", {
      p_public_token: token,
      p_reason: "Customer cancelled from tracking page"
    });
    if (error) throw error;
    await loadCustomerTracking(token);
    await loadCustomerPostPurchaseActions(token);
    $("customerCancellationMessage").textContent = "This item has been cancelled.";
  } catch (error) {
    console.error("Customer item cancellation failed:", error);
    $("customerCancellationMessage").textContent = error?.message || "Unable to cancel this item.";
  } finally {
    customerCancellationBusy = false;
    button.disabled = false;
  }
}

async function loadCustomerFulfillment(publicToken) {
  try {
    const { data, error } = await supabase.rpc("get_customer_fulfillment", { p_public_token: publicToken });
    if (error) throw error;
    fulfillmentState = data || null;
    renderFulfillment();
  } catch (error) {
    console.error("Customer fulfillment load failed:", error);
    fulfillmentState = null;
    renderFulfillment();
  }
}

async function saveCustomerFulfillment() {
  if (fulfillmentBusy) return;
  const token = getTrackingToken();
  if (!token) return;
  const choice = document.querySelector("input[name='fulfillmentType']:checked")?.value || "";
  const eventId = choice === "location" ? $("fulfillmentEventSelect")?.value || "" : null;
  const branchId = choice === "shop" ? $("fulfillmentBranchSelect")?.value || null : null;
  const availableBranches = Array.isArray(fulfillmentState?.branches) ? fulfillmentState.branches : [];
  if (!choice) { $("fulfillmentNotice").textContent = "Choose a fulfillment option."; return; }
  if (choice === "location" && !eventId) { $("fulfillmentNotice").textContent = "Choose a pickup event."; return; }
  if (choice === "shop" && availableBranches.length && !branchId) { const notice=$("fulfillmentNotice"); if (notice) notice.textContent = "Choose a shop branch."; return; }

  fulfillmentBusy = true;
  const button = $("saveFulfillmentButton");
  if (button) { button.disabled = true; button.textContent = "Saving…"; }
  try {
    const { data, error } = await supabase.rpc("set_customer_fulfillment", {
      p_public_token: token,
      p_fulfillment_type: choice,
      p_event_id: eventId,
      p_branch_id: branchId
    });
    if (error) throw error;

    const current = fulfillmentState || {};
    const selectedEvent = choice === "location"
      ? (current.events || []).find((event) => event.id === eventId) || null
      : null;

    fulfillmentState = {
      ...current,
      ...(data || {}),
      fulfillment_type: choice,
      event_id: choice === "location" ? eventId : null,
      event: selectedEvent,
      pickup_branch_id: choice === "shop" ? branchId : null,
      pickup_branch: choice === "shop" ? availableBranches.find((branch) => branch.id === branchId) || null : null,
      shop: current.shop || trackingPayload?.shop || null,
      events: current.events || getAvailablePickupEvents(current),
      pickup_status: choice === "location" ? "scheduled" : "not_scheduled"
    };
    if (trackingPayload?.order) {
      trackingPayload.order.fulfillment_type = choice;
      trackingPayload.order.pickup_status = fulfillmentState.pickup_status;
      trackingPayload.order.event_id = choice === "location" ? eventId : null;
      trackingPayload.order.pickup_branch_id = choice === "shop" ? branchId : null;
    }

    renderFulfillment();

    // Refresh only after the saved state has been rendered. The refresh can update
    // server-side details without reverting the UI to the selection form.
    try {
      const { data: refreshed } = await supabase.rpc("get_customer_fulfillment", { p_public_token: token });
      if (refreshed) {
        fulfillmentState = {
          ...fulfillmentState,
          ...refreshed,
          shop: fulfillmentState.shop || refreshed.shop || trackingPayload?.shop || null,
          events: refreshed.events || fulfillmentState.events || [],
          event: refreshed.event || fulfillmentState.event || null
        };
        renderFulfillment();
      }
    } catch (refreshError) {
      console.warn("Customer fulfillment refresh failed:", refreshError);
    }
  } catch (error) {
    console.error("Customer fulfillment save failed:", error);
    $("fulfillmentNotice").textContent = error?.message || "Unable to save your fulfillment choice.";
  } finally {
    fulfillmentBusy = false;
    if (button) { button.disabled = false; button.textContent = "Save Fulfillment"; }
  }
}


async function switchCustomerToCourier() {
  if (fulfillmentBusy) return;
  const token = getTrackingToken();
  if (!token) return;
  const confirmed = await askConfirm("Switch this order to Courier Delivery instead of pickup?", { confirmText: "Switch to courier" });
  if (!confirmed) return;
  fulfillmentBusy = true;
  const button = $("customerSwitchToCourierButton");
  if (button) { button.disabled = true; button.textContent = "Switching…"; }
  $("customerRescheduleMessage").textContent = "Switching to Courier Delivery…";
  try {
    const { error } = await supabase.rpc("set_customer_fulfillment", { p_public_token: token, p_fulfillment_type: "courier", p_event_id: null });
    if (error) throw error;
    await loadCustomerTracking(token);
    await loadCustomerFulfillment(token);

  } catch (error) {
    console.error("Customer switch to courier failed:", error);
    $("customerRescheduleMessage").textContent = error?.message || "Unable to switch to Courier Delivery.";
  } finally {
    fulfillmentBusy = false;
    if (button) { button.disabled = false; button.textContent = "Switch to Courier Delivery"; }
  }
}

function renderCustomerTracking(payload) {
  showTrackingContent();
  const shop = payload?.shop || {};
  const order = payload?.order || {};
  const item = payload?.item || {};
  const payment = payload?.payment || {};

  $("trackingShopName").textContent = shop.name || "Shop";
  // The shop's logo, or its initials until (or instead of) a logo.
  const logoWrap = $("trackingShopLogoWrap");
  logoWrap.hidden = false;
  logoWrap.classList.remove("has-image");
  logoWrap.dataset.initials = shopInitials(shop.name);
  if (shop.logo_path) loadCustomerMedia("shop-logo", $("trackingShopLogo"), logoWrap);
  $("trackingOrderNumber").textContent = `#${order.order_number ?? "—"}`;
  $("trackingProductName").textContent = item.product_name || "Product";
  $("trackingProductImageWrap").hidden = true;
  if (item.product_image_path) loadCustomerMedia("product-image", $("trackingProductImage"), $("trackingProductImageWrap"));
  $("trackingProductQuantity").textContent = `Quantity: ${Number(item.quantity) || 0}`;

  const itemCancelled = Boolean(item.cancelled_at);
  const orderCancelled = Boolean(order.cancelled_at);
  const productionStatus = itemCancelled ? "Cancelled" : item.production_completed ? "Completed" : "In Progress";
  $("trackingItemStatus").textContent = orderCancelled ? "Order Cancelled" : productionStatus;
  $("trackingItemStatus").className = `tracking-status-badge ${
    orderCancelled || itemCancelled ? "is-cancelled" : productionStatus === "Completed" ? "is-complete" : ""
  }`;

  if (orderCancelled || itemCancelled) {
    $("trackingProductionSummary").textContent = "This order item is no longer active.";
  } else if (item.production_completed) {
    $("trackingProductionSummary").textContent = "All production stages for this item are finished.";
  } else if (!item.production_stages?.length) {
    $("trackingProductionSummary").textContent = "Production stages have not been configured yet.";
  } else {
    $("trackingProductionSummary").textContent = "The production timeline updates as each stage is finished.";
  }

  renderTrackingStages(item.production_stages || []);
  updateProgressRing(item.production_stages || [], Boolean(item.production_completed), itemCancelled || orderCancelled);
  celebrateIfFinished(item, itemCancelled || orderCancelled);
  $("trackingPaymentTotal").textContent = formatPrice(payment.total);
  $("trackingPaymentPaid").textContent = formatPrice(payment.paid);
  $("trackingPaymentRemaining").textContent = formatPrice(payment.remaining);
  $("trackingPaymentStatusText").textContent = trackingPaymentStatusLabel(payment.status);
  renderPaymentHistory(payment.history || []);
  // Payment controls are driven by the latest server-reported remaining balance.
  paymentProofState = { ...(paymentProofState || {}), eligible: Number(payment.remaining) > 0, remaining: Number(payment.remaining) || 0 };
  renderPaymentProof();
  const orderItems = payload?.order_items || [];
  renderTrackingOrderItems(orderItems);
  const isMultiItemOrder = orderItems.length > 1;
  if (!isMultiItemOrder) trackingOrderVisible = false;
  $("trackingViewOrderButton").hidden = !isMultiItemOrder;
  $("trackingOrderCard").hidden = !isMultiItemOrder || !trackingOrderVisible;
  $("trackingViewOrderButton").textContent = trackingOrderVisible ? "Hide My Order" : "View My Order";
}

async function loadCustomerTracking(publicToken) {
  trackingPayload = null;
  trackingOrderVisible = false;
  paymentProofState = null;
  revokePaymentPreview();
  $("trackingLoadingState").hidden = false;
  $("trackingErrorState").hidden = true;
  $("trackingContent").hidden = true;
  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_customer_tracking`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({ p_public_token: publicToken }),
        cache: "no-store",
        signal: controller.signal
      });
    } finally {
      window.clearTimeout(timeoutId);
    }

    const raw = await response.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch (_) {}
    if (!response.ok) {
      throw new Error(data?.message || data?.hint || data?.details || `Tracking request failed (${response.status}).`);
    }
    if (!data) throw new Error("Tracking information is not available.");

    trackingPayload = { ...data, _token: publicToken };
    renderCustomerTracking(trackingPayload);
    await Promise.allSettled([
      loadCustomerFulfillment(publicToken),
      loadCustomerPaymentProof(publicToken),
      loadCustomerPostPurchaseActions(publicToken)
    ]);
  } catch (error) {
    console.error("Customer tracking load failed:", error);
    showTrackingError(error?.name === "AbortError"
      ? "The tracking request timed out. Please tap Refresh and try again."
      : error?.message || "This tracking link could not be loaded.");
  }
}

$("trackingRefreshButton").addEventListener("click", () => {
  const token = getTrackingToken();
  if (token) loadCustomerTracking(token);
});

$("trackingViewOrderButton").addEventListener("click", () => {
  trackingOrderVisible = !trackingOrderVisible;
  if (trackingPayload) renderCustomerTracking(trackingPayload);
});

function bootCustomerTracking() {
  const token = getTrackingToken();
  if (!token) {
    showTrackingError("This tracking link could not be loaded.");
    return;
  }
  loadCustomerTracking(token);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootCustomerTracking, { once: true });
} else {
  bootCustomerTracking();
}


document.querySelectorAll("input[name='fulfillmentType']").forEach((radio) => {
  radio.addEventListener("change", () => {
    const selected = document.querySelector("input[name='fulfillmentType']:checked")?.value;
    $("fulfillmentEventPicker").hidden = selected !== "location";
    const branchPicker = $("fulfillmentBranchPicker");
    const hasBranches = Array.isArray(fulfillmentState?.branches) && fulfillmentState.branches.length > 0;
    if (branchPicker) branchPicker.hidden = !(selected === "shop" && hasBranches);
    const notice = $("fulfillmentNotice");
    if (notice) notice.textContent = "";
  });
});
$("saveFulfillmentButton")?.addEventListener("click", saveCustomerFulfillment);
document.querySelectorAll("#customerReviewStars button").forEach(button => {
  button.addEventListener("click", () => {
    selectedReviewRating = Number(button.dataset.rating);
    setReviewStars(selectedReviewRating);
  });
});
$("submitCustomerReviewButton")?.addEventListener("click", submitCustomerReview);
$("customerCancelItemButton")?.addEventListener("click", cancelCustomerItem);
$("customerRescheduleButton")?.addEventListener("click", rescheduleCustomerPickup);
$("customerSwitchToCourierButton")?.addEventListener("click", switchCustomerToCourier);

$("fulfillmentEventSelect")?.addEventListener("change", () => {
  const option = $("fulfillmentEventSelect").selectedOptions[0];
  const location = option?.dataset.location || "";
});

$("choosePaymentProofButton")?.addEventListener("click", () => $("paymentProofFile")?.click());
$("paymentProofFile")?.addEventListener("change", handlePaymentProofSelection);
$("submitPaymentProofButton")?.addEventListener("click", submitCustomerPaymentProof);
$("addPaymentButton")?.addEventListener("click", openAddPaymentForm);
$("addPaymentModalClose")?.addEventListener("click", closeAddPaymentModal);
$("addPaymentModal")?.addEventListener("click", (event) => {
  if (event.target === event.currentTarget) closeAddPaymentModal();
});
$("addPaymentModal")?.addEventListener("cancel", (event) => { event.preventDefault(); closeAddPaymentModal(); });
$("clearPaymentProofButton")?.addEventListener("click", () => {
  const input = $("paymentProofFile");
  if (input) input.value = "";
  revokePaymentPreview();
  paymentProofState = { ...(paymentProofState || {}), selected_name: "" };
  const message = $("paymentProofMessage");
  if (message) message.textContent = "";
});
function closeCustomerPhotoViewer() {
  const viewer = $("customerPhotoViewer");
  if (!viewer) return;
  try {
    if (typeof viewer.close === "function" && viewer.open) viewer.close();
    else viewer.removeAttribute("open");
  } catch (_) {
    viewer.removeAttribute("open");
  }
}
$("customerPhotoViewerClose")?.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  closeCustomerPhotoViewer();
});
$("customerPhotoViewer")?.addEventListener("click", (event) => {
  if (event.target === event.currentTarget) closeCustomerPhotoViewer();
});
$("customerPhotoViewer")?.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeCustomerPhotoViewer();
});
$("customerPhotoViewer")?.addEventListener("close", () => {
  const image = $("customerPhotoViewerImage");
  if (image) { image.removeAttribute("src"); image.classList.remove("is-loaded"); }
});
