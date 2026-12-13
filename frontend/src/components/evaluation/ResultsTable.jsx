import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Loader2,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Fragment, useMemo, useState } from "react";

import { Alert } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SafeMarkdown } from "@/components/shared/SafeMarkdown";
import { formatLatency, formatNumber } from "@/utils/format";

const STATUS = {
  pending: { label: "Queued", variant: "outline" },
  running: { label: "Running", variant: "muted" },
  done: { label: "Done", variant: "success" },
  failed: { label: "Failed", variant: "destructive" },
  cancelled: { label: "Cancelled", variant: "warning" },
};

const STATUS_FILTERS = [
  { value: "all", label: "All statuses" },
  ...Object.entries(STATUS).map(([value, meta]) => ({ value, label: meta.label })),
];

function scoreFor(row, metricId) {
  return (row.scores || []).find((score) => score.metric === metricId);
}

function sortValue(row, key) {
  if (key.startsWith("metric:")) {
    return scoreFor(row, key.slice(7))?.score ?? -1;
  }
  if (key === "latency") return row.latencyMs ?? -1;
  if (key === "temperature") return row.temperature;
  if (key === "repetition") return row.repetition;
  return 0;
}

function SortableHead({ label, sortKey, sort, onSort, className, title, numeric }) {
  const active = sort.key === sortKey;
  const Icon = active ? (sort.dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <TableHead
      className={className}
      title={title}
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 rounded px-1 py-0.5 font-medium transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          numeric ? "w-full justify-end" : ""
        } ${active ? "text-foreground" : ""}`}
      >
        {label}
        <Icon className="size-3 opacity-60" aria-hidden="true" />
      </button>
    </TableHead>
  );
}

export function ResultsTable({ rows, metrics, onRetry, disabled }) {
  const [expanded, setExpanded] = useState(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [temperatureFilter, setTemperatureFilter] = useState("all");
  const [sort, setSort] = useState({ key: null, dir: "asc" });

  const temperatures = useMemo(
    () => [...new Set(rows.map((row) => row.temperature))].sort((a, b) => a - b),
    [rows],
  );

  const visibleRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = rows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => {
        if (needle && !row.prompt.toLowerCase().includes(needle)) return false;
        if (statusFilter !== "all" && row.status !== statusFilter) return false;
        if (temperatureFilter !== "all" && String(row.temperature) !== temperatureFilter) {
          return false;
        }
        return true;
      });
    if (sort.key) {
      filtered.sort((a, b) => {
        const left = sortValue(a.row, sort.key);
        const right = sortValue(b.row, sort.key);
        if (left === right) return a.index - b.index;
        return sort.dir === "asc" ? left - right : right - left;
      });
    }
    return filtered;
  }, [rows, query, statusFilter, temperatureFilter, sort]);

  const filtersActive = Boolean(query) || statusFilter !== "all" || temperatureFilter !== "all";

  function toggleSort(key) {
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" },
    );
  }

  function clearFilters() {
    setQuery("");
    setStatusFilter("all");
    setTemperatureFilter("all");
  }

  if (!rows.length) return null;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <div className="relative w-full max-w-[240px]">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter by prompt text"
            aria-label="Filter rows by prompt text"
            className="h-8 pl-8 text-xs"
          />
        </div>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-8 w-[9.5rem] text-xs" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTERS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={temperatureFilter} onValueChange={setTemperatureFilter}>
          <SelectTrigger className="h-8 w-[9.5rem] text-xs" aria-label="Filter by temperature">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All temperatures</SelectItem>
            {temperatures.map((temperature) => (
              <SelectItem key={temperature} value={String(temperature)}>
                Temperature {temperature}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {filtersActive ? (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <X aria-hidden="true" />
            Clear filters
          </Button>
        ) : null}

        <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
          Showing {visibleRows.length} of {rows.length} rows
        </span>
      </div>

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8" aria-label="Expand" />
              <TableHead className="w-12">#</TableHead>
              <TableHead className="min-w-[180px]">Prompt</TableHead>
              <SortableHead
                label="Temp"
                sortKey="temperature"
                sort={sort}
                onSort={toggleSort}
                numeric
                className="w-16 text-right"
              />
              <SortableHead
                label="Rep"
                sortKey="repetition"
                sort={sort}
                onSort={toggleSort}
                numeric
                className="w-14 text-right"
              />
              <TableHead className="w-28">Status</TableHead>
              {metrics.map((metric) => (
                <SortableHead
                  key={metric.id}
                  label={metric.name}
                  title={metric.description}
                  sortKey={`metric:${metric.id}`}
                  sort={sort}
                  onSort={toggleSort}
                  numeric
                  className="w-20 text-right"
                />
              ))}
              <SortableHead
                label="Latency"
                sortKey="latency"
                sort={sort}
                onSort={toggleSort}
                numeric
                className="w-20 text-right"
              />
              <TableHead className="w-10" aria-label="Actions" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.length ? (
              visibleRows.map(({ row, index }) => {
                const status = STATUS[row.status] || STATUS.pending;
                const isOpen = expanded === row.id;
                return (
                  <Fragment key={row.id}>
                    <TableRow
                      className="cursor-pointer"
                      onClick={() => setExpanded(isOpen ? null : row.id)}
                      aria-expanded={isOpen}
                    >
                      <TableCell className="p-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          tabIndex={-1}
                          aria-hidden="true"
                          onClick={(event) => {
                            event.stopPropagation();
                            setExpanded(isOpen ? null : row.id);
                          }}
                        >
                          {isOpen ? <ChevronDown /> : <ChevronRight />}
                        </Button>
                      </TableCell>
                      <TableCell className="text-[11px] tabular-nums text-muted-foreground">
                        {index + 1}
                      </TableCell>
                      <TableCell className="max-w-[280px] truncate text-xs">{row.prompt}</TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {row.temperature}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {row.repetition + 1}
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-1">
                          <Badge variant={status.variant}>
                            {row.status === "running" ? (
                              <Loader2 className="mr-1 size-3 animate-spin" aria-hidden="true" />
                            ) : null}
                            {status.label}
                          </Badge>
                          {row.scores ? null : row.status === "done" ? (
                            <Badge variant="warning">unscored</Badge>
                          ) : null}
                        </span>
                      </TableCell>
                      {metrics.map((metric) => {
                        const score = scoreFor(row, metric.id);
                        return (
                          <TableCell key={metric.id} className="text-right text-xs tabular-nums">
                            {score ? `${score.score}/5` : "—"}
                          </TableCell>
                        );
                      })}
                      <TableCell className="text-right text-xs tabular-nums">
                        {formatLatency(row.latencyMs)}
                      </TableCell>
                      <TableCell className="p-1 text-right">
                        {row.status === "failed" || row.status === "cancelled" ? (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={disabled}
                            onClick={(event) => {
                              event.stopPropagation();
                              onRetry(row);
                            }}
                            aria-label={`Retry row ${index + 1}`}
                          >
                            <RotateCcw />
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>

                    {isOpen ? (
                      <TableRow className="hover:bg-transparent">
                        <TableCell colSpan={metrics.length + 8} className="bg-muted/20 px-4 py-4">
                          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
                            <div className="space-y-3">
                              <div>
                                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                                  Prompt
                                </p>
                                <p className="mt-1 whitespace-pre-wrap text-xs">{row.prompt}</p>
                              </div>
                              <div>
                                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                                  Response
                                </p>
                                {row.text ? (
                                  <div className="mt-1 max-h-80 overflow-y-auto rounded-md border border-border bg-card px-3 py-2">
                                    <SafeMarkdown content={row.text} />
                                  </div>
                                ) : (
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    No response was received for this row.
                                  </p>
                                )}
                              </div>
                              {row.judgeError ? (
                                <Alert variant="warning" title="Judge failed for this row">
                                  {row.judgeError.message} The row is excluded from averages.
                                </Alert>
                              ) : null}
                              {row.error ? (
                                <Alert variant="error" title="Generation failed">
                                  {row.error.message}
                                </Alert>
                              ) : null}
                            </div>

                            <div className="space-y-3">
                              <div>
                                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                                  Judge rationales
                                </p>
                                {row.scores?.length ? (
                                  <ul className="mt-1 space-y-2">
                                    {row.scores.map((score) => (
                                      <li key={score.metric} className="text-xs">
                                        <span className="font-semibold">
                                          {score.metric_name || score.metric}: {score.score}/5
                                        </span>
                                        <p className="mt-0.5 text-muted-foreground">{score.rationale}</p>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    No judge scores for this row.
                                  </p>
                                )}
                              </div>
                              <dl className="grid grid-cols-2 gap-2 border-t border-border pt-2 text-[11px]">
                                <div>
                                  <dt className="text-muted-foreground">Total tokens</dt>
                                  <dd className="font-medium tabular-nums">
                                    {formatNumber(row.usage?.total_tokens)}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="text-muted-foreground">Finish reason</dt>
                                  <dd className="font-medium">{row.finishReason || "—"}</dd>
                                </div>
                                <div>
                                  <dt className="text-muted-foreground">Generation latency</dt>
                                  <dd className="font-medium tabular-nums">
                                    {formatLatency(row.latencyMs)}
                                  </dd>
                                </div>
                              </dl>
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                );
              })
            ) : (
              <TableRow>
                <TableCell
                  colSpan={metrics.length + 8}
                  className="py-8 text-center text-xs text-muted-foreground"
                >
                  No rows match these filters.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
