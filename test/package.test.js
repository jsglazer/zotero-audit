"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const read = name => fs.readFileSync(path.join(ROOT, name));

// A main window whose document only supports lookup by id, as bootstrap.js needs.
function makeWindow() {
  const nodes = new Map();
  const createXULElement = () => ({
    setAttribute() {},
    addEventListener() {},
    appendChild() {},
    remove() { nodes.delete(this.id); },
  });
  const container = { appendChild: el => nodes.set(el.id, el) };
  nodes.set("menu_ToolsPopup", container);
  return {
    nodes,
    ZoteroPane: {},
    document: { getElementById: id => nodes.get(id) || null, createXULElement, documentElement: container },
  };
}

function loadBootstrap(win) {
  const startupService = { getService: () => ({ registerChrome: () => ({ destruct() {} }) }) };
  const context = vm.createContext({
    Zotero: { getMainWindows: () => [win] },
    Services: { io: { newURI: u => u }, prefs: { prefHasUserValue: () => true } },
    Components: { classes: { "@mozilla.org/addons/addon-manager-startup;1": startupService }, interfaces: {} },
  });
  vm.runInContext(read("bootstrap.js").toString(), context);
  return context;
}

const IDS = ["zotero-audit-keyset", "zotero-audit-menuitem"];

test("shutdown removes the menu item and keyset from open windows", async () => {
  const win = makeWindow();
  const plugin = loadBootstrap(win);
  await plugin.startup({ version: "1", rootURI: "" });
  for (const id of IDS) assert.ok(win.nodes.has(id), id);
  plugin.shutdown();
  for (const id of IDS) assert.ok(!win.nodes.has(id), id);
});

test("startup replaces elements left behind by an older version", async () => {
  const win = makeWindow();
  await loadBootstrap(win).startup({ version: "1", rootURI: "" });
  const stale = IDS.map(id => win.nodes.get(id));
  await loadBootstrap(win).startup({ version: "2", rootURI: "" });
  IDS.forEach((id, i) => assert.notEqual(win.nodes.get(id), stale[i], id));
});

test("update.json pins the manifest's version and the XPI's hash", () => {
  const { version } = JSON.parse(read("manifest.json"));
  const [update] = JSON.parse(read("update.json")).addons["zotero-audit@jsglazer.com"].updates;
  assert.equal(update.version, version);
  assert.equal(update.update_link, `https://github.com/jsglazer/zotero-audit/releases/download/${version}/zotero-audit.xpi`);
  assert.equal(update.update_hash, "sha512:" + crypto.createHash("sha512").update(read("zotero-audit.xpi")).digest("hex"));
});
