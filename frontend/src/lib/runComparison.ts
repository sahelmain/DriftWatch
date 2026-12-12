export interface TestResult {
  name: string;
  model: string;
  passed: boolean;
  latencyMs: number;
  failures: string[];
}

export interface Run {
  suite: string;
  tests: TestResult[];
}

export interface ComparisonRow {
  name: string;
  before?: TestResult;
  after?: TestResult;
  status: "regressed" | "fixed" | "passed" | "failed" | "added" | "removed";
}

export interface Comparison {
  rows: ComparisonRow[];
  matched: number;
  beforePassed: number;
  afterPassed: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${field} must be a nonempty string.`);
  }
  return value;
}

function parseTest(value: unknown, index: number): TestResult {
  const label = `Result ${index + 1}`;
  if (!isRecord(value)) throw new Error(`${label} must be an object.`);
  const name = requiredText(value.test_name, `${label} test_name`);
  const model = requiredText(value.model, `${label} model`);
  const { passed, latency_ms: latencyMs, assertions } = value;
  if (typeof passed !== "boolean") {
    throw new Error(`${label} passed must be true or false.`);
  }
  if (
    typeof latencyMs !== "number" ||
    !Number.isFinite(latencyMs) ||
    latencyMs < 0
  ) {
    throw new Error(
      `${label} latency_ms must be a finite, nonnegative number.`,
    );
  }
  if (!Array.isArray(assertions)) {
    throw new Error(`${label} assertions must be an array.`);
  }

  const failures: string[] = [];
  for (const assertion of assertions) {
    if (!isRecord(assertion) || typeof assertion.passed !== "boolean") {
      throw new Error(
        `${label} contains an assertion without a valid pass flag.`,
      );
    }
    if (!assertion.passed) {
      const message = assertion.message;
      failures.push(
        typeof message === "string" && message.trim()
          ? message.trim()
          : "Assertion failed.",
      );
    }
  }
  if (assertions.length && passed !== (failures.length === 0)) {
    throw new Error(`${label} pass flag disagrees with its assertions.`);
  }
  if (!passed && !failures.length)
    failures.push("Test failed without assertion details.");
  return { name, model, passed, latencyMs, failures };
}

function indexTests(tests: TestResult[]): Map<string, TestResult> {
  const byName = new Map<string, TestResult>();
  for (const test of tests) {
    if (byName.has(test.name)) {
      throw new Error(
        `Duplicate test name "${test.name}". Each test needs a unique name.`,
      );
    }
    byName.set(test.name, test);
  }
  return byName;
}

/** Read the fields needed for comparison from a DriftWatch CLI JSON export. */
export function parseRun(input: unknown): Run {
  if (!isRecord(input)) throw new Error("Expected a DriftWatch JSON object.");
  const suite = requiredText(input.suite_name, "suite_name");
  if (!Array.isArray(input.results) || !input.results.length) {
    throw new Error(
      "Expected a nonempty results array from driftwatch run --output json.",
    );
  }
  const tests = input.results.map(parseTest);
  indexTests(tests);
  return { suite, tests };
}

/** Pair by exact test name, even when the model changes. Count only matched cases. */
export function compareRuns(baseline: Run, candidate: Run): Comparison {
  if (baseline.suite !== candidate.suite) {
    throw new Error("Choose two exports with the same suite name.");
  }
  const original = indexTests(baseline.tests);
  const remaining = indexTests(candidate.tests);
  const rows: ComparisonRow[] = [];
  let matched = 0;
  let beforePassed = 0;
  let afterPassed = 0;

  for (const [name, before] of original) {
    const after = remaining.get(name);
    if (!after) {
      rows.push({ name, before, status: "removed" });
      continue;
    }
    remaining.delete(name);
    matched++;
    if (before.passed) beforePassed++;
    if (after.passed) afterPassed++;
    const status = before.passed
      ? after.passed
        ? "passed"
        : "regressed"
      : after.passed
        ? "fixed"
        : "failed";
    rows.push({ name, before, after, status });
  }
  if (!matched) throw new Error("These runs have no test names in common.");
  for (const [name, after] of remaining) {
    rows.push({ name, after, status: "added" });
  }
  return { rows, matched, beforePassed, afterPassed };
}
