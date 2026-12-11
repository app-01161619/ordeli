/*
  Ordelook theme engine.
  Loaded in <head> so the saved look is applied before the first paint (no flash of the wrong colors).
  Five named color themes, each with a light and a dark version. Dark mode keeps neutral dark gray
  surfaces (never pure black); only the accent colors change with the chosen theme.
*/
(function () {
  "use strict";

  var SETTINGS_KEY = "ordeli-settings-v1";
  var PALETTE_VERSION = 2;

  var PALETTES = {
    ube: {
      name: "Ube",
      light: { primary: "#7A4DFF", strong: "#5B34D9", text: "#5B34D9", tintBg: "#F2EEFF", tintBorder: "#DCD1FF", accent: "#FFB020", accentStrong: "#E69500", accentText: "#8A5300", accentTint: "#FFF3D6", bg: "#F6F4FC", muted: "#F1EEF9", border: "#E6E1F2", borderStrong: "#D3CCE7", ink: "#1E1A2E", inkMuted: "#645C7D", gradA: "#7A4DFF", gradB: "#5330CF" },
      dark: { primary: "#9B7BFF", strong: "#8863F8", text: "#B7A0FF", tint: "rgba(155,123,255,.18)", tintBorder: "rgba(155,123,255,.42)", accent: "#FFC247", gradA: "#4C2FB5", gradB: "#281A6E" }
    },
    mango: {
      name: "Mango",
      light: { primary: "#D0450A", strong: "#B03A08", text: "#B03A08", tintBg: "#FFF0E6", tintBorder: "#FFD6BC", accent: "#7A4DFF", accentStrong: "#5B34D9", accentText: "#5B34D9", accentTint: "#F2EEFF", bg: "#FFF8F1", muted: "#FBF0E5", border: "#F0E2D2", borderStrong: "#E2CFB8", ink: "#2A1C12", inkMuted: "#7A6350", gradA: "#D0450A", gradB: "#A63406" },
      dark: { primary: "#FF8A4C", strong: "#E8651F", text: "#FFA878", tint: "rgba(255,138,76,.18)", tintBorder: "rgba(255,138,76,.42)", accent: "#B79CFF", gradA: "#9A3F0A", gradB: "#5C2506" }
    },
    calamansi: {
      name: "Calamansi",
      light: { primary: "#0D8651", strong: "#0B6D43", text: "#0B6D43", tintBg: "#E6F6EE", tintBorder: "#BFE5D0", accent: "#FFB020", accentStrong: "#E69500", accentText: "#8A5300", accentTint: "#FFF3D6", bg: "#F2F9F5", muted: "#E9F3ED", border: "#D8E9DF", borderStrong: "#BFDBCA", ink: "#12261B", inkMuted: "#54705F", gradA: "#0D8651", gradB: "#0A5E3A" },
      dark: { primary: "#3FCB86", strong: "#22A866", text: "#6FDDA6", tint: "rgba(63,203,134,.18)", tintBorder: "rgba(63,203,134,.42)", accent: "#FFC247", gradA: "#12663F", gradB: "#0A3D26" }
    },
    dagat: {
      name: "Dagat",
      light: { primary: "#0B72C9", strong: "#085A9E", text: "#085A9E", tintBg: "#E8F3FC", tintBorder: "#C4DEF3", accent: "#FF6B5B", accentStrong: "#E5483A", accentText: "#B8281B", accentTint: "#FFEDEA", bg: "#F1F7FC", muted: "#E8F0F8", border: "#D8E5F1", borderStrong: "#BED2E5", ink: "#11202E", inkMuted: "#54697F", gradA: "#0B72C9", gradB: "#07509A" },
      dark: { primary: "#4AA8FF", strong: "#2B8BE6", text: "#7CC0FF", tint: "rgba(74,168,255,.18)", tintBorder: "rgba(74,168,255,.42)", accent: "#FF8E80", gradA: "#0B5C9E", gradB: "#083A66" }
    },
    rosas: {
      name: "Rosas",
      light: { primary: "#D0236B", strong: "#A8184F", text: "#A8184F", tintBg: "#FFEBF3", tintBorder: "#F8C9DD", accent: "#FFB020", accentStrong: "#E69500", accentText: "#8A5300", accentTint: "#FFF3D6", bg: "#FFF6F9", muted: "#FCEDF3", border: "#F3DCE6", borderStrong: "#E6C3D3", ink: "#2A121D", inkMuted: "#7B5566", gradA: "#D0236B", gradB: "#A8184F" },
      dark: { primary: "#FF6FA5", strong: "#E8457F", text: "#FF93BC", tint: "rgba(255,111,165,.18)", tintBorder: "rgba(255,111,165,.42)", accent: "#FFC247", gradA: "#A81E5A", gradB: "#6A1238" }
    }
  };

  var DARK_ON_PRIMARY = "#101216";
  var DEFAULTS = { theme: "system", accent: "ube", font: "system", textSize: "default", compact: false, paletteVersion: PALETTE_VERSION };
  // Settings saved by older versions used these names. "blue" was the old default for everyone, so it moves to the new default.
  var LEGACY_ACCENTS = { blue: "ube", purple: "ube", green: "calamansi", orange: "mango" };

  var ACCENT_VARS = ["--primary", "--primary-strong", "--primary-text", "--primary-rgb", "--on-primary", "--primary-tint-bg", "--primary-tint-border",
    "--accent", "--accent-strong", "--accent-text", "--accent-tint-bg", "--grad-a", "--grad-b", "--shadow-rgb"];
  var NEUTRAL_VARS = ["--text", "--text-muted", "--surface-muted", "--background", "--border", "--border-strong"];

  function rgbOf(hex) {
    var h = String(hex).replace("#", "");
    return parseInt(h.slice(0, 2), 16) + ", " + parseInt(h.slice(2, 4), 16) + ", " + parseInt(h.slice(4, 6), 16);
  }

  function load() {
    var stored = {};
    try { stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") || {}; } catch (e) { stored = {}; }
    var settings = {};
    for (var key in DEFAULTS) settings[key] = DEFAULTS[key];
    for (var k in stored) settings[k] = stored[k];
    if ((stored.paletteVersion || 1) < PALETTE_VERSION) {
      settings.accent = LEGACY_ACCENTS[stored.accent] || (PALETTES[stored.accent] ? stored.accent : DEFAULTS.accent);
      settings.paletteVersion = PALETTE_VERSION;
    }
    if (!PALETTES[settings.accent]) settings.accent = DEFAULTS.accent;
    return settings;
  }

  function effective(settings) {
    if (settings.theme === "dark" || settings.theme === "light") return settings.theme;
    var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    return prefersDark ? "dark" : "light";
  }

  function setVars(root, vars) { for (var name in vars) root.style.setProperty(name, vars[name]); }

  function apply(settings) {
    var root = document.documentElement;
    var palette = PALETTES[settings.accent] || PALETTES[DEFAULTS.accent];
    var mode = effective(settings);
    var vars;
    if (mode === "dark") {
      var d = palette.dark;
      vars = {
        "--primary": d.primary, "--primary-strong": d.strong, "--primary-text": d.text, "--primary-rgb": rgbOf(d.primary),
        "--on-primary": DARK_ON_PRIMARY, "--primary-tint-bg": d.tint, "--primary-tint-border": d.tintBorder,
        "--accent": d.accent, "--accent-strong": d.accent, "--accent-text": d.accent,
        "--accent-tint-bg": "rgba(" + rgbOf(d.accent) + ", .16)", "--grad-a": d.gradA, "--grad-b": d.gradB, "--shadow-rgb": "0, 0, 0"
      };
      // Neutral dark grays come from the stylesheet.
      NEUTRAL_VARS.forEach(function (name) { root.style.removeProperty(name); });
    } else {
      var l = palette.light;
      vars = {
        "--primary": l.primary, "--primary-strong": l.strong, "--primary-text": l.text, "--primary-rgb": rgbOf(l.primary),
        "--on-primary": "#ffffff", "--primary-tint-bg": l.tintBg, "--primary-tint-border": l.tintBorder,
        "--accent": l.accent, "--accent-strong": l.accentStrong, "--accent-text": l.accentText,
        "--accent-tint-bg": l.accentTint, "--grad-a": l.gradA, "--grad-b": l.gradB, "--shadow-rgb": rgbOf(l.strong),
        "--text": l.ink, "--text-muted": l.inkMuted, "--surface-muted": l.muted, "--background": l.bg,
        "--border": l.border, "--border-strong": l.borderStrong
      };
    }
    setVars(root, vars);

    var targets = [root];
    if (document.body) targets.push(document.body);
    targets.forEach(function (el) {
      el.dataset.ordeliTheme = settings.theme;
      el.dataset.ordeliEffectiveTheme = mode;
      el.dataset.ordeliPalette = settings.accent;
      el.dataset.ordeliFont = settings.font;
      el.dataset.ordeliTextSize = settings.textSize;
      el.dataset.ordeliCompact = settings.compact ? "true" : "false";
    });

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", mode === "dark" ? "#1a1c20" : palette.light.bg);

    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
    return mode;
  }

  window.OrdeliTheme = { PALETTES: PALETTES, DEFAULTS: DEFAULTS, load: load, apply: apply, effective: effective, SETTINGS_KEY: SETTINGS_KEY };

  apply(load());
  document.addEventListener("DOMContentLoaded", function () { apply(load()); });

  if (window.matchMedia) {
    var query = window.matchMedia("(prefers-color-scheme: dark)");
    var onChange = function () { var s = load(); if (s.theme === "system") apply(s); };
    if (query.addEventListener) query.addEventListener("change", onChange);
  }
})();
