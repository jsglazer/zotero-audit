"use strict";
// Minimal stand-ins for Zotero and the DOM: just what audit.html's inline script touches.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const CONTENT = path.join(__dirname, "..", "chrome", "content");
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// Same result shape as Zotero.Date.strToDate (en-US) for the formats the tests use.
function strToDate(str) {
  let m;
  if ((m = str.match(/^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/)))
    return { year: m[1], month: m[2] ? m[2] - 1 : undefined, day: m[3] ? Number(m[3]) : undefined };
  if ((m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return { year: m[3], month: m[1] - 1, day: Number(m[2]) };
  const d = {};
  let rest = str.replace(/\b\d{4}\b/, y => ((d.year = y), ""));
  rest = rest.replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/i, (_, name) => {
    d.month = MONTHS.indexOf(name.toLowerCase());
    return "";
  });
  rest = rest.replace(/\b\d{1,2}\b/, n => ((d.day = Number(n)), ""));
  rest = rest.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
  if (rest) d.part = rest;
  return d;
}

class El {
  constructor(tag) {
    Object.assign(this, { tag, children: [], parentNode: null, listeners: {}, dataset: {}, style: {}, className: "", textContent: "", value: "" });
    const classes = new Set();
    this.classList = { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) };
  }
  appendChild(child) {
    if (child.tag === "#fragment") {
      for (const c of [...child.children]) this.appendChild(c);
      return child;
    }
    child.remove();
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1);
    this.parentNode = null;
  }
  // Supports only selectors ending in a class name, e.g. "input.cell"
  querySelector(sel) {
    return this.children.find(c => c.className === sel.split(".").pop()) || null;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ||= []).push(fn);
  }
  async fire(type) {
    for (const fn of this.listeners[type] || []) await fn({});
  }
}

const TYPES = { 1: "note", 2: "book", 3: "journalArticle" };

function makeItem(id, { date = "", title = `Title ${id}`, creators = [], libraryID = 1, ...props } = {}) {
  const fields = { date, title, shortTitle: "", extra: "" };
  return {
    id, libraryID, itemType: "book", deleted: false, saves: 0, fields, creators,
    isRegularItem: () => true,
    getField: f => fields[f],
    setField: (f, v) => { fields[f] = v; },
    getCreators() { return this.creators.map(c => ({ ...c })); },
    setCreators(c) { this.creators = c; },
    setType(typeID) { this.itemType = TYPES[typeID]; },
    async saveTx() { this.saves++; },
    ...props,
  };
}

const FIELDS = ["type", "citationKey", "title", "shortTitle", "author", "year", "month"];

// Runs the real inline script from audit.html and resolves once the table has loaded.
async function openDialog(zitems, itemsOverrides = {}) {
  const byID = new Map(zitems.map(i => [i.id, i]));
  const tbody = new El("tbody");
  const statusbar = new El("div");
  const headers = FIELDS.map(f => {
    const th = new El("th");
    th.dataset.sort = f;
    const arrow = new El("span");
    arrow.className = "sort-arrow";
    th.appendChild(arrow);
    return th;
  });
  let observer;
  const Zotero = {
    Date: { strToDate },
    Libraries: { userLibraryID: 1 },
    ItemTypes: {
      getTypes: () => Object.values(TYPES).map(name => ({ name })),
      getLocalizedString: name => name,
      getID: name => Number(Object.keys(TYPES).find(id => TYPES[id] === name)) || false,
    },
    Items: { getAll: async () => [...byID.values()], getAsync: async id => byID.get(id) || false, ...itemsOverrides },
    Notifier: { registerObserver: o => { observer = o; }, unregisterObserver() {} },
  };
  const document = {
    activeElement: null,
    getElementById: id => ({ tbody, statusbar })[id],
    querySelectorAll: () => headers,
    createElement: tag => new El(tag),
    createDocumentFragment: () => new El("#fragment"),
    addEventListener() {},
  };
  const context = vm.createContext({ document, window: { arguments: [{ Zotero }], addEventListener() {}, close() {} } });
  vm.runInContext(fs.readFileSync(path.join(CONTENT, "helpers.js"), "utf8"), context);
  const html = fs.readFileSync(path.join(CONTENT, "audit.html"), "utf8");
  await vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], context);

  const input = (row, field) => tbody.children[row].children[FIELDS.indexOf(field)].children[0];
  return {
    tbody, statusbar, byID, input,
    titles: () => tbody.children.map((_, i) => input(i, "title").value),
    notify: (event, ids) => observer.notify(event, "item", ids),
    sort: field => headers[FIELDS.indexOf(field)].fire("click"),
    async edit(row, field, value) {
      const el = input(row, field);
      await el.fire("focus");
      el.value = value;
      await el.fire("blur");
      return el;
    },
  };
}

module.exports = { strToDate, makeItem, openDialog };
