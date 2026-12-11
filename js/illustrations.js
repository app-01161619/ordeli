/*
  Ordelook illustrations and logo.
  Plain inline SVG that takes its colors from the active color theme (see css/style.css, ".illo"),
  so every scene matches the chosen palette in both light and dark mode. No image files, works offline.
*/

const OPEN = '<svg class="illo" viewBox="0 0 200 150" aria-hidden="true" focusable="false">';
const SOFT = '<ellipse class="il-soft" cx="100" cy="84" rx="88" ry="54"/>';
const SPARKS =
  '<path class="il-spark il-twinkle" d="M34 38l2.6 6.4 6.4 2.6-6.4 2.6L34 56l-2.6-6.4L25 47l6.4-2.6z"/>' +
  '<circle class="il-spark il-twinkle il-d1" cx="168" cy="42" r="3.4"/>' +
  '<path class="il-spark il-twinkle il-d2" d="M160 98l1.8 4.4 4.4 1.8-4.4 1.8-1.8 4.4-1.8-4.4-4.4-1.8 4.4-1.8z"/>';
const SHADOW = (rx = 46) => `<ellipse class="il-shadow" cx="100" cy="128" rx="${rx}" ry="7"/>`;
const STAR = (x, y, s) => `<path class="il-accent" transform="translate(${x} ${y}) scale(${s})" d="M0-6 1.8-1.9 6.2-1.6 2.8 1.2 3.8 5.5 0 3.2-3.8 5.5-2.8 1.2-6.2-1.6-1.8-1.9z"/>`;
const wrap = (body) => `${OPEN}${SOFT}${body}${SPARKS}</svg>`;

