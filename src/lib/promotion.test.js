import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_PROMOTION_POLICY, getPromotionDecision } from "./promotion.js";

function makeRows(failedSubjects = []) {
  const subjects = ["English Language", "Mathematics", ...Array.from({ length: 8 }, (_, index) => `Subject ${index + 1}`)];
  return subjects.map((subject) => ({
    subject,
    total: failedSubjects.includes(subject) ? 39 : 40,
  }));
}

function decide(className, rows, overrides = {}) {
  return getPromotionDecision({
    className,
    rows,
    expectedSubjectCount: 10,
    missingSubjects: [],
    policy: DEFAULT_PROMOTION_POLICY,
    ...overrides,
  });
}

test("promotes a JSS1 student who passes seven subjects including English and Mathematics", () => {
  const decision = decide("JSS 1", makeRows(["Subject 1", "Subject 2", "Subject 3"]));
  assert.equal(decision.status, "promoted");
  assert.equal(decision.passed, 7);
  assert.equal(decision.failed, 3);
});

test("requires repetition at the configured class failure threshold", () => {
  const decision = decide("JSS2", makeRows(["Subject 1", "Subject 2", "Subject 3", "Subject 4"]));
  assert.equal(decision.status, "repeat");
});

test("JSS3 repetition starts at three failed subjects", () => {
  const decision = decide("JSS 3", makeRows(["Subject 1", "Subject 2", "Subject 3"]));
  assert.equal(decision.status, "repeat");
});

test("flags disciplinary review at five failed subjects without declaring expulsion", () => {
  const decision = decide(
    "SS1",
    makeRows(["Subject 1", "Subject 2", "Subject 3", "Subject 4", "Subject 5"])
  );
  assert.equal(decision.status, "disciplinary-review");
  assert.match(decision.detail, /not an expulsion decision/);
});

test("requires English and Mathematics for promotion even below the repeat threshold", () => {
  const decision = decide("SS2", makeRows(["Mathematics"]));
  assert.equal(decision.status, "repeat");
  assert.match(decision.detail, /Mathematics/);
});

test("does not promote a class that has no Mathematics result", () => {
  const rows = [...makeRows().filter((row) => row.subject !== "Mathematics"), { subject: "Subject 9", total: 40 }];
  const decision = decide("SS2", rows);
  assert.equal(decision.status, "policy-configuration");
  assert.match(decision.detail, /Mathematics/);
});

test("does not finalize a decision while a subject result is missing", () => {
  const decision = decide("JSS3", makeRows().slice(1), { missingSubjects: ["English Language"] });
  assert.equal(decision.status, "pending");
});

test("uses a separate final-year review for SS3", () => {
  const decision = decide("SSS 3", makeRows());
  assert.equal(decision.status, "final-year-review");
});

test("flags a mismatch between configured and actual class subject counts", () => {
  const decision = decide("JSS1", makeRows(), { expectedSubjectCount: 9 });
  assert.equal(decision.status, "policy-configuration");
});
