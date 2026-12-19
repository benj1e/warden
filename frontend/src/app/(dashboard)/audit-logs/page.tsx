"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, ChevronDown, ChevronLeft, ChevronRight, Filter, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";

import { apiRequest } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type AuditEvent = {
  id: string;
  agent_id: string | null;
  capability_id: string | null;
  execution_id: string | null;
  details: Record<string, unknown> | null;
  event_type: string;
  resource: string | null;
  action: string | null;
  outcome: string;
  reason: string | null;
  created_at: string;
};

type Filters = { agentId: string; eventType: string; outcome: string };

function outcomeClass(outcome: string) {
  if (["denied", "blocked", "failed", "rejected"].includes(outcome)) return "border-destructive/30 text-destructive";
  if (["success", "allowed"].includes(outcome)) return "border-primary/30 text-primary";
  return "border-border text-muted-foreground";
}

export default function AuditLogsPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [filters, setFilters] = useState<Filters>({ agentId: "", eventType: "", outcome: "" });
  const [appliedFilters, setAppliedFilters] = useState<Filters>({ agentId: "", eventType: "", outcome: "" });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");

  const load = useCallback(async (nextPage: number) => {
    try {
      setLoading(true);
      setError("");
      const pageSize = 25;
      const params = new URLSearchParams({ limit: String(pageSize), offset: String(nextPage * pageSize) });
      if (appliedFilters.agentId) params.set("agent_id", appliedFilters.agentId);
      if (appliedFilters.eventType) params.set("event_type", appliedFilters.eventType);
      if (appliedFilters.outcome) params.set("outcome", appliedFilters.outcome);
      setEvents(await apiRequest<AuditEvent[]>(`/audit-events?${params}`));
      setPage(nextPage);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit events");
    } finally {
      setLoading(false);
    }
  }, [appliedFilters]);

  useEffect(() => { void load(0); }, [load]);

  function applyFilters() {
    setAppliedFilters({ ...filters });
    if (JSON.stringify(filters) === JSON.stringify(appliedFilters)) void load(0);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Workspace / Observability</p>
          <h1 className="text-3xl font-semibold tracking-tight">Audit logs</h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">A chronological record of authorization decisions and agent execution outcomes.</p>
        </div>
        <Badge variant="outline" className="w-fit gap-2 border-border px-3 py-1.5 text-muted-foreground"><Activity className="size-3.5" /> Append-only event history</Badge>
      </section>

      {error && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}

      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2"><Filter className="size-4 text-primary" /><CardTitle className="text-sm">Filter events</CardTitle></div>
          <CardDescription>Narrow the event history by agent, event type, or outcome.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto]">
            <input value={filters.agentId} onChange={(event) => setFilters((current) => ({ ...current, agentId: event.target.value }))} placeholder="Filter by agent ID" aria-label="Filter by agent ID" className="h-10 rounded-lg border border-input bg-background px-3 text-sm outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring" />
            <input value={filters.eventType} onChange={(event) => setFilters((current) => ({ ...current, eventType: event.target.value }))} placeholder="Event type" aria-label="Filter by event type" className="h-10 rounded-lg border border-input bg-background px-3 text-sm outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring" />
            <select value={filters.outcome} onChange={(event) => setFilters((current) => ({ ...current, outcome: event.target.value }))} aria-label="Filter by outcome" className="h-10 rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="">All outcomes</option><option value="allowed">Allowed</option><option value="denied">Denied</option><option value="failed">Failed</option><option value="rejected">Rejected</option><option value="blocked">Blocked</option><option value="success">Success</option>
            </select>
            <div className="flex gap-2">
              <Button onClick={applyFilters} className="flex-1 gap-2"><Filter className="size-3.5" /> Apply</Button>
              <Button variant="outline" size="icon" aria-label="Refresh audit events" onClick={() => void load(page)} disabled={loading}><RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /></Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden border-border bg-card">
        <CardHeader className="border-b border-border bg-secondary/15">
          <div className="flex items-center justify-between gap-3"><div><CardTitle className="text-base">Event history</CardTitle><CardDescription className="mt-1">Select an event to inspect its recorded metadata.</CardDescription></div><Badge variant="outline" className="font-mono text-[10px]">Page {page + 1}</Badge></div>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? <div className="space-y-4 p-6">{Array.from({ length: 5 }, (_, index) => <div key={index} className="flex gap-3"><div className="size-9 animate-pulse rounded-lg bg-muted" /><div className="flex-1 space-y-2 py-1"><div className="h-3 w-1/3 animate-pulse rounded bg-muted" /><div className="h-3 w-2/3 animate-pulse rounded bg-muted" /></div></div>)}</div> : events.length === 0 ? (
            <div className="flex flex-col items-center px-5 py-12 text-center">
              <div className="flex size-11 items-center justify-center rounded-xl border border-border bg-secondary/50 text-muted-foreground"><Activity className="size-5" /></div>
              <p className="mt-3 text-sm font-medium">No events found</p>
              <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">Try clearing a filter, or run an agent operation to create the first audit event.</p>
              <Button variant="outline" size="sm" className="mt-4" onClick={() => { const empty = { agentId: "", eventType: "", outcome: "" }; setFilters(empty); setAppliedFilters(empty); }}>Clear filters</Button>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {events.map((event) => {
                const problem = ["denied", "blocked", "failed", "rejected"].includes(event.outcome);
                return (
                  <details key={event.id} className="group px-5 py-4 open:bg-secondary/15">
                    <summary className="grid cursor-pointer list-none items-center gap-3 outline-none focus-visible:ring-2 focus-visible:ring-ring md:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_auto_auto]">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary/50">{problem ? <ShieldAlert className="size-4 text-destructive" /> : <ShieldCheck className="size-4 text-primary" />}</div>
                        <div className="min-w-0"><p className="truncate text-sm font-medium">{event.resource ?? event.event_type}{event.action ? ` / ${event.action}` : ""}</p><p className="mt-1 truncate text-xs text-muted-foreground">{event.reason ?? event.event_type}</p></div>
                      </div>
                      <p className="truncate font-mono text-[10px] text-muted-foreground">{event.agent_id ?? "Workspace event"}</p>
                      <Badge variant="outline" className={outcomeClass(event.outcome)}>{event.outcome}</Badge>
                      <div className="flex items-center gap-2 text-right"><span className="whitespace-nowrap font-mono text-[10px] text-muted-foreground">{new Date(event.created_at).toLocaleString()}</span><ChevronDown className="size-3.5 text-muted-foreground transition-transform group-open:rotate-180" /></div>
                    </summary>
                    <div className="mt-4 grid gap-3 rounded-xl border border-border bg-background/60 p-4 text-xs sm:grid-cols-2">
                      <p><span className="text-muted-foreground">Event ID</span><br /><span className="mt-1 block break-all font-mono">{event.id}</span></p>
                      <p><span className="text-muted-foreground">Capability</span><br /><span className="mt-1 block break-all font-mono">{event.capability_id ?? "—"}</span></p>
                      <p><span className="text-muted-foreground">Execution</span><br /><span className="mt-1 block break-all font-mono">{event.execution_id ?? "—"}</span></p>
                      <p><span className="text-muted-foreground">Agent</span><br /><span className="mt-1 block break-all font-mono">{event.agent_id ?? "—"}</span></p>
                      <pre className="overflow-x-auto rounded-lg bg-secondary/40 p-3 text-[11px] leading-5 sm:col-span-2">{JSON.stringify(event.details ?? {}, null, 2)}</pre>
                    </div>
                  </details>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">25 events per page · newest first</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load(page - 1)} disabled={page === 0 || loading}><ChevronLeft className="mr-1 size-3.5" /> Previous</Button>
          <Button variant="outline" size="sm" onClick={() => void load(page + 1)} disabled={events.length < 25 || loading}>Next <ChevronRight className="ml-1 size-3.5" /></Button>
        </div>
      </div>
    </div>
  );
}
