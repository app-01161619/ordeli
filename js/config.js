/*
  Ordelook runtime configuration.
  Edit the values below, redeploy, and every page picks them up.
*/
window.ORDELI_CONFIG = Object.freeze({
  /*
    The public web address printed on every customer QR card.
    Use your own domain once it opens the app, for example "https://ordelook.app"
    (no trailing slash). Leave it empty to use whatever address the app is opened from.
    IMPORTANT: set this BEFORE you print QR cards. A card keeps the address it was printed with.
  */
  publicOrigin: "",

  /* Shown on the Privacy Policy, Terms and Delete Account pages, and in the Settings screen. For example "support@ordelook.com". */
  supportEmail: "",

  /* Name shown on legal pages. */
  businessName: "Ordelook"
});
