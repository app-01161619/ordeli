if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("./sw.js?v=2026-09-16-01");
      try { await registration.update(); } catch (_) {}
    } catch (_) {}
  });

  // clients.claim() on the new worker takes over network requests immediately,
  // but an already-open tab keeps running the JS it already loaded until it
  // reloads. Prompt rather than force-reload, since a silent reload could
  // wipe out an in-progress order form or scan.
  let hasReloadedForUpdate = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hasReloadedForUpdate) return;
    if (!navigator.serviceWorker.controller) return; // first-ever activation, not an update
    const banner = document.createElement("div");
    banner.className = "ordeli-update-banner";
    banner.innerHTML = `<span>A new version of Ordeli is ready.</span><button type="button">Refresh</button>`;
    banner.querySelector("button").addEventListener("click", () => {
      hasReloadedForUpdate = true;
      window.location.reload();
    });
    document.body.appendChild(banner);
  });
}
