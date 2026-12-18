import test from "node:test";
import assert from "node:assert/strict";
import {
  BOUTIQUE_LEAD_EVENT,
  isSavedStudentRegistration,
  trackBoutiqueCourseLeadConversion,
} from "../src/lib/registration-conversion.mjs";

const saved = { ok: true, recordedAt: "2026-12-18T00:00:00.000Z" };
const location = { pathname: "/register", search: "?course=boutique-master-commando-training&utm_source=ads" };

test("the exact course URL sends one parameter-free Google event after a saved lead", () => {
  const calls = [];
  const sent = trackBoutiqueCourseLeadConversion({
    result: saved, consent: true, location, gtag: (...args) => calls.push(args),
  });
  assert.equal(sent, true);
  assert.deepEqual(calls, [["event", BOUTIQUE_LEAD_EVENT, {}]]);
});

test("validation failures and honeypot acknowledgements never count as leads", () => {
  assert.equal(isSavedStudentRegistration({ ok: true }, ""), false);
  assert.equal(isSavedStudentRegistration(saved, "filled-by-bot"), false);
  const calls = [];
  for (const [result, honeypot] of [
    [{ ok: true }, ""], [{ error: "Invalid submission" }, ""], [saved, "filled-by-bot"],
  ]) {
    assert.equal(trackBoutiqueCourseLeadConversion({
      result, honeypot, consent: true, location, gtag: (...args) => calls.push(args),
    }), false);
  }
  assert.equal(calls.length, 0);
});

test("other routes, other courses, denied consent and missing gtag do not send the event", () => {
  const calls = [];
  const base = { result: saved, consent: true, location, gtag: (...args) => calls.push(args) };
  for (const change of [
    { location: { pathname: "/register", search: "?course=other-course" } },
    { location: { pathname: "/contact", search: location.search } },
    { consent: false },
    { gtag: undefined },
  ]) {
    assert.equal(trackBoutiqueCourseLeadConversion({ ...base, ...change }), false);
  }
  assert.equal(calls.length, 0);
});
