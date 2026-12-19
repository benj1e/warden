"use client"

import { useEffect, useState } from "react"
import { apiRequest } from "@/lib/api"

type AuditEvent = {
  id: string
  agent_id: string | null
  capability_id: string | null
  execution_id: string | null
  details: Record<string, unknown> | null
  event_type: string
  resource: string | null
  action: string | null
  outcome: string
  reason: string | null
  created_at: string
}

export default function AuditLogsPage() {
  const [events, setEvents] = useState<AuditEvent[]>([])
  const [agentId, setAgentId] = useState("")
  const [eventType, setEventType] = useState("")
  const [outcome, setOutcome] = useState("")
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0)
  const [error, setError] = useState("")

  async function load(nextPage = page) {
    try {
      setLoading(true)
      setError("")
      const pageSize = 25
      const params = new URLSearchParams({ limit: String(pageSize), offset: String(nextPage * pageSize) })
      if (agentId) params.set("agent_id", agentId)
      if (eventType) params.set("event_type", eventType)
      if (outcome) params.set("outcome", outcome)
      setEvents(await apiRequest<AuditEvent[]>(`/audit-events?${params}`))
      setPage(nextPage)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit events")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div><h1 className="text-2xl font-semibold tracking-tight">Audit logs</h1><p className="mt-1 text-sm text-muted-foreground">Review authorization and execution activity for this workspace.</p></div>
      {error && <div className="rounded-lg border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-500">{error}</div>}
      <div className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-4">
        <input value={agentId} onChange={(e) => setAgentId(e.target.value)} placeholder="Agent ID" className="h-9 rounded-lg border border-border bg-background px-3 text-sm" />
        <input value={eventType} onChange={(e) => setEventType(e.target.value)} placeholder="Event type" className="h-9 rounded-lg border border-border bg-background px-3 text-sm" />
        <select value={outcome} onChange={(e) => setOutcome(e.target.value)} className="h-9 rounded-lg border border-border bg-background px-3 text-sm"><option value="">All outcomes</option><option value="allowed">Allowed</option><option value="denied">Denied</option><option value="failed">Failed</option><option value="rejected">Rejected</option><option value="blocked">Blocked</option><option value="success">Success</option></select>
        <button onClick={() => void load(0)} className="h-9 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">Apply filters</button>
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading audit events...</div> : events.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">No audit events match these filters.</div> : <div className="divide-y divide-border">{events.map((event) => <details key={event.id} className="px-5 py-4"><summary className="grid cursor-pointer list-none gap-2 md:grid-cols-[1fr_1fr_auto]"><div><p className="text-sm font-medium">{event.resource ?? event.event_type}{event.action ? ` / ${event.action}` : ""}</p><p className="mt-1 text-xs text-muted-foreground">{event.reason ?? event.event_type}</p></div><p className="break-all font-mono text-xs text-muted-foreground">{event.agent_id ?? "—"}</p><div className="text-right"><p className="text-xs font-medium">{event.outcome}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(event.created_at).toLocaleString()}</p></div></summary><div className="mt-4 grid gap-2 rounded-lg bg-muted/50 p-3 text-xs sm:grid-cols-2"><p><span className="text-muted-foreground">Event ID:</span> <span className="break-all font-mono">{event.id}</span></p><p><span className="text-muted-foreground">Capability:</span> <span className="break-all font-mono">{event.capability_id ?? "—"}</span></p><p><span className="text-muted-foreground">Execution:</span> <span className="break-all font-mono">{event.execution_id ?? "—"}</span></p><pre className="overflow-x-auto sm:col-span-2">{JSON.stringify(event.details ?? {}, null, 2)}</pre></div></details>)}</div>}
      </div>
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">Page {page + 1} · 25 events per page</p>
        <div className="flex gap-2">
          <button onClick={() => void load(page - 1)} disabled={page === 0 || loading} className="rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40">Previous</button>
          <button onClick={() => void load(page + 1)} disabled={events.length < 25 || loading} className="rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40">Next</button>
        </div>
      </div>
    </div>
  )
}
