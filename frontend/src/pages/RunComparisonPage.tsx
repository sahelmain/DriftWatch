import { useState, type FormEvent } from "react";
import {
  Activity,
  ArrowRight,
  ChevronDown,
  Check,
  X,
  ArrowDownRight,
  ArrowUpRight,
  FileJson,
  RotateCcw,
} from "lucide-react";
import { useInRouterContext } from "react-router-dom";
import { PUBLIC_ROUTES } from "@/lib/routes";
import "./RunComparisonPage.css";
import {
  compareRuns,
  parseRun,
  type ComparisonRow,
  type TestResult,
} from "@/lib/runComparison";
import { sampleReport } from "@/lib/comparisonSample";

const labels = {
  regressed: "Regressed",
  fixed: "Fixed",
  passed: "Still passing",
  failed: "Still failing",
  added: "Added",
  removed: "Removed",
};
const filters = ["All", "Regressions", "Fixes", "Added or removed"] as const;
type Filter = (typeof filters)[number];

function matches(row: ComparisonRow, filter: Filter) {
  switch (filter) {
    case "Regressions":
      return row.status === "regressed";
    case "Fixes":
      return row.status === "fixed";
    case "Added or removed":
      return !row.before || !row.after;
    default:
      return true;
  }
}

async function readFile(file: unknown, label: string) {
  if (!(file instanceof File) || !file.size)
    throw new Error("Choose two nonempty JSON files.");
  if (file.size > 10 * 1024 * 1024) throw new Error(label + " exceeds 10 MiB.");
  try {
    return parseRun(JSON.parse(await file.text()));
  } catch (error) {
    const message =
      error instanceof Error && !(error instanceof SyntaxError)
        ? error.message
        : "Could not read this file as JSON.";
    throw new Error(label + " — " + message);
  }
}

function Outcome({ test }: { test?: TestResult }) {
  if (!test) return <span aria-label="Absent">—</span>;
  const Icon = test.passed ? Check : X;
  return (
    <span className={test.passed ? "dw-pass" : "dw-fail"}>
      <Icon size={15} aria-hidden strokeWidth={2.4} />
      {test.passed ? "Pass" : "Fail"}
    </span>
  );
}

function Detail({ title, test }: { title: string; test?: TestResult }) {
  return (
    <div>
      <h3>{title}</h3>
      {test ? (
        <>
          <p className="dw-model">
            {test.model} · {Math.round(test.latencyMs)} ms
          </p>
          {test.passed ? (
            <p className="dw-pass">Test passed.</p>
          ) : (
            test.failures.map((message, i) => (
              <p key={i} className="dw-fail">
                {message}
              </p>
            ))
          )}
        </>
      ) : (
        <p>Test absent from this run.</p>
      )}
    </div>
  );
}

function Rate({
  label,
  count,
  total,
  rows,
  side,
}: {
  label: string;
  count: number;
  total: number;
  rows: ComparisonRow[];
  side: "before" | "after";
}) {
  const percent = (100 * count) / total;
  return (
    <div className="dw-rate">
      <h2>{label}</h2>
      <div>
        <strong>
          {Number(percent.toFixed(1))}
          <span>%</span>
        </strong>
        <span>
          {count} of {total} passed
        </span>
      </div>
      <div className="dw-track" aria-hidden>
        {total <= 24 ? (
          rows.map(
            (row) =>
              row.before &&
              row.after && (
                <span
                  key={row.name}
                  className={row[side]?.passed ? "dw-good" : "dw-bad"}
                  title={row.name + (row[side]?.passed ? " · Pass" : " · Fail")}
                />
              ),
          )
        ) : (
          <span
            className="dw-good"
            style={{ flex: "none", width: percent + "%" }}
          />
        )}
      </div>
    </div>
  );
}

const pageSize = 25;

