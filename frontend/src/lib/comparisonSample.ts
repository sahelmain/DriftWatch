import { compareRuns, parseRun } from "./runComparison";

// Synthetic CLI exports keep the walkthrough available without a provider key.
const checks: [string, string | null, string | null][] = [
  ["Refund window", null, "The reply omitted the 30-day refund window."],
  ["Order number", "The reply did not ask for an order number.", null],
  ["Delivery promise", null, null],
  [
    "Escalation path",
    "Missing the support contact.",
    "Missing the support contact.",
  ],
  ["Return label", null, null],
  ["Response length", null, null],
  ["Tracking link", null, null],
  ["Cancellation terms", null, null],
  ["Shipping address", null, null],
  ["Greeting", null, null],
];

function example(column: 1 | 2) {
  return parseRun({
    suite_name: "Customer support",
    results: checks.map((check, index) => ({
      test_name: check[0],
      model: "Demo assistant",
      latency_ms: 480 + index * 13 + column * 28,
      passed: !check[column],
      assertions: [{ passed: !check[column], message: check[column] }],
    })),
  });
}

const baseline = example(1);
export const sampleReport = {
  suite: baseline.suite,
  comparison: compareRuns(baseline, example(2)),
  sample: true,
};
