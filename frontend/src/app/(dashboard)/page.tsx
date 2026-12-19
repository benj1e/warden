"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowUpRight, Bot, KeyRound, ShieldCheck, ShieldX } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Stats = {
  agents: { total: number; active: number };
  credentials: number;
  active_capabilities: number;
  permissions: number;
  executions_24h: { total: number; succeeded: number; denied: number; blocked: number };
};

type ActivityItem = {
  execution_id: string;
  agent_id: string | null;
  agent_name: string | null;
  operation: string | null;
  resource: string | null;
  action: string | null;
  outcome: string;
  reason: string | null;
  source: string | null;
  created_at: string;
};

export default function OverviewPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [nextStats, nextActivity] = await Promise.all([
          apiRequest<Stats>("/stats"),
          apiRequest<ActivityItem[]>("/activity?limit=8"),
        ]);
        if (!cancelled) {
          setStats(nextStats);
          setActivity(nextActivity);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Unable to load workspace overview");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  const statCards = stats ? [
    { label: "Registered agents", value: stats.agents.total, detail: `${stats.agents.active} currently active`, icon: Bot },
    { label: "Stored credentials", value: stats.credentials, detail: "Encrypted at rest", icon: KeyRound },
    { label: "Active capabilities", value: stats.active_capabilities, detail: `${stats.permissions} permissions granted`, icon: ShieldCheck },
    { label: "Executions · 24 hours", value: stats.executions_24h.total, detail: `${stats.executions_24h.denied} denied · ${stats.executions_24h.blocked} blocked`, icon: Activity },
  ] : [];

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Workspace / Overview</p>
          <h1 className="text-3xl font-semibold tracking-tight">Access, under control.</h1>
          <p className="max-w-xl text-sm text-muted-foreground">Visibility into every agent. Control over every operation.</p>
        </div>
        <Button asChild className="w-fit gap-2"><Link href="/agents">Register agent<ArrowUpRight className="size-4" /></Link></Button>
      </section>

      {error && <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? Array.from({ length: 4 }, (_, i) => <Card key={i}><CardContent className="p-5"><div className="h-20 animate-pulse rounded bg-muted" /></CardContent></Card>) : statCards.map((stat) => (
          <Card key={stat.label} className="border-border bg-card">
            <CardContent className="flex items-start justify-between p-5">
              <div className="space-y-3"><p className="text-sm text-muted-foreground">{stat.label}</p><p className="font-mono text-3xl font-medium tracking-tight">{stat.value}</p><p className="text-xs text-muted-foreground">{stat.detail}</p></div>
              <div className="rounded-lg border border-border bg-secondary p-2.5"><stat.icon className="size-4 text-primary" /></div>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="space-y-1"><CardTitle className="text-base">Recent activity</CardTitle><CardDescription>Latest agent operations across your workspace.</CardDescription></div>
            <Button asChild variant="ghost" size="sm" className="text-muted-foreground"><Link href="/audit-logs">View logs<ArrowUpRight className="ml-1 size-3.5" /></Link></Button>
          </CardHeader>
          <CardContent>
            {loading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading activity...</p> : activity.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No agent activity yet.</p> : <div className="space-y-0">
              {activity.map((item, index) => {
                const isProblem = ["denied", "blocked", "failed", "rejected"].includes(item.outcome);
                return <div key={item.execution_id} className={`flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between ${index !== activity.length - 1 ? "border-b border-border" : ""}`}>
                  <div className="flex min-w-0 items-center gap-3"><div className="rounded-md bg-secondary p-2">{isProblem ? <ShieldX className="size-4 text-destructive" /> : <ShieldCheck className="size-4 text-primary" />}</div>
                    <div className="min-w-0 space-y-1"><p className="truncate text-sm font-medium">{item.operation ?? item.resource ?? "Agent execution"}</p><p className="truncate text-xs text-muted-foreground">{item.agent_name ?? "Unknown agent"} · {item.resource ?? "—"} / {item.action ?? "—"} · {item.source ?? "agent"}</p></div>
                  </div>
                  <div className="flex items-center gap-3 pl-11 sm:pl-0"><Badge variant="outline" className={isProblem ? "border-destructive/30 text-destructive" : "border-primary/30 text-primary"}>{item.outcome}</Badge><span className="font-mono text-[11px] text-muted-foreground">{new Date(item.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></div>
                </div>;
              })}
            </div>}
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader><CardTitle className="text-base">Security controls</CardTitle><CardDescription>What the current prototype enforces.</CardDescription></CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center justify-between"><div className="flex items-center gap-3"><div className="rounded-lg bg-secondary p-2"><ShieldCheck className="size-4 text-primary" /></div><div><p className="text-sm font-medium">Credential encryption</p><p className="text-xs text-muted-foreground">AES-256-GCM</p></div></div><Badge variant="outline" className="text-primary">Enabled</Badge></div>
            <div className="flex items-center justify-between"><div className="flex items-center gap-3"><div className="rounded-lg bg-secondary p-2"><KeyRound className="size-4 text-primary" /></div><div><p className="text-sm font-medium">Capability authentication</p><p className="text-xs text-muted-foreground">Opaque bearer tokens</p></div></div><Badge variant="outline" className="text-primary">Enabled</Badge></div>
            <div className="flex items-center justify-between"><div className="flex items-center gap-3"><div className="rounded-lg bg-secondary p-2"><Activity className="size-4 text-primary" /></div><div><p className="text-sm font-medium">Operation audit</p><p className="text-xs text-muted-foreground">Authorization and execution outcomes</p></div></div><Badge variant="outline" className="text-primary">Active</Badge></div>
            <div className="rounded-lg border border-border bg-secondary/50 p-3"><p className="text-xs leading-relaxed text-muted-foreground">Prototype security controls are not a production security certification. Review the threat model before exposing this service publicly.</p></div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