export default function RunComparisonPage() {
  const inApp = useInRouterContext();
  const [report, setReport] = useState(sampleReport);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [expanded, setExpanded] = useState<string>();
  const [limit, setLimit] = useState(pageSize);
  const { rows, matched, beforePassed, afterPassed } = report.comparison;
  const visible = rows.filter((row) => matches(row, filter));
  const counts = filters.map(
    (f) => rows.filter((row) => matches(row, f)).length,
  );

  function select(next: Filter) {
    setExpanded(undefined);
    setLimit(pageSize);
    setFilter(next);
  }

  function display(next: typeof sampleReport) {
    setReport(next);
    select("All");
    setError("");
    setImporting(false);
  }

  async function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const files = new FormData(event.currentTarget);
    try {
      const before = await readFile(files.get("Baseline"), "Baseline");
      const after = await readFile(files.get("Candidate"), "Candidate");
      display({
        suite: before.suite,
        comparison: compareRuns(before, after),
        sample: false,
      });
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to compare these files.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="dw-comparison" data-sentry-block>
      <div className="dw-wrap">
        <header>
          <a
            href={inApp ? PUBLIC_ROUTES.demo : "../"}
            className="dw-logo"
            aria-label="DriftWatch overview"
          >
            <Activity size={26} strokeWidth={2.2} aria-hidden />
            DriftWatch
          </a>
          <span className="dw-breadcrumb">Run comparison</span>
          <button
            className="dw-action"
            disabled={busy}
            aria-expanded={importing}
            onClick={() => {
              setError("");
              setImporting(!importing);
            }}
          >
            {importing ? (
              <X size={16} aria-hidden />
            ) : (
              <FileJson size={16} aria-hidden />
            )}
            {importing ? "Cancel" : "Open JSON files"}
          </button>
        </header>
        {importing && (
          <form onSubmit={compare}>
            <h2>Compare local exports</h2>
            <p>
              Choose two runs of the same suite from{" "}
              <code>driftwatch run suite.yml --output json</code>. Files stay in
              this tab. Limit 10 MiB each.
            </p>
            <div className="dw-files">
              {["Baseline", "Candidate"].map((name) => (
                <label key={name}>
                  {name}
                  <input
                    type="file"
                    accept=".json,application/json"
                    name={name}
                    required
                    disabled={busy}
                  />
                </label>
              ))}
            </div>
            {error && (
              <p role="alert" className="dw-fail">
                {error}
              </p>
            )}
            <button disabled={busy} className="dw-action">
              {busy ? "Comparing…" : "Compare runs"}
              <ArrowRight size={16} aria-hidden />
            </button>
          </form>
        )}
        <div className="dw-title">
          <div>
            <p>
              <span>{report.sample ? "Sample data" : "Local files"}</span> ·{" "}
              {matched} matched {matched === 1 ? "test" : "tests"}
            </p>
            <h1>{report.suite}</h1>
          </div>
          {!report.sample && (
            <button
              disabled={busy}
              className="dw-reset"
              onClick={() => display(sampleReport)}
            >
              <RotateCcw size={15} aria-hidden /> Reset to sample
            </button>
          )}
        </div>
        <div className="dw-rates">
          <Rate
            label="Baseline"
            side="before"
            rows={rows}
            count={beforePassed}
            total={matched}
          />
          <span className="dw-divider">
            <ArrowRight aria-hidden size={18} />
          </span>
          <Rate
            label="Candidate"
            side="after"
            rows={rows}
            count={afterPassed}
            total={matched}
          />
        </div>
        <div className="dw-filters" role="group" aria-label="Filter tests">
          {filters.map((f, i) =>
            f === "Added or removed" && !counts[i] ? null : (
              <button
                key={f}
                aria-pressed={filter === f}
                onClick={() => select(f)}
              >
                {f} <span>{counts[i]}</span>
              </button>
            ),
          )}
        </div>
        <div className="dw-grid dw-head">
          <span>Test</span>
          <span>Before</span>
          <span>After</span>
          <span className="dw-desktop">Change</span>
        </div>
        {visible.slice(0, limit).map((row) => {
          const open = expanded === row.name;
          const change = (
            <span data-change={row.status}>
              {row.status === "regressed" && (
                <ArrowDownRight size={16} aria-hidden />
              )}
              {row.status === "fixed" && <ArrowUpRight size={16} aria-hidden />}
              {labels[row.status]}
            </span>
          );
          return (
            <div key={row.name} className="dw-test">
              <button
                aria-expanded={open}
                onClick={() => setExpanded(open ? undefined : row.name)}
                className="dw-grid"
              >
                <span className="dw-test-name">
                  {row.name}
                  <span className="dw-mobile">{change}</span>
                </span>
                <Outcome test={row.before} />
                <Outcome test={row.after} />
                <span className="dw-desktop">{change}</span>
                <ChevronDown size={16} aria-hidden />
              </button>
              {open && (
                <div className="dw-detail">
                  <Detail title="Before" test={row.before} />
                  <Detail title="After" test={row.after} />
                </div>
              )}
            </div>
          );
        })}
        {!visible.length && (
          <p role="status" className="dw-note">
            No tests match this filter.
          </p>
        )}
        {visible.length > limit && (
          <button
            className="dw-reset"
            onClick={() => setLimit(limit + pageSize)}
          >
            Show more tests
          </button>
        )}
        <p className="dw-note">
          Pass rates use shared test names only. Expand a row to see model,
          latency and failure details.
        </p>
      </div>
    </main>
  );
}
