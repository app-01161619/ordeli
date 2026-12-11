/* Fills the business name and support email on the legal pages from js/config.js. */
(function () {
  var config = window.ORDELI_CONFIG || {};
  var name = String(config.businessName || "Ordelook").trim() || "Ordelook";
  var email = String(config.supportEmail || "").trim();

  document.querySelectorAll("[data-business-name]").forEach(function (node) { node.textContent = name; });

  document.querySelectorAll("[data-support-email]").forEach(function (node) {
    if (email) {
      node.textContent = email;
      if (node.tagName === "A") node.setAttribute("href", "mailto:" + email);
    } else {
      node.textContent = "our support team (contact details are on the Ordelook app page)";
      if (node.tagName === "A") node.removeAttribute("href");
    }
  });

  document.querySelectorAll("[data-delete-mail]").forEach(function (node) {
    if (!email) { node.hidden = true; return; }
    var subject = encodeURIComponent("Delete my Ordelook account");
    var body = encodeURIComponent("Please delete my Ordelook account and all of its data.\n\nAccount email: ");
    node.setAttribute("href", "mailto:" + email + "?subject=" + subject + "&body=" + body);
  });

  document.querySelectorAll("[data-year]").forEach(function (node) { node.textContent = String(new Date().getFullYear()); });
})();
