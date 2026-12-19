"use client"

import { useCallback, useEffect, useState, type FormEvent } from "react"
import Link from "next/link"
import { Bot, LoaderCircle, Plus, ShieldCheck, Users } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type Agent = {
  id: string
  name: string
  description: string | null
  status: "active" | "inactive"
  created_at: string
}

type CapabilityIssued = {
  id: string
  agent_id: string
  expires_at: string
  revoked_at: string | null
  created_at: string
  token: string
}

const API_URL = "/api/warden"

async function apiRequest<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  })

  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(
      body?.detail ?? `Request failed (${response.status})`
    )
  }

  return response.json()
}

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([])
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [busyAgent, setBusyAgent] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [step, setStep] = useState<"agent" | "setup">("agent")
  const [createdAgent, setCreatedAgent] = useState<Agent | null>(null)
  const [expiresAt, setExpiresAt] = useState("")
  const [resource, setResource] = useState("")
  const [action, setAction] = useState("")
  const [createdCapabilityId, setCreatedCapabilityId] = useState("")
  const [issuedToken, setIssuedToken] = useState("")
  const [permissionCreated, setPermissionCreated] = useState(false)
  const [setupBusy, setSetupBusy] = useState(false)
  const [partialSuccess, setPartialSuccess] = useState("")
  const [error, setError] = useState("")

  const loadAgents = useCallback(async () => {
    try {
      setError("")
      const data = await apiRequest<Agent[]>("/agents")
      setAgents(data)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load agents"
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAgents()
  }, [loadAgents])

  async function createAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!name.trim()) return

    try {
      setCreating(true)
      setError("")

      const agent = await apiRequest<Agent>("/agents", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
        }),
      })

      setCreatedAgent(agent)
      setName("")
      setDescription("")
      setStep("setup")
      setError("")
      await loadAgents()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create agent"
      )
    } finally {
      setCreating(false)
    }
  }

  async function completeInitialSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!createdAgent || (!createdCapabilityId && !expiresAt) || !resource.trim() || !action.trim()) return

    let capabilityId = createdCapabilityId

    try {
      setSetupBusy(true)
      setError("")

      if (!capabilityId) {
        const capability = await apiRequest<CapabilityIssued>(
          `/agents/${createdAgent.id}/capabilities`,
          {
            method: "POST",
            body: JSON.stringify({
              expires_at: new Date(expiresAt).toISOString(),
            }),
          }
        )
        capabilityId = capability.id
        setCreatedCapabilityId(capabilityId)
        setIssuedToken(capability.token)
      }

      await apiRequest(
        `/capabilities/${capabilityId}/permissions`,
        {
          method: "POST",
          body: JSON.stringify({
            resource: resource.trim(),
            action: action.trim(),
          }),
        }
      )

      setPermissionCreated(true)
      setPartialSuccess("")
      setError("")
      await loadAgents()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to complete initial setup"
      setError(message)
      if (capabilityId) {
        setPartialSuccess("The capability was created, but permission creation failed. Retry the permission below without creating another capability.")
      }
    } finally {
      setSetupBusy(false)
    }
  }

  function resetSetup() {
    setStep("agent")
    setCreatedAgent(null)
    setExpiresAt("")
    setResource("")
    setAction("")
    setCreatedCapabilityId("")
    setIssuedToken("")
    setPermissionCreated(false)
    setPartialSuccess("")
    setError("")
  }

  async function toggleAgent(agent: Agent) {
    const newStatus =
      agent.status === "active" ? "inactive" : "active"

    try {
      setBusyAgent(agent.id)
      setError("")

      await apiRequest<Agent>(`/agents/${agent.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus }),
      })

      await loadAgents()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update agent"
      )
    } finally {
      setBusyAgent(null)
    }
  }

  const activeCount = agents.filter(
    (agent) => agent.status === "active"
  ).length

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Workspace / Access</p>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Agents
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage the AI agents registered with Warden.
          </p>
        </div>
        </div>

        <Button
          onClick={() => {
            resetSetup()
            setDialogOpen(true)
          }}
          className="w-fit gap-2 shadow-sm"
        >
          <Plus className="size-4" /> Register agent
        </Button>
      </section>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-500">
          {error}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open && (creating || setupBusy)) return
          setDialogOpen(open)
          if (!open) resetSetup()
        }}
      >
        <DialogContent>
          {step === "agent" ? (
            <form onSubmit={createAgent} className="space-y-5">
              <DialogHeader>
                <DialogTitle>Register a new agent</DialogTitle>
                <DialogDescription>
                  Add an agent, then configure its initial capability and permission.
                </DialogDescription>
              </DialogHeader>
          <div className="space-y-2">
            <label htmlFor="agent-name" className="text-sm font-medium">
              Agent name
            </label>
            <input
              id="agent-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. CRM Assistant"
              maxLength={100}
              required
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="agent-description"
              className="text-sm font-medium"
            >
              Description
            </label>
            <textarea
              id="agent-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does this agent do?"
              rows={3}
              className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

              <DialogFooter>
                <button
                  type="button"
                  onClick={() => setDialogOpen(false)}
                  disabled={creating}
                  className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !name.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creating && <LoaderCircle className="size-4 animate-spin" />}
                  {creating ? "Creating agent..." : "Create agent"}
                </button>
              </DialogFooter>
            </form>
          ) : (
            <form onSubmit={completeInitialSetup} className="space-y-5">
              <DialogHeader>
                <DialogTitle>Configure initial access</DialogTitle>
                <DialogDescription>
                  Create a capability and its required permission for {createdAgent?.name}.
                </DialogDescription>
              </DialogHeader>

              {partialSuccess && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
                  {partialSuccess}
                </div>
              )}

              {error && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-500">
                  {error}
                </div>
              )}

{permissionCreated ? (
                <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
                  <p className="text-sm font-medium">Initial access configured</p>
                  <p className="text-sm text-muted-foreground">
                    The capability and its permission were created successfully. Copy the token below before closing; it will not be shown again.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <label htmlFor="capability-expiry" className="text-sm font-medium">Capability expiry</label>
                    <input
                      id="capability-expiry"
                      type="datetime-local"
                      value={expiresAt}
                      onChange={(event) => setExpiresAt(event.target.value)}
                      required={!createdCapabilityId}
                      disabled={Boolean(createdCapabilityId)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <label htmlFor="permission-resource" className="text-sm font-medium">Resource</label>
                      <input
                        id="permission-resource"
                        value={resource}
                        onChange={(event) => setResource(event.target.value)}
                        placeholder="e.g. crm"
                        required
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="permission-action" className="text-sm font-medium">Action</label>
                      <input
                        id="permission-action"
                        value={action}
                        onChange={(event) => setAction(event.target.value)}
                        placeholder="read or update"
                        required
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                  </div>
                </>
              )}

              {createdCapabilityId && (
                <p className="text-xs text-muted-foreground">Retained capability ID: <span className="break-all font-mono">{createdCapabilityId}</span></p>
              )}

              {issuedToken && (
                <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
                  <div>
                    <p className="text-sm font-medium">Capability token</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Copy this token now. Warden stores only its hash, so it cannot be retrieved later.
                    </p>
                  </div>
                  <code className="block break-all rounded-md border border-border bg-background p-3 text-xs">
                    {issuedToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(issuedToken)}
                    className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
                  >
                    Copy token
                  </button>
                </div>
              )}

              <DialogFooter>
                {permissionCreated ? (
                  <button
                    type="button"
                    onClick={() => {
                      resetSetup()
                      setDialogOpen(false)
                    }}
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
                  >
                    Done
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setDialogOpen(false)}
                      disabled={setupBusy}
                      className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={setupBusy || (!expiresAt && !createdCapabilityId) || !resource.trim() || !action.trim()}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {setupBusy && <LoaderCircle className="size-4 animate-spin" />}
                      {setupBusy ? "Saving..." : createdCapabilityId ? "Retry permission" : "Create capability & permission"}
                    </button>
                  </>
                )}
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <section className="grid gap-3 sm:grid-cols-2">
        <Card className="border-border bg-card"><CardContent className="flex items-center gap-3 p-5"><div className="rounded-lg bg-secondary p-2.5 text-primary"><Users className="size-4" /></div><div><p className="text-xs text-muted-foreground">Registered agents</p><p className="mt-1 font-mono text-2xl tabular-nums">{agents.length}</p></div></CardContent></Card>
        <Card className="border-border bg-card"><CardContent className="flex items-center gap-3 p-5"><div className="rounded-lg bg-secondary p-2.5 text-primary"><ShieldCheck className="size-4" /></div><div><p className="text-xs text-muted-foreground">Active agents</p><p className="mt-1 font-mono text-2xl tabular-nums">{activeCount}</p></div></CardContent></Card>
      </section>

      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className="flex flex-col justify-between gap-2 border-b border-border px-5 py-4 sm:flex-row sm:items-center">
          <div><h2 className="font-medium">Registered agents</h2><p className="mt-1 text-xs text-muted-foreground">Manage agent status and inspect each agent\u2019s capabilities.</p></div>
          <Badge variant="outline" className="w-fit border-border text-muted-foreground">{agents.length} total</Badge>
        </div>

        {loading ? (
          <div className="space-y-3 p-6">{Array.from({ length: 3 }, (_, index) => <div key={index} className="flex gap-3"><div className="size-9 animate-pulse rounded-lg bg-muted" /><div className="flex-1 space-y-2 py-1"><div className="h-3 w-1/3 animate-pulse rounded bg-muted" /><div className="h-3 w-2/3 animate-pulse rounded bg-muted" /></div></div>)}</div>
        ) : agents.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-12 text-center"><div className="flex size-11 items-center justify-center rounded-xl border border-border bg-secondary/50 text-muted-foreground"><Bot className="size-5" /></div><p className="mt-3 text-sm font-medium">No agents registered</p><p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">Create your first agent, issue a scoped capability, and choose exactly which operations it can perform.</p><Button size="sm" className="mt-4 gap-2" onClick={() => { resetSetup(); setDialogOpen(true); }}><Plus className="size-3.5" /> Register your first agent</Button></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/30 text-muted-foreground">
                <tr>
                  <th className="px-5 py-3 font-medium">Agent</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Created</th>
                  <th className="px-5 py-3 text-right font-medium">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-border">
                {agents.map((agent) => (
                  <tr key={agent.id} className="transition-colors hover:bg-muted/20">
                    <td className="px-5 py-4">
                      <Link
                        href={`/agents/${agent.id}`}
                        className="font-medium transition-colors hover:text-primary"
                        >
                        {agent.name}
                    </Link>
                      <p className="mt-1 max-w-sm truncate text-xs text-muted-foreground">
                        {agent.description || "No description"}
                      </p>
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        {agent.id}
                      </p>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium ${
                          agent.status === "active"
                            ? "bg-primary/10 text-primary"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            agent.status === "active"
                              ? "bg-primary"
                              : "bg-muted-foreground"
                          }`}
                        />
                        {agent.status}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-muted-foreground">
                      {new Date(agent.created_at).toLocaleDateString()}
                    </td>

                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => void toggleAgent(agent)}
                        disabled={busyAgent === agent.id}
                        className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                      >
                        {busyAgent === agent.id
                          ? "Updating..."
                          : agent.status === "active"
                            ? "Deactivate"
                            : "Activate"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
