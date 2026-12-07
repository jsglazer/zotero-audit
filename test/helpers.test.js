"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../chrome/content/helpers.js");
const { strToDate } = require("./fakes.js");

const edit = (existing, field, value) => H.editDate(existing, field, value, strToDate);

test("parseDate reads ISO, numeric and named-month dates", () => {
  for (const [str, year, month, day] of [
    ["", "", "", ""],
    ["2020", "2020", "", ""],
    ["2020-05", "2020", "05", ""],
    ["2020-05-17", "2020", "05", "17"],
    ["5/17/2020", "2020", "05", "17"],
    ["January 3, 2020", "2020", "01", "03"],
  ]) assert.deepEqual(H.parseDate(str, strToDate), { year, month, day, rest: "" }, str);
  assert.equal(H.parseDate("100 BC", () => ({ year: "100 BC" })).year, "");
});

test("editDate replaces only the edited part", () => {
  for (const [existing, field, value, expected] of [
    ["2020-05-17", "year", "2021", "2021-05-17"],
    ["2020-05-17", "month", "6", "2020-06-17"],
    ["5/17/2020", "year", "2021", "2021-05-17"],
    ["May 2020", "year", "2021", "2021-05"],
    ["2020", "month", "March", "2020-03"],
    ["2020-05-17T12:00:00Z", "year", "2021", "2021-05-17T12:00:00Z"],
    ["", "year", "2021", "2021"],
    ["n.d.", "year", "2021", "2021"],
    ["2020", "year", "", ""],
    ["2020-05-17", "month", "", "2020"],
    ["2020-05-17T12:00:00Z", "month", "", "2020"],
    ["in press", "month", "", "in press"],
  ]) assert.equal(edit(existing, field, value), expected, `${existing} ${field}=${value}`);
});

test("editDate rejects edits that are invalid or would lose data", () => {
  for (const [existing, field, value, message] of [
    ["", "month", "5", /needs a year/],
    ["2020-05", "year", "", /needs a year/],
    ["2020-05", "year", "abc", /four-digit/],
    ["2020-05", "year", "20", /four-digit/],
    ["2020", "month", "13", /not a month/],
    ["2020", "month", "0", /not a month/],
    ["2020", "month", "foo", /not a month/],
    ["2020-02-29", "year", "2021", /not a valid date/],
    ["2020-05-31", "month", "6", /not a valid date/],
    ["Spring 2020", "year", "2021", /without losing text/],
  ]) assert.throws(() => edit(existing, field, value), message, `${existing} ${field}=${value}`);
});

test("formatCreator shows two-field and single-field names", () => {
  assert.equal(H.formatCreator({ lastName: "Smith", firstName: "John", fieldMode: 0 }), "Smith, John");
  assert.equal(H.formatCreator({ lastName: "Smith", firstName: "", fieldMode: 0 }), "Smith");
  assert.equal(H.formatCreator({ lastName: "World Bank", firstName: "", fieldMode: 1 }), "World Bank");
});

test("editFirstCreator keeps everything the edit did not touch", () => {
  const smith = { lastName: "Smith", firstName: "John", fieldMode: 0, creatorTypeID: 8 };
  const other = { lastName: "Doe", firstName: "Jane", fieldMode: 0, creatorTypeID: 8 };
  const bank = { lastName: "World Bank", firstName: "", fieldMode: 1, creatorTypeID: 8 };
  const acme = { ...bank, lastName: "Acme, Inc." };

  assert.deepEqual(H.editFirstCreator([smith, other], "Smith, John, Jr."), [{ ...smith, firstName: "John, Jr." }, other]);
  assert.deepEqual(H.editFirstCreator([smith], "Smyth"), [{ ...smith, lastName: "Smyth" }]);
  assert.deepEqual(H.editFirstCreator([bank], "IMF"), [{ ...bank, lastName: "IMF" }]);
  assert.deepEqual(H.editFirstCreator([bank], "Smith, John"), [smith]);
  assert.deepEqual(H.editFirstCreator([acme], "Acme, LLC"), [{ ...acme, lastName: "Acme, LLC" }]);
  assert.deepEqual(H.editFirstCreator([smith, other], ""), [other]);
  assert.deepEqual(H.editFirstCreator([], ""), []);
  assert.deepEqual(H.editFirstCreator([], "IMF"), [{ lastName: "IMF", firstName: "", fieldMode: 1, creatorType: "author" }]);
  assert.deepEqual(H.editFirstCreator([], "Smith, John"), [{ lastName: "Smith", firstName: "John", fieldMode: 0, creatorType: "author" }]);
});
