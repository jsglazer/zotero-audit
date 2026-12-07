/* Pure date/author helpers for audit.html. No Zotero or DOM access, so they run under `node --test`.
 * Date helpers take Zotero.Date.strToDate as an argument (its month is 0-based, its year a string).
 */
"use strict";

var AuditHelpers = (() => {
  const pad = (n, len) => String(n).padStart(len, "0");

  // → { year: "2020", month: "05", day: "17", rest: "leftover text" }, "" for anything absent.
  function parseDate(dateStr, strToDate) {
    const d = dateStr ? strToDate(dateStr) : {};
    return {
      // Years such as "100 BC" can't be represented in a four-digit cell
      year: /^\d{1,4}$/.test(d.year ?? "") ? pad(d.year, 4) : "",
      month: d.month >= 0 && d.month <= 11 ? pad(d.month + 1, 2) : "",
      day: d.day ? pad(d.day, 2) : "",
      rest: d.part || "",
    };
  }

  // Accepts 1–12 or a month name; "" clears. Throws on anything else.
  function normalizeMonth(value, strToDate) {
    if (!value) return "";
    if (/^\d+$/.test(value)) {
      const n = Number(value);
      if (n >= 1 && n <= 12) return pad(n, 2);
    } else {
      const d = parseDate(value, strToDate);
      if (d.month && !d.year && !d.day && !d.rest) return d.month;
    }
    throw new Error(`"${value}" is not a month`);
  }

  function isRealDate(year, month, day) {
    const d = new Date(0);
    d.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
    return d.getUTCMonth() === Number(month) - 1 && d.getUTCDate() === Number(day);
  }

  // Returns the new date string with only the year or month replaced. Throws rather than lose data.
  function editDate(existing, field, value, strToDate) {
    // Keep the time of an ISO timestamp, e.g. 2020-05-17T12:00:00Z
    const [, datePart, time] = existing.match(/^(\d{4}-\d{2}-\d{2})([T ]\d{2}:\d{2}\S*)$/) || [null, existing, ""];
    const d = parseDate(datePart, strToDate);

    if ((d.year || d.month) && (d.rest || (d.day && !d.month)))
      throw new Error(`Date "${existing}" can't be edited here without losing text; edit it in Zotero`);

    if (field === "year") {
      if (value && !/^\d{4}$/.test(value)) throw new Error(`"${value}" is not a four-digit year`);
      d.year = value;
    } else {
      d.month = normalizeMonth(value, strToDate);
      // A day means nothing without its month
      if (!d.month) d.day = "";
    }

    if (!d.year) {
      if (d.month) throw new Error("A month needs a year");
      // Clearing an already-empty month must not wipe text such as "in press"
      return field === "year" ? "" : existing;
    }
    if (!d.month) return d.year;
    if (!d.day) return `${d.year}-${d.month}`;
    const result = `${d.year}-${d.month}-${d.day}`;
    if (!isRealDate(d.year, d.month, d.day)) throw new Error(`${result} is not a valid date`);
    return result + time;
  }

  // Zotero's internal creator data keeps a single-field name in lastName; API JSON uses name.
  function formatCreator(c) {
    if (c.fieldMode === 1) return c.lastName || c.name || "";
    return [c.lastName, c.firstName].filter(Boolean).join(", ");
  }

  // Returns a new creators array with the first creator set from "Last, First" (or a bare name).
  function editFirstCreator(creators, value) {
    const [first, ...others] = creators;
    if (!value) return others;

    const comma = value.indexOf(",");
    // "Acme, Inc." stored as a single-field name stays single-field
    const isCommaName = first?.fieldMode === 1 && formatCreator(first).includes(",");
    if (comma === -1 || isCommaName) {
      return [
        first ? { ...first, lastName: value } : { lastName: value, firstName: "", fieldMode: 1, creatorType: "author" },
        ...others,
      ];
    }
    return [
      {
        ...(first || { creatorType: "author" }),
        lastName: value.slice(0, comma).trim(),
        firstName: value.slice(comma + 1).trim(),
        fieldMode: 0,
      },
      ...others,
    ];
  }

  return { parseDate, normalizeMonth, editDate, formatCreator, editFirstCreator };
})();

if (typeof module !== "undefined") module.exports = AuditHelpers;
