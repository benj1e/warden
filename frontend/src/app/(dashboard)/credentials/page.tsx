"use client"

import { useEffect, useState, type FormEvent } from "react"
import { LoaderCircle, Trash2 } from "lucide-react"
import { apiRequest } from "@/lib/api"
import { Button } from "@/components/ui/button"

type Agent = { id: string; name: string; status: string }
type Credential = { id: string; agent_id: string; provider: string; created_at: string }

export default function CredentialsPage() {
  const [agents, setAgents] = useState<Agent[]>([])
  const [credentials, setCredentials] = useState<Credential[]>([])
  const [agentId, setAgentId] = useState("")
  const [provider, setProvider] = useState("")
  const [secret, setSecret] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState("")
  const [error, setError] = useState("")

  async function load() {
    try {
      setError("")
      const agentData = await apiRequest<Agent[]>("/agents")
      setAgents(agentData)
      const credentialLists = await Promise.all(agentData.map(async (agent) => {
        try {
          return await apiRequest<Credential[]>(`/agents/${agent.id}/credentials`)
        } catch {
          return []
        }
      }))
      setCredentials(credentialLists.flat())
      if (!agentId && agentData[0]) setAgentId(agentData[0].id)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load credentials")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  async function createCredential(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!agentId || !provider.trim() || !secret.trim()) return
    try {
      setSaving(true)
      setError("")
      await apiRequest(`/agents/${agentId}/credentials`, {
        method: "POST",
        body: JSON.stringify({ provider: provider.trim(), secret }),
      })
      setProvider("")
      setSecret("")
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create credential")
    } finally {
      setSaving(false)
    }
  }

  async function deleteCredential(id: string) {
    try {
      setDeleting(id)
      await apiRequest(`/credentials/${id}`, { method: "DELETE" })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete credential")
    } finally {
      setDeleting("")
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div><h1 className="text-2xl font-semibold tracking-tight">Credentials</h1><p className="mt-1 text-sm text-muted-foreground">Manage encrypted credentials used by agent operations.</p></div>
      {error && <div className="rounded-lg border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-500">{error}</div>}
      <form onSubmit={createCredential} className="grid gap-4 rounded-xl border border-border bg-card p-5 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end">
        <div className="space-y-2"><label className="text-sm font-medium" htmlFor="credential-agent">Agent</label><select id="credential-agent" value={agentId} onChange={(e) => setAgentId(e.target.value)} className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm" required>{agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></div>
        <div className="space-y-2"><label className="text-sm font-medium" htmlFor="credential-provider">Provider</label><input id="credential-provider" value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="mock_crm" required className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm" /></div>
        <div className="space-y-2"><label className="text-sm font-medium" htmlFor="credential-secret">Secret JSON</label><input id="credential-secret" type="password" autoComplete="new-password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={'{"username":"...","password":"..."}'} required className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm" /></div>
        <Button type="submit" disabled={saving || !agentId || !provider.trim() || !secret.trim()}>{saving && <LoaderCircle className="size-4 animate-spin" />}Add credential</Button>
      </form>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4"><h2 className="font-medium">Stored credentials</h2></div>
        {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading credentials...</div> : credentials.length === 0 ? <div className="p-8 text-center text-sm text-muted-foreground">No credentials stored.</div> : <div className="divide-y divide-border">{credentials.map((credential) => { const agent = agents.find((item) => item.id === credential.agent_id); return <div key={credential.id} className="flex items-center justify-between gap-4 px-5 py-4"><div><p className="font-medium">{credential.provider}</p><p className="mt-1 text-xs text-muted-foreground">{agent?.name ?? credential.agent_id} · {new Date(credential.created_at).toLocaleString()}</p></div><Button variant="ghost" size="icon" onClick={() => void deleteCredential(credential.id)} disabled={deleting === credential.id} aria-label="Delete credential">{deleting === credential.id ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}</Button></div> })}</div>}
      </div>
    </div>
  )
}
