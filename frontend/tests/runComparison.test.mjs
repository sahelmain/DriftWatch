// From frontend/ with Node 22.18+ run node --test tests/runComparison.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { compareRuns, parseRun } from "../src/lib/runComparison.ts";

function result(name, passed = true, model = "model-a") {
  return {
    test_name: name,
    model,
    passed,
    latency_ms: 8.25,
    token_count: 5,
    assertions: [{ passed, message: passed ? "" : "Missing required text" }],
  };
}

function run(...results) {
  return parseRun({ suite_name: "Support QA", results });
}

test("pairs across model and order changes, excluding added and removed tests from rates", () => {
  const baseline = run(
    result("refund"),
    result("order", false),
    result("tone"),
    result("delivery", false),
    result("old"),
  );
  const candidate = run(
    result("new B"),
    result("tone"),
    result("delivery", false),
    result("order"),
    result("refund", false, "model-b"),
    result("new A"),
  );
  const { rows, matched, beforePassed, afterPassed } = compareRuns(
    baseline,
    candidate,
  );
  assert.deepEqual(
    rows.map(({ name, status }) => [name, status]),
    [
      ["refund", "regressed"],
      ["order", "fixed"],
      ["tone", "passed"],
      ["delivery", "failed"],
      ["old", "removed"],
      ["new B", "added"],
      ["new A", "added"],
    ],
  );
  assert.deepEqual([matched, beforePassed, afterPassed], [4, 2, 2]);
  assert.equal(rows[0].before.model, "model-a");
  assert.equal(rows[0].after.model, "model-b");
  assert.equal(rows[4].after, undefined);
  assert.equal(rows[5].before, undefined);
  assert.equal(compareRuns(candidate, baseline).rows[3].status, "regressed");

  const partial = compareRuns(
    baseline,
    run(result("refund", false), result("new")),
  );
  assert.deepEqual(
    [partial.matched, partial.beforePassed, partial.afterPassed],
    [1, 1, 0],
  );
});

test("keeps failed assertion messages only, with no raw expected or actual values", () => {
  const parsed = run({
    ...result("policy", false),
    assertions: [
      { passed: true, message: "OK" },
      {
        passed: false,
        message: "  Missing policy  ",
        actual: "text",
        expected: "policy",
      },
      { passed: false, actual: "text" },
      { passed: false, message: " " },
    ],
  });
  assert.deepEqual(parsed, {
    suite: "Support QA",
    tests: [
      {
        name: "policy",
        model: "model-a",
        passed: false,
        latencyMs: 8.25,
        failures: ["Missing policy", "Assertion failed.", "Assertion failed."],
      },
    ],
  });
  assert.deepEqual(run(result("okay")).tests[0].failures, []);
  assert.deepEqual(
    run({ ...result("error", false), assertions: [] }).tests[0].failures,
    ["Test failed without assertion details."],
  );
});

test("rejects empty exports, duplicate names, different suites and disjoint test sets", () => {
  assert.throws(() => parseRun(null), /object/);
  assert.throws(() => parseRun({ suite_name: " " }), /suite_name/);
  assert.throws(() => parseRun({ suite_name: "QA", results: {} }), /results/);
  assert.throws(() => run(), /nonempty results/);
  assert.throws(
    () => run(result("x"), result("x", true, "model-b")),
    /Duplicate/,
  );
  const baseline = run(result("x"));
  assert.throws(
    () => compareRuns(baseline, { ...baseline, suite: "support QA" }),
    /same suite/,
  );
  assert.throws(() => compareRuns(baseline, run(result("X"))), /no test names/);
  assert.throws(
    () =>
      compareRuns(baseline, {
        ...baseline,
        tests: baseline.tests.concat(baseline.tests),
      }),
    /Duplicate/,
  );
});

test("rejects malformed test fields without coercing pass flags or latency", () => {
  assert.throws(() => run(null), /object/);
  for (const [patch, message] of [
    [{ test_name: "" }, /test_name/],
    [{ model: null }, /model/],
    [{ passed: "false" }, /passed/],
    [{ latency_ms: -1 }, /latency_ms/],
    [{ latency_ms: Infinity }, /latency_ms/],
    [{ latency_ms: "12" }, /latency_ms/],
    [{ assertions: null }, /assertions/],
    [{ assertions: [{ passed: 0 }] }, /pass flag/],
    [{ assertions: [{ passed: false }] }, /disagrees/],
  ]) {
    assert.throws(() => run({ ...result("x"), ...patch }), message);
  }
});
