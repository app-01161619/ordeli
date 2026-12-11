// Guards the product name: the old name must not creep back in anywhere people can see it.
// Internal identifiers (storage keys, the push header, ORDELI_CONFIG, OrdeliTheme) are lower-case or
// part of a longer word, so they are intentionally not matched.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OLD_NAME = new RegExp("\\bOrde" + "li\\b");
const SKIP_DIRS = new Set(["node_modules", ".git"]);
const SKIP_FILES = new Set([path.join("supabase", "migrations", "ordeli.sql")]); // the historical baseline schema
const TEXT = /\.(html|css|js|mjs|json|jsonc|webmanifest|md|sql|txt)$/i;

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

test("the old product name does not appear in any file people read or see", () => {
  const offenders = [];
  for (const file of walk(root)) {
    const relative = path.relative(root, file);
    if (!TEXT.test(file) || SKIP_FILES.has(relative)) continue;
    fs.readFileSync(file, "utf8").split("\n").forEach((line, index) => {
      if (OLD_NAME.test(line)) offenders.push(`${relative}:${index + 1}: ${line.trim().slice(0, 90)}`);
    });
  }
  assert.deepEqual(offenders, []);
});

test("the app is named Ordelook in the manifest and package", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
  assert.equal(manifest.name, "Ordelook");
  assert.equal(manifest.short_name, "Ordelook");
  assert.ok(manifest.short_name.length <= 12, "short enough for a phone's home screen label");
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).name, "ordelook");
  assert.match(fs.readFileSync(path.join(root, "js/config.js"), "utf8"), /businessName: "Ordelook"/);
});

test("saved data keeps its old internal names, so nobody loses settings or unsent work", () => {
  const app = fs.readFileSync(path.join(root, "js/app.js"), "utf8");
  const theme = fs.readFileSync(path.join(root, "js/theme.js"), "utf8");
  assert.match(theme, /"ordeli-settings-v1"/);
  assert.match(app, /ordeli-offline/);
  assert.match(fs.readFileSync(path.join(root, "worker.js"), "utf8"), /x-ordeli-push-secret/);
});
