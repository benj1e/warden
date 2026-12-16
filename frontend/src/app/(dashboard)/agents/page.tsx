"use client"

import { useCallback, useEffect, useState, type FormEvent } from "react"
import Link from "next/link"

type Agent = {
  id: string
  name: string
  description: string | null
  status: "active" | "inactive"
  created_at: string
}

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"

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
  const [showForm, setShowForm] = useState(false)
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

      await apiRequest<Agent>("/agents", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
        }),
      })

      setName("")
      setDescription("")
      setShowForm(false)
      await loadAgents()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create agent"
      )
    } finally {
      setCreating(false)
    }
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
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Agents
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage the AI agents registered with Warden.
          </p>
        </div>

        <button
          onClick={() => setShowForm(!showForm)}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          {showForm ? "Cancel" : "+ Register agent"}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-500">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={createAgent}
          className="space-y-4 rounded-xl border border-border bg-card p-5"
        >
          <div>
            <h2 className="font-medium">Register a new agent</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Add an agent to your Warden environment.
            </p>
          </div>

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

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating || !name.trim()}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              {creating ? "Registering..." : "Create agent"}
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Total agents</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            {agents.length}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Active agents</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            {activeCount}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-medium">Registered agents</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Agents currently registered in this environment.
          </p>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Loading agents...
          </div>
        ) : agents.length === 0 ? (
          <div className="p-10 text-center">
            <p className="font-medium">No agents registered</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Register your first agent to get started.
            </p>
          </div>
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
      </div>
    </div>
  )
}
