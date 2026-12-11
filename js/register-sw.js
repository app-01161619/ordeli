if ("serviceWorker" in navigator) {
  // Remember whether this page was already controlled by a service worker when it loaded.
  // The very first install also fires "controllerchange" (the new worker claims the page),
  // and that must not be shown to the user as "a new version is ready".
  let hadController = Boolean(navigator.serviceWorker.controller);

  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("./sw.js?v=2026-12-10-01");
      try { await registration.update(); } catch (_) {}
    } catch (_) {}
  });

  // clients.claim() on a new worker takes over network requests immediately,
  // but an already-open tab keeps running the JS it already loaded until it
  // reloads. Prompt rather than force-reload, since a silent reload could
  // wipe out an in-progress order form or scan.
  let hasReloadedForUpdate = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hasReloadedForUpdate) return;
    if (!hadController) { hadController = true; return; } // first-ever activation, not an update
    if (document.querySelector(".ordeli-update-banner")) return;
    const banner = document.createElement("div");
    banner.className = "ordeli-update-banner";
    banner.setAttribute("role", "status");
    const text = document.createElement("span");
    text.textContent = "A new version of Ordelook is ready.";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Refresh";
    button.addEventListener("click", () => {
      hasReloadedForUpdate = true;
      window.location.reload();
    });
    banner.append(text, button);
    document.body.appendChild(banner);
  });
}
