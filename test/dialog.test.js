"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeItem, openDialog } = require("./fakes.js");

test("a year edit keeps the month and day", async () => {
  const item = makeItem(1, { date: "2020-05-17" });
  const dialog = await openDialog([item]);
  await dialog.edit(0, "year", "2021");
  assert.equal(item.fields.date, "2021-05-17");
});

test("a rejected date edit reverts the cell and saves nothing", async () => {
  const item = makeItem(1);
  const dialog = await openDialog([item]);
  const cell = await dialog.edit(0, "month", "5");
  assert.equal(cell.value, "");
  assert.equal(cell.parentNode.className, "missing");
  assert.equal(item.saves, 0);
  assert.match(dialog.statusbar.textContent, /needs a year/);
});

test("an unknown item type reverts the cell and shows the error", async () => {
  const item = makeItem(1);
  const dialog = await openDialog([item]);
  const cell = await dialog.edit(0, "type", "bokk");
  assert.equal(cell.value, "book");
  assert.equal(item.saves, 0);
  assert.match(dialog.statusbar.textContent, /Unknown item type: bokk/);
});

test("a known item type saves", async () => {
  const item = makeItem(1);
  const dialog = await openDialog([item]);
  await dialog.edit(0, "type", "journalArticle");
  assert.equal(item.itemType, "journalArticle");
  assert.equal(item.saves, 1);
});

test("after a save the cell shows what Zotero stored, not what was typed", async () => {
  const dialog = await openDialog([makeItem(1, { date: "2020" })]);
  const cell = await dialog.edit(0, "month", " 5 ");
  assert.equal(cell.value, "05");
});

test("an institutional author is shown on load and after an edit", async () => {
  const dialog = await openDialog([makeItem(1, { creators: [{ lastName: "World Bank", firstName: "", fieldMode: 1 }] })]);
  assert.equal(dialog.input(0, "author").value, "World Bank");
  const cell = await dialog.edit(0, "author", "IMF");
  assert.equal(cell.value, "IMF");
});

test("rows follow add, trash, restore and delete", async () => {
  const a = makeItem(1);
  const dialog = await openDialog([a]);

  dialog.byID.set(2, makeItem(2));
  await dialog.notify("add", [2]);
  assert.deepEqual(dialog.titles(), ["Title 1", "Title 2"]);
  assert.match(dialog.statusbar.textContent, /^2 items/);

  a.deleted = true;
  await dialog.notify("trash", [1]);
  assert.deepEqual(dialog.titles(), ["Title 2"]);
  await dialog.notify("modify", [1]);
  assert.deepEqual(dialog.titles(), ["Title 2"]);

  a.deleted = false;
  await dialog.notify("modify", [1]);
  assert.deepEqual(dialog.titles(), ["Title 2", "Title 1"]);

  dialog.byID.delete(2);
  await dialog.notify("delete", [2]);
  assert.deepEqual(dialog.titles(), ["Title 1"]);
});

test("added items from other libraries and non-regular items are ignored", async () => {
  const dialog = await openDialog([]);
  dialog.byID.set(1, makeItem(1, { libraryID: 2 }));
  dialog.byID.set(2, makeItem(2, { isRegularItem: () => false }));
  await dialog.notify("add", [1, 2]);
  assert.deepEqual(dialog.titles(), []);
});

test("one unreadable item is skipped and reported", async () => {
  const bad = makeItem(2, { getCreators() { throw new Error("corrupt"); } });
  const dialog = await openDialog([makeItem(1), bad, makeItem(3)]);
  assert.deepEqual(dialog.titles(), ["Title 1", "Title 3"]);
  assert.match(dialog.statusbar.textContent, /1 skipped \(item 2: corrupt\)/);
  assert.equal(dialog.statusbar.className, "error");
});

test("a failed library load is reported", async () => {
  const dialog = await openDialog([], { getAll: async () => { throw new Error("db locked"); } });
  assert.equal(dialog.statusbar.textContent, "Error loading library: db locked");
});

test("sorting moves the existing rows instead of rebuilding them", async () => {
  const dialog = await openDialog([makeItem(1, { title: "B" }), makeItem(2, { title: "A" })]);
  const [b, a] = dialog.tbody.children;
  await dialog.sort("title");
  assert.deepEqual(dialog.titles(), ["A", "B"]);
  assert.ok(dialog.tbody.children[0] === a && dialog.tbody.children[1] === b);
});
