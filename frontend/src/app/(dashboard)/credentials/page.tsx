"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { KeyRound, LoaderCircle, LockKeyhole, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";

import { apiRequest } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Agent = { id: string; name: string; status: string };
type Credential = { id: string; agent_id: string; provider: string; created_at: string };

export default function CredentialsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [agentId, setAgentId] = useState("");
  const [provider, setProvider] = useState("");
  const [secret, setSecret] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      const agentData = await apiRequest<Agent[]>("/agents");
      setAgents(agentData);
      setAgentId((current) => current || agentData[0]?.id || "");
      const lists = await Promise.all(agentData.map(async (agent) => {
        try {
          return await apiRequest<Credential[]>(`/agents/${agent.id}/credentials`);
        } catch {
          return [];
        }
      }));
      setCredentials(lists.flat());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load credentials");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function createCredential(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!agentId || !provider.trim() || !secret.trim()) return;
    try {
      setSaving(true);
      setError("");
      setNotice("");
      await apiRequest(`/agents/${agentId}/credentials`, {
        method: "POST",
        body: JSON.stringify({ provider: provider.trim(), secret }),
      });
      setProvider("");
      setSecret("");
      setNotice("Credential stored. Its secret is encrypted and will not be shown again.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create credential");
    } finally {
      setSaving(false);
    }
  }

  async function deleteCredential(id: string) {
    if (!window.confirm("Delete this stored credential? Agents using it may no longer be able to run.")) return;
    try {
      setDeleting(id);
      setError("");
      setNotice("");
      await apiRequest(`/credentials/${id}`, { method: "DELETE" });
      setNotice("Credential deleted.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete credential");
    } finally {
      setDeleting("");
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">Workspace / Security</p>
          <h1 className="text-3xl font-semibold tracking-tight">Credentials</h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">Store the application credentials your agents need. Warden encrypts secrets before they are saved and never returns plaintext credentials.</p>
        </div>
        <Badge variant="outline" className="w-fit gap-2 border-primary/30 px-3 py-1.5 text-primary"><LockKeyhole className="size-3.5" /> Encrypted storage</Badge>
      </section>

      {error && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-primary">{notice}</div>}

      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <Card className="h-fit border-border bg-card">
          <CardHeader>
            <div className="mb-1 flex size-10 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary"><Plus className="size-5" /></div>
            <CardTitle className="text-base">Add a credential</CardTitle>
            <CardDescription>Attach an encrypted credential to one registered agent.</CardDescription>
          </CardHeader>
          <CardContent>
            {agents.length === 0 && !loading ? (
              <div className="rounded-xl border border-dashed border-border bg-secondary/20 p-5 text-center">
                <KeyRound className="mx-auto size-5 text-muted-foreground" />
                <p className="mt-3 text-sm font-medium">Register an agent first</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">Credentials are stored against an agent, so create one before adding an integration.</p>
                <Button asChild className="mt-4" size="sm"><Link href="/agents">Go to agents</Link></Button>
              </div>
            ) : (
              <form onSubmit={createCredential} className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="credential-agent">Agent</label>
                  <select id="credential-agent" value={agentId} onChange={(event) => setAgentId(event.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring" required disabled={loading || agents.length === 0}>
                    {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="credential-provider">Provider identifier</label>
                  <input id="credential-provider" value={provider} onChange={(event) => setProvider(event.target.value)} placeholder="mock_crm" maxLength={100} required className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring" />
                  <p className="text-xs text-muted-foreground">Use the provider identifier expected by the registered operation.</p>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="credential-secret">Credential secret (JSON)</label>
                  <textarea id="credential-secret" value={secret} onChange={(event) => setSecret(event.target.value)} placeholder={'{"username":"...","password":"..."}'} rows={4} maxLength={16384} required autoComplete="off" spellCheck={false} className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs leading-5 outline-none transition placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring" />
                  <p className="text-xs text-muted-foreground">The secret is write-only. Copy it from your source before saving; Warden will not display it again.</p>
                </div>
                <Button type="submit" className="w-full gap-2" disabled={saving || loading || !agentId || !provider.trim() || !secret.trim()}>
                  {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
                  {saving ? "Saving securely..." : "Save credential"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div><CardTitle className="text-base">Stored credentials</CardTitle><CardDescription className="mt-1">Secrets are never included in this list or returned by the API.</CardDescription></div>
            <Button variant="outline" size="icon" aria-label="Refresh credentials" onClick={() => { setLoading(true); void load(); }} disabled={loading}><RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /></Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">{Array.from({ length: 3 }, (_, index) => <div key={index} className="flex items-center gap-3 rounded-xl border border-border p-4"><div className="size-9 animate-pulse rounded-lg bg-muted" /><div className="flex-1 space-y-2"><div className="h-3 w-28 animate-pulse rounded bg-muted" /><div className="h-3 w-40 animate-pulse rounded bg-muted" /></div></div>)}</div>
            ) : credentials.length === 0 ? (
              <div className="flex flex-col items-center rounded-xl border border-dashed border-border bg-secondary/15 px-5 py-10 text-center">
                <div className="flex size-11 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground"><KeyRound className="size-5" /></div>
                <p className="mt-3 text-sm font-medium">No credentials stored</p>
                <p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">Add a provider credential to let an agent authenticate with its connected application.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {credentials.map((credential) => {
                  const agent = agents.find((item) => item.id === credential.agent_id);
                  return (
                    <div key={credential.id} className="flex items-center gap-3 rounded-xl border border-border/80 p-4 transition-colors hover:border-primary/30">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"><KeyRound className="size-4" /></div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2"><p className="truncate text-sm font-medium">{credential.provider}</p><Badge variant="outline" className="gap-1 border-primary/25 text-[10px] text-primary"><ShieldCheck className="size-3" /> Encrypted</Badge></div>
                        <p className="mt-1 truncate text-xs text-muted-foreground">{agent?.name ?? "Unknown agent"} · Added {new Date(credential.created_at).toLocaleDateString()}</p>
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => void deleteCredential(credential.id)} disabled={deleting === credential.id} aria-label={`Delete ${credential.provider} credential`} className="shrink-0 text-muted-foreground hover:text-destructive">
                        {deleting === credential.id ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
