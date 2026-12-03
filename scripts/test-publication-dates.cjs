const test = require("node:test");
const assert = require("node:assert/strict");
const { isRecentPublication } = require("./publication-dates.cjs");
const now = Date.parse("2026-12-03T12:00:00Z");
test("only real publication dates in the past 48 hours qualify", () => {
  for (const date of ["2026-12-01T12:00:00Z", "2026-12-03T12:00:00Z", "2026-12-03T17:00:00+05:30"]) assert.equal(isRecentPublication(date, now), true, date);
  for (const date of ["2026-12-01T11:59:59Z", "2026-12-03T12:00:01Z", "invalid", "", undefined]) assert.equal(isRecentPublication(date, now), false, String(date));
});
