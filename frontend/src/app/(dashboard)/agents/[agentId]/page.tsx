"use client"

import { Suspense, useCallback, useEffect, useState, type FormEvent } from "react"
import { useParams } from "next/navigation"
import Link from "next/link"

type Agent = {
  id: string
  name: string
  description: string | null
  status: "active" | "inactive"
  created_at: string
}

type Capability = {
  id: string
  agent_id: string
  expires_at: string
  revoked_at: string | null
  created_at: string
}

type IssuedCapability = Capability & {
  token: string
}

type Permission = {
  id: string
  capability_id: string
  resource: string
  action: string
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
    throw new Error(body?.detail ?? `Request failed (${response.status})`)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json()
}

function AgentDetailsContent({ agentId }: { agentId: string }) {
  const [agent, setAgent] = useState<Agent | null>(null)
  const [capabilities, setCapabilities] = useState<Capability[]>([])
  const [permissions, setPermissions] = useState<Record<string, Permission[]>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const [expiresAt, setExpiresAt] = useState("")
  const [issuedToken, setIssuedToken] = useState("")

  const [resource, setResource] = useState("")
  const [action, setAction] = useState("")
  const [permissionTarget, setPermissionTarget] = useState("")

  const loadAgent = useCallback(async () => {
    try {
      setError("")

      const [agentData, capabilityData] = await Promise.all([
        apiRequest<Agent>(`/agents/${agentId}`),
        apiRequest<Capability[]>(`/agents/${agentId}/capabilities`),
      ])

      const permissionEntries = await Promise.all(
        capabilityData.map(async (capability) => {
          const data = await apiRequest<Permission[]>(
            `/capabilities/${capability.id}/permissions`
          )
          return [capability.id, data] as const
        })
      )

      setAgent(agentData)
      setCapabilities(capabilityData)
      setPermissions(Object.fromEntries(permissionEntries))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load agent")
    } finally {
      setLoading(false)
    }
  }, [agentId])

  useEffect(() => {
    void loadAgent()
  }, [loadAgent])

  async function issueCapability(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!expiresAt) return

    try {
      setBusy(true)
      setError("")
      setIssuedToken("")

      const result = await apiRequest<IssuedCapability>(
        `/agents/${agentId}/capabilities`,
        {
          method: "POST",
          body: JSON.stringify({
            expires_at: new Date(expiresAt).toISOString(),
          }),
        }
      )

      setIssuedToken(result.token)
      setExpiresAt("")
      await loadAgent()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to issue capability")
    } finally {
      setBusy(false)
    }
  }

  async function revokeCapability(capabilityId: string) {
    try {
      setBusy(true)
      setError("")

      await apiRequest(
        `/capabilities/${capabilityId}/revoke`,
        { method: "PATCH" }
      )

      await loadAgent()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke capability")
    } finally {
      setBusy(false)
    }
  }

  async function createPermission(
    event: FormEvent<HTMLFormElement>,
    capabilityId: string
  ) {
    event.preventDefault()

    try {
      setBusy(true)
      setError("")

      await apiRequest<Permission>(
        `/capabilities/${capabilityId}/permissions`,
        {
          method: "POST",
          body: JSON.stringify({
            resource: resource.trim(),
            action: action.trim(),
          }),
        }
      )

      setResource("")
      setAction("")
      setPermissionTarget("")
      await loadAgent()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create permission")
    } finally {
      setBusy(false)
    }
  }

  async function deletePermission(
    capabilityId: string,
    permissionId: string
  ) {
    try {
      setBusy(true)
      setError("")

      await apiRequest(
        `/capabilities/${capabilityId}/permissions/${permissionId}`,
        { method: "DELETE" }
      )

      await loadAgent()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete permission")
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading agent...</p>
  }

  if (!agent) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-red-500">{error || "Agent not found."}</p>
        <Link href="/agents" className="text-sm text-primary hover:underline">
          Back to agents
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/agents"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Agents
        </Link>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {agent.name}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {agent.description || "No description provided."}
            </p>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              agent.status === "active"
                ? "bg-primary/10 text-primary"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {agent.status}
          </span>
        </div>

        <p className="mt-3 break-all font-mono text-xs text-muted-foreground">
          {agent.id}
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-500">
          {error}
        </div>
      )}

      {issuedToken && (
        <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-5">
          <div>
            <h2 className="font-medium">Capability issued</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Copy this token now. It will not be shown again.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <code className="min-w-0 flex-1 break-all rounded-lg border border-border bg-background p-3 text-xs">
              {issuedToken}
            </code>
            <button
              onClick={() => void navigator.clipboard.writeText(issuedToken)}
              className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-muted"
            >
              Copy token
            </button>
          </div>

          <button
            onClick={() => setIssuedToken("")}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Dismiss
          </button>
        </div>
      )}

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Capabilities</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage the access tokens issued to this agent.
          </p>
        </div>

        <form
          onSubmit={issueCapability}
          className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-2">
            <label htmlFor="expiry" className="text-sm font-medium">
              Token expiration
            </label>
            <input
              id="expiry"
              type="datetime-local"
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
              required
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={busy || !expiresAt || agent.status !== "active"}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
          >
            {busy ? "Please wait..." : "Issue capability"}
          </button>
        </form>

        {agent.status !== "active" && (
          <p className="text-sm text-muted-foreground">
            Activate this agent before issuing new capabilities.
          </p>
        )}

        {capabilities.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-8 text-center">
            <p className="font-medium">No capabilities issued</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Issue a capability to give this agent authenticated access.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {capabilities.map((capability) => {
              const revoked = capability.revoked_at !== null
              const expired = new Date(capability.expires_at) <= new Date()
              const permissionsForCapability =
                permissions[capability.id] ?? []

              return (
                <div
                  key={capability.id}
                  className="space-y-4 rounded-xl border border-border bg-card p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-muted-foreground">
                        {capability.id}
                      </p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        Created {new Date(capability.created_at).toLocaleString()}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Expires {new Date(capability.expires_at).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          revoked || expired
                            ? "bg-muted text-muted-foreground"
                            : "bg-primary/10 text-primary"
                        }`}
                      >
                        {revoked ? "Revoked" : expired ? "Expired" : "Active"}
                      </span>

                      {!revoked && !expired && (
                        <button
                          onClick={() => void revokeCapability(capability.id)}
                          disabled={busy}
                          className="text-sm text-red-500 hover:underline disabled:opacity-50"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-border pt-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-medium">Permissions</h3>
                        <p className="text-xs text-muted-foreground">
                          {permissionsForCapability.length} permission(s)
                        </p>
                      </div>

                      {!revoked && !expired && (
                        <button
                          onClick={() =>
                            setPermissionTarget(
                              permissionTarget === capability.id
                                ? ""
                                : capability.id
                            )
                          }
                          className="text-sm font-medium text-primary hover:underline"
                        >
                          {permissionTarget === capability.id
                            ? "Cancel"
                            : "Add permission"}
                        </button>
                      )}
                    </div>

                    {permissionsForCapability.length > 0 ? (
                      <div className="space-y-2">
                        {permissionsForCapability.map((permission) => (
                          <div
                            key={permission.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2"
                          >
                            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                              <span>{permission.resource}</span>
                              <span className="text-muted-foreground">/</span>
                              <span>{permission.action}</span>
                            </div>

                            {!revoked && !expired && (
                              <button
                                onClick={() =>
                                  void deletePermission(
                                    capability.id,
                                    permission.id
                                  )
                                }
                                disabled={busy}
                                className="text-xs text-red-500 hover:underline disabled:opacity-50"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        No permissions assigned.
                      </p>
                    )}

                    {permissionTarget === capability.id && (
                      <form
                        onSubmit={(event) =>
                          void createPermission(event, capability.id)
                        }
                        className="mt-4 grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-2"
                      >
                        <div className="space-y-1">
                          <label className="text-xs font-medium">
                            Resource
                          </label>
                          <input
                            value={resource}
                            onChange={(event) => setResource(event.target.value)}
                            placeholder="e.g. crm.contacts"
                            maxLength={100}
                            required
                            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-medium">
                            Action
                          </label>
                          <input
                            value={action}
                            onChange={(event) => setAction(event.target.value)}
                            placeholder="e.g. read"
                            maxLength={100}
                            required
                            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <button
                            type="submit"
                            disabled={busy || !resource.trim() || !action.trim()}
                            className="rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                          >
                            Add permission
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

function AgentDetailsRoute() {
  const { agentId } = useParams<{ agentId: string }>()

  return <AgentDetailsContent agentId={agentId} />
}

export default function AgentDetailsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading agent...</p>}>
      <AgentDetailsRoute />
    </Suspense>
  )
}
