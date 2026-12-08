// Readability audit: every visible piece of text, on every main screen, in light and dark, in each color theme.
// Reports text whose contrast against its real background is below WCAG AA (4.5, or 3 for large text).
import { loadChromium, startServer, FAKE_MODULE, sleep } from "./helpers.mjs";
import { buildShowcaseTables, SESSION } from "./fixtures.mjs";

export const AUDIT_FN = () => {
  const parse = (value) => {
    const m = /rgba?\(([^)]+)\)/.exec(value || "");
    if (!m) return null;
    const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const over = (top, bottom) => {
    const a = top.a + bottom.a * (1 - top.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    return { r: (top.r * top.a + bottom.r * bottom.a * (1 - top.a)) / a, g: (top.g * top.a + bottom.g * bottom.a * (1 - top.a)) / a, b: (top.b * top.a + bottom.b * bottom.a * (1 - top.a)) / a, a };
  };
  const lum = ({ r, g, b }) => {
    const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const canvas = parse(getComputedStyle(document.body).backgroundColor);
  const page = canvas && canvas.a > 0 ? canvas : parse(getComputedStyle(document.documentElement).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };

  // Backgrounds under an element, outermost first. A gradient yields several possible colors.
  const backdrops = (el) => {
    let layers = [{ r: page.r, g: page.g, b: page.b, a: 1 }];
    const chain = [];
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) chain.unshift(node);
    for (const node of chain) {
      const cs = getComputedStyle(node);
      const bg = parse(cs.backgroundColor);
      const grad = /gradient\(/.test(cs.backgroundImage) ? [...cs.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((m) => parse(m[0])).filter(Boolean) : null;
      if (grad && grad.length) {
        layers = grad.map((g) => over(g, layers[0]));
      } else if (bg && bg.a > 0) {
        layers = layers.map((base) => over(bg, base));
      }
    }
    return layers;
  };

  const problems = [];
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const textNode = walker.currentNode;
    const text = textNode.nodeValue.replace(/\s+/g, " ").trim();
    if (!text) continue;
    const el = textNode.parentElement;
    if (!el || seen.has(el)) continue;
    if (el.closest("[hidden], script, style, svg, [aria-hidden='true'], .confetti-layer")) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
    let hiddenByAncestor = false;
    for (let n = el; n; n = n.parentElement) { if (getComputedStyle(n).display === "none" || Number(getComputedStyle(n).opacity) === 0) { hiddenByAncestor = true; break; } }
    if (hiddenByAncestor) continue;
    seen.add(el);
    const fg0 = parse(cs.color);
    if (!fg0) continue;
    const size = parseFloat(cs.fontSize);
    const bold = Number(cs.fontWeight) >= 700;
    const large = size >= 24 || (size >= 18.66 && bold);
    const need = large ? 3 : 4.5;
    let worst = Infinity;
    for (const bg of backdrops(el)) {
      const fg = over({ ...fg0, a: fg0.a * (Number(cs.opacity) || 1) }, bg);
      worst = Math.min(worst, ratio(fg, bg));
    }
    if (worst < need - 0.05) {
      const path = (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : el.tagName.toLowerCase());
      problems.push({ ratio: Math.round(worst * 100) / 100, need, text: text.slice(0, 40), el: `${el.tagName.toLowerCase()}${path.startsWith(".") ? path : ""}` + (el.id ? `#${el.id}` : "") });
    }
  }
  return problems;
};

export async function runAudit({ palettes = ["ube"], themes = ["light", "dark"], screens, onlyFirstPalette = [] } = {}) {
  const server = await startServer();
  const browser = await (await loadChromium()).launch();
  const results = [];
  try {
    for (const accent of palettes) for (const theme of themes) for (const screen of screens) {
      if (accent === "__skip__") continue;
      if (palettes.indexOf(accent) > 0 && !onlyFirstPalette.includes(screen.name)) continue;
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
      await context.addInitScript(({ data, session, signedIn, accent, theme }) => {
        window.__fake = { tables: JSON.parse(JSON.stringify(data)), session: signedIn ? session : null };
        if (signedIn) localStorage.setItem("sb-test-auth-token", JSON.stringify(session));
        localStorage.setItem("ordeli-settings-v1", JSON.stringify({ theme, accent, font: "system", textSize: "default", compact: false, paletteVersion: 2 }));
        localStorage.setItem("ordeli-getting-started-dismissed", "true");
      }, { data: screen.tables || buildShowcaseTables(), session: SESSION, signedIn: screen.signedIn !== false, accent, theme });
      const page = await context.newPage();
      await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
      await page.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\//, (r) => r.fulfill({ contentType: "text/javascript", body: FAKE_MODULE }));
      await page.goto(`${server.url}/${screen.hash}`, { waitUntil: "load" });
      await sleep(1700);
      if (screen.prep) await screen.prep(page);
      await sleep(900); // let entrance animations finish so colors are final
      const problems = await page.evaluate(AUDIT_FN);
      results.push({ accent, theme, screen: screen.name, problems });
      await context.close();
    }
  } finally { await browser.close(); await server.close(); }
  return results;
}