export const ILLUSTRATIONS = {
  // A parcel with a QR card
  orders: wrap(
    SHADOW() +
    '<g class="il-float">' +
      '<rect class="il-primary" x="60" y="70" width="80" height="52" rx="9"/>' +
      '<rect class="il-strong" x="54" y="54" width="92" height="22" rx="8"/>' +
      '<rect class="il-accent" x="92" y="54" width="16" height="68"/>' +
      '<rect class="il-white" x="108" y="88" width="28" height="28" rx="5"/>' +
      '<rect class="il-strong" x="112" y="92" width="8" height="8" rx="1.5"/>' +
      '<rect class="il-strong" x="124" y="92" width="8" height="8" rx="1.5"/>' +
      '<rect class="il-strong" x="112" y="104" width="8" height="8" rx="1.5"/>' +
      '<rect class="il-primary" x="124" y="104" width="4" height="4"/>' +
      '<rect class="il-primary" x="130" y="109" width="3" height="3"/>' +
    '</g>'
  ),

  // A mug with a steaming heart
  products: wrap(
    SHADOW(40) +
    '<g class="il-float">' +
      '<path class="il-line il-soft-line" d="M88 50c-5-6 5-9 0-15M100 50c-5-6 5-9 0-15M112 50c-5-6 5-9 0-15"/>' +
      '<path class="il-handle" d="M128 74h6a13 13 0 0 1 0 26h-6"/>' +
      '<path class="il-primary" d="M70 62h60v40a18 18 0 0 1-18 18H88a18 18 0 0 1-18-18z"/>' +
      '<rect class="il-strong" x="67" y="57" width="66" height="9" rx="4.5"/>' +
      '<path class="il-accent" transform="translate(100 90) scale(1.6)" d="M0 6C-9-1-7-8-2-8 0-8 0-6 0-5 0-6 0-8 2-8 7-8 9-1 0 6z"/>' +
    '</g>'
  ),

  // A calendar with a pin
  events: wrap(
    SHADOW() +
    '<g class="il-float">' +
      '<rect class="il-white il-stroke" x="54" y="46" width="92" height="76" rx="13"/>' +
      '<path class="il-primary" d="M54 60a13 13 0 0 1 13-13h66a13 13 0 0 1 13 13v8H54z"/>' +
      '<rect class="il-strong" x="76" y="38" width="9" height="16" rx="4.5"/>' +
      '<rect class="il-strong" x="115" y="38" width="9" height="16" rx="4.5"/>' +
      '<circle class="il-muted" cx="76" cy="86" r="4.2"/><circle class="il-muted" cx="94" cy="86" r="4.2"/><circle class="il-muted" cx="112" cy="86" r="4.2"/>' +
      '<circle class="il-muted" cx="76" cy="104" r="4.2"/><circle class="il-primary" cx="94" cy="104" r="4.2"/><circle class="il-muted" cx="112" cy="104" r="4.2"/>' +
      '<path class="il-accent" d="M152 94c0 12-11 22-11 22s-11-10-11-22a11 11 0 0 1 22 0z"/>' +
      '<circle class="il-white" cx="141" cy="94" r="4.4"/>' +
    '</g>'
  ),

  // A phone with message bubbles
  updates: wrap(
    SHADOW(36) +
    '<g class="il-float">' +
      '<rect class="il-white il-stroke" x="72" y="32" width="56" height="92" rx="13"/>' +
      '<rect class="il-muted" x="90" y="38" width="20" height="4" rx="2"/>' +
      '<path class="il-primary" d="M82 56h30a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6H98l-8 7v-7h-8a6 6 0 0 1-6-6V62a6 6 0 0 1 6-6z"/>' +
      '<rect class="il-tintline" x="86" y="62" width="22" height="3.4" rx="1.7"/><rect class="il-tintline" x="86" y="69" width="14" height="3.4" rx="1.7"/>' +
      '<path class="il-accent" d="M118 90H92a6 6 0 0 0-6 6v8a6 6 0 0 0 6 6h4v6l8-6h14a6 6 0 0 0 6-6v-8a6 6 0 0 0-6-6z" transform="translate(-4 -2)"/>' +
      '<path class="il-tick-dark" d="M97 103l4 4 8-8"/>' +
    '</g>'
  ),

  // A speech bubble with five stars
  reviews: wrap(
    SHADOW() +
    '<g class="il-float">' +
      '<path class="il-white il-stroke" d="M58 44h84a12 12 0 0 1 12 12v34a12 12 0 0 1-12 12h-40l-20 18v-18H58a12 12 0 0 1-12-12V56a12 12 0 0 1 12-12z"/>' +
      STAR(70, 74, 1.5) + STAR(87, 74, 1.5) + STAR(104, 74, 1.5) + STAR(121, 74, 1.5) +
      '<path class="il-muted" transform="translate(138 74) scale(1.5)" d="M0-6 1.8-1.9 6.2-1.6 2.8 1.2 3.8 5.5 0 3.2-3.8 5.5-2.8 1.2-6.2-1.6-1.8-1.9z"/>' +
    '</g>'
  ),

  // A clipboard checklist
  production: wrap(
    SHADOW() +
    '<g class="il-float">' +
      '<rect class="il-white il-stroke" x="62" y="38" width="76" height="88" rx="12"/>' +
      '<rect class="il-strong" x="84" y="30" width="32" height="16" rx="6"/>' +
      '<circle class="il-primary" cx="80" cy="66" r="7"/><path class="il-tick" d="M76.5 66l2.6 2.6 4.6-5"/><rect class="il-muted" x="94" y="63" width="32" height="6" rx="3"/>' +
      '<circle class="il-primary" cx="80" cy="88" r="7"/><path class="il-tick" d="M76.5 88l2.6 2.6 4.6-5"/><rect class="il-muted" x="94" y="85" width="26" height="6" rx="3"/>' +
      '<circle class="il-ring" cx="80" cy="110" r="6.2"/><rect class="il-muted" x="94" y="107" width="30" height="6" rx="3"/>' +
    '</g>'
  ),

  // Two teammates
  team: wrap(
    SHADOW(52) +
    '<g class="il-float">' +
      '<circle class="il-primary" cx="84" cy="70" r="17"/><path class="il-primary" d="M52 126a32 32 0 0 1 64 0z"/>' +
      '<circle class="il-accent" cx="128" cy="78" r="14"/><path class="il-accent" d="M102 126a26 26 0 0 1 52 0z"/>' +
      '<circle class="il-white il-stroke" cx="146" cy="52" r="12"/><path class="il-line" d="M146 46v12M140 52h12"/>' +
    '</g>'
  ),

  // Production steps
  stages: wrap(
    SHADOW(60) +
    '<g class="il-float">' +
      '<rect class="il-muted" x="48" y="72" width="104" height="6" rx="3"/>' +
      '<rect class="il-primary" x="48" y="72" width="62" height="6" rx="3"/>' +
      '<circle class="il-primary" cx="52" cy="75" r="11"/><path class="il-tick" d="M47 75l3.4 3.4 6-6.4"/>' +
      '<circle class="il-primary" cx="84" cy="75" r="11"/><path class="il-tick" d="M79 75l3.4 3.4 6-6.4"/>' +
      '<circle class="il-white il-stroke" cx="116" cy="75" r="11"/><circle class="il-accent" cx="116" cy="75" r="4.2"/>' +
      '<circle class="il-white il-stroke-muted" cx="148" cy="75" r="11"/>' +
      '<rect class="il-muted" x="42" y="96" width="20" height="5" rx="2.5"/><rect class="il-muted" x="74" y="96" width="20" height="5" rx="2.5"/><rect class="il-muted" x="106" y="96" width="20" height="5" rx="2.5"/><rect class="il-muted" x="138" y="96" width="20" height="5" rx="2.5"/>' +
    '</g>'
  ),

  // A QR code being scanned
  qr: wrap(
    SHADOW(40) +
    '<g class="il-float">' +
      '<rect class="il-white" x="64" y="40" width="72" height="72" rx="10"/>' +
      '<rect class="il-strong" x="72" y="48" width="18" height="18" rx="3"/><rect class="il-white" x="76" y="52" width="10" height="10" rx="1.5"/><rect class="il-strong" x="79" y="55" width="4" height="4"/>' +
      '<rect class="il-strong" x="110" y="48" width="18" height="18" rx="3"/><rect class="il-white" x="114" y="52" width="10" height="10" rx="1.5"/><rect class="il-strong" x="117" y="55" width="4" height="4"/>' +
      '<rect class="il-strong" x="72" y="86" width="18" height="18" rx="3"/><rect class="il-white" x="76" y="90" width="10" height="10" rx="1.5"/><rect class="il-strong" x="79" y="93" width="4" height="4"/>' +
      '<rect class="il-primary" x="98" y="52" width="6" height="6"/><rect class="il-primary" x="98" y="64" width="6" height="6"/><rect class="il-primary" x="110" y="76" width="6" height="6"/><rect class="il-primary" x="122" y="76" width="6" height="6"/><rect class="il-primary" x="100" y="88" width="6" height="6"/><rect class="il-primary" x="114" y="92" width="14" height="6"/>' +
      '<path class="il-line il-frame" d="M54 58V48a10 10 0 0 1 10-10h10M126 38h10a10 10 0 0 1 10 10v10M146 94v10a10 10 0 0 1-10 10h-10M74 114H64a10 10 0 0 1-10-10V94"/>' +
      '<rect class="il-accent il-scanline" x="58" y="74" width="84" height="4" rx="2"/>' +
    '</g>'
  ),

  // Nothing matched
  search: wrap(
    SHADOW(40) +
    '<g class="il-float">' +
      '<path class="il-handle" d="M118 100l24 24"/>' +
      '<circle class="il-white il-stroke-thick" cx="94" cy="76" r="32"/>' +
      '<circle class="il-soft-fill" cx="94" cy="76" r="23"/>' +
      '<path class="il-line" d="M84 76h20"/>' +
    '</g>'
  )
};

// Used for the dashboard when there are no orders yet.
export const EMPTY_ILLUSTRATIONS = ILLUSTRATIONS;

// The Ordelook mark: a progress ring (the "O") with a marker, inside the scan corners of a QR code.
// The gradient tile behind it comes from CSS (.logo-badge) so it follows the chosen color theme.
export function logoMark(className = "logo-badge") {
  return (
    `<span class="${className}" aria-hidden="true">` +
      '<svg viewBox="0 0 64 64" focusable="false">' +
        '<path class="lm-corners" d="M14 22v-4a4 4 0 0 1 4-4h4M42 14h4a4 4 0 0 1 4 4v4M50 42v4a4 4 0 0 1-4 4h-4M22 50h-4a4 4 0 0 1-4-4v-4"/>' +
        '<path class="lm-ring" d="M42.6 24.2A13 13 0 1 0 45 32"/>' +
        '<circle class="lm-dot" cx="41.2" cy="22.6" r="4.4"/>' +
      '</svg>' +
    '</span>'
  );
}
