import { useState, type FormEvent } from "react";
import {
  Activity,
  ArrowRight,
  ChevronDown,
  FileJson,
  RotateCcw,
} from "lucide-react";
import clsx from "clsx";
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
  return (
    <span className={test.passed ? "text-teal-300" : "text-rose-300"}>
      {test.passed ? "Pass" : "Fail"}
    </span>
  );
}

function Detail({ title, test }: { title: string; test?: TestResult }) {
  return (
    <div className="min-w-0">
      <h3 className="mb-1 text-sm font-semibold text-surface-200">{title}</h3>
      {test ? (
        <>
          <p className="text-sm text-slate-300">
            {test.model} · {Math.round(test.latencyMs)} ms
          </p>
          {test.passed ? (
            <p className="mt-1 text-teal-200">Test passed.</p>
          ) : (
            test.failures.map((message, i) => (
              <p key={i} className="mt-1 text-rose-200">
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
}: {
  label: string;
  count: number;
  total: number;
}) {
  const percent = (100 * count) / total;
  return (
    <div className="flex-1">
      <p className="text-sm font-medium text-slate-300 sm:text-base">{label}</p>
      <p className="my-2 flex flex-wrap items-baseline gap-x-3">
        <strong className="text-3xl tracking-tight sm:text-5xl">
          {Number(percent.toFixed(1))}%
        </strong>
        <span className="text-sm text-slate-300 sm:text-base">
          {count} of {total} passed
        </span>
      </p>
      <div className="mt-4 h-2 rounded-full bg-surface-600">
        <div
          className="h-full rounded-full bg-teal-300"
          style={{ width: percent + "%" }}
        />
      </div>
    </div>
  );
}

const columns =
  "grid grid-cols-[minmax(0,1fr)_3.2rem_3.2rem_1rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_18%_18%_20%_1.25rem]";
const pageSize = 25;

export default function RunComparisonPage() {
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
    <main
      className="min-h-screen bg-surface-950 text-slate-100 tabular-nums [overflow-wrap:anywhere]"
      data-sentry-block
    >
      <div className="mx-auto max-w-5xl px-4 pb-16 sm:px-9">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-700 py-5">
          <span className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Activity size={26} className="text-teal-300" />
            DriftWatch
          </span>
          <div className="flex flex-wrap gap-3">
            {!report.sample && (
              <button
                disabled={busy}
                className="inline-flex items-center gap-2 text-sm"
                onClick={() => display(sampleReport)}
              >
                <RotateCcw size={16} />
                Reset to sample
              </button>
            )}
            <button
              className="btn-secondary inline-flex items-center gap-2 text-sm"
              disabled={busy}
              aria-expanded={importing}
              onClick={() => {
                setError("");
                setImporting(!importing);
              }}
            >
              <FileJson size={16} />
              {importing ? "Cancel" : "Open JSON files"}
            </button>
          </div>
        </header>
        {importing && (
          <form onSubmit={compare} className="card mt-5 space-y-4 p-5">
            <h2 className="text-xl font-bold">Compare local exports</h2>
            <p>
              Choose two runs of the same suite from{" "}
              <code>driftwatch run suite.yml --output json</code>. Files stay in
              this tab. Limit 10 MiB each.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {["Baseline", "Candidate"].map((name) => (
                <label key={name} className="min-w-0">
                  {name}
                  <input
                    type="file"
                    accept=".json,application/json"
                    name={name}
                    required
                    disabled={busy}
                    className="input mt-2 text-sm file:mr-2 file:cursor-pointer file:rounded file:border-0 file:bg-slate-200 file:px-2 file:py-1 file:text-slate-950"
                  />
                </label>
              ))}
            </div>
            {error && (
              <p role="alert" className="text-rose-200">
                {error}
              </p>
            )}
            <button disabled={busy} className="btn-primary">
              {busy ? "Comparing…" : "Compare runs"}
            </button>
          </form>
        )}
        <div className="my-6">
          <p className="mb-1 font-semibold text-teal-300">
            {report.sample ? "Sample data" : "Local files"} · {matched} matched{" "}
            {matched === 1 ? "test" : "tests"}
          </p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {report.suite}
          </h1>
        </div>
        <div className="card flex items-center gap-4 p-4 sm:gap-10 sm:p-6">
          <Rate label="Baseline" count={beforePassed} total={matched} />
          <ArrowRight
            className="shrink-0 text-surface-300"
            aria-hidden
            size={24}
          />
          <Rate label="Candidate" count={afterPassed} total={matched} />
        </div>
        <div
          className="mt-7 flex flex-wrap gap-x-5 gap-y-2 border-b border-surface-600"
          role="group"
          aria-label="Filter tests"
        >
          {filters.map((f, i) =>
            f === "Added or removed" && !counts[i] ? null : (
              <button
                key={f}
                aria-pressed={filter === f}
                onClick={() => select(f)}
                className={clsx(
                  "border-b-[3px] pb-3 text-sm font-semibold sm:text-base",
                  filter === f
                    ? "border-teal-300 text-white"
                    : "border-transparent text-slate-300 hover:text-white",
                )}
              >
                {f} <span className="ml-1 font-mono">{counts[i]}</span>
              </button>
            ),
          )}
        </div>
        <div
          className={clsx(
            columns,
            "px-2 py-3 text-xs font-medium text-slate-400 sm:px-4 sm:text-sm",
          )}
        >
          <span>Test</span>
          <span>Before</span>
          <span>After</span>
          <span className="hidden sm:block">Change</span>
        </div>
        <div className="divide-y divide-surface-700 border-y border-surface-700">
          {visible.slice(0, limit).map((row) => {
            const open = expanded === row.name;
            const change = (
              <span
                className={clsx(
                  "text-sm font-medium sm:text-base",
                  row.status === "regressed"
                    ? "text-rose-300"
                    : row.status === "fixed"
                      ? "text-teal-300"
                      : "text-slate-300",
                )}
              >
                {labels[row.status]}
              </span>
            );
            return (
              <div key={row.name}>
                <button
                  aria-expanded={open}
                  onClick={() => setExpanded(open ? undefined : row.name)}
                  className={clsx(
                    columns,
                    "w-full px-2 py-4 text-left hover:bg-surface-800 sm:px-4 sm:text-lg",
                    open && "bg-surface-800",
                  )}
                >
                  <span className="font-semibold">
                    {row.name}
                    <span className="block sm:hidden">{change}</span>
                  </span>
                  <Outcome test={row.before} />
                  <Outcome test={row.after} />
                  <span className="hidden sm:block">{change}</span>
                  <ChevronDown size={16} className={open ? "rotate-180" : ""} />
                </button>
                {open && (
                  <div className="grid gap-4 bg-surface-900 p-4 sm:grid-cols-2 sm:gap-7 sm:text-lg">
                    <Detail title="Before" test={row.before} />
                    <Detail title="After" test={row.after} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {!visible.length && (
          <p role="status" className="py-5">
            No tests match this filter.
          </p>
        )}
        {visible.length > limit && (
          <button
            className="btn-secondary mt-4"
            onClick={() => setLimit(limit + pageSize)}
          >
            Show more tests
          </button>
        )}
        <p className="mt-5 text-sm text-slate-400">
          Pass rates use shared test names only. Expand a row to see model,
          latency and failure details.
        </p>
      </div>
    </main>
  );
}
