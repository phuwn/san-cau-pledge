import test from "node:test";
import assert from "node:assert/strict";
import { ledgerImportSchema } from "./ledger-schema.mjs";
import { sessionFees } from "./ledger-fees.mjs";

const sample = {
  playedOn: "2026-11-01", attendanceCount: 6,
  attendees: ["A", "B", "C"], attendeeGroupSizes: { C: 2 },
  attendeePlans: { A: "full", B: "flex", C: "dropin" },
  freeAttendees: ["A"], freeAttendeeCount: 2,
  paidAbsences: [{ name: "D", plan: "full" }, { name: "E", count: 2, plan: "dropin" }],
  paidAbsenceCount: 4, courtCost: 0, shuttleCost: 0, waterCost: 0,
};

test("group sizes, waivers, paid absences and unnamed drop-ins", () => {
  const fees = sessionFees(sample);
  assert.deepEqual(fees.counts, { full: 1, flex: 1, dropin: 6 });
  assert.equal(fees.revenue, 582500);
  assert.equal(ledgerImportSchema.parse([sample])[0].revenue, fees.revenue);
});

test("a change of plan invalidates the previous amount", () => {
  const changed = { ...sample, attendeePlans: { ...sample.attendeePlans, B: "full" } };
  assert.equal(sessionFees(changed).revenue, 580000);
  assert.equal(ledgerImportSchema.safeParse([{ ...changed, revenue: 582500 }]).success, false);
});

test("a grouped badge waives one named seat, not the whole group", () => {
  assert.equal(sessionFees({ ...sample, freeAttendees: ["A", "C"] }).revenue, 582500);
});

test("a retained deposit counts as one payer and replaces the full fee", () => {
  const session = {
    ...sample, paidAbsences: [...sample.paidAbsences, { name: "F", plan: "dropin", depositPerPerson: 25000 }],
  };
  const fees = sessionFees(session);
  assert.equal(fees.payerCount, 8);
  assert.equal(fees.revenue, 532500);
  assert.equal(ledgerImportSchema.parse([session])[0].revenue, fees.revenue);
});
