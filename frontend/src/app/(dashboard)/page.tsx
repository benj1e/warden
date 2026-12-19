"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bot,
  KeyRound,
  Plus,
  ShieldCheck,
  ShieldX,
  ScrollText,
} from "lucide-react";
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

const shortcuts = [
  { title: "Register an agent", description: "Connect an AI agent to Warden.", href: "/agents", icon: Bot },
  { title: "Add credentials", description: "Store an encrypted integration secret.", href: "/credentials", icon: KeyRound },
  { title: "Review audit logs", description: "Inspect decisions and execution history.", href: "/audit-logs", icon: ScrollText },
];

export default function OverviewPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadOverview() {
    try {
      setError("");
      const [nextStats, nextActivity] = await Promise.all([
        apiRequest<Stats>("/stats"),
        apiRequest<ActivityItem[]>("/activity?limit=8"),
      ]);
      setStats(nextStats);
      setActivity(nextActivity);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load workspace overview");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, []);

  const statCards = stats ? [
    { label: "Registered agents", value: stats.agents.total, detail: `${stats.agents.active} active`, icon: Bot, href: "/agents" },
    { label: "Stored credentials", value: stats.credentials, detail: "Encrypted at rest", icon: KeyRound, href: "/credentials" },
    { label: "Active capabilities", value: stats.active_capabilities, detail: `${stats.permissions} permissions granted`, icon: ShieldCheck, href: "/agents" },
    { label: "Executions · 24h", value: stats.executions_24h.total, detail: `${stats.executions_24h.denied} denied · ${stats.executions_24h.blocked} blocked`, icon: Activity, href: "/audit-logs" },
  ] : [];

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section className="relative overflow-hidden rounded-2xl border border-border bg-card px-6 py-7 shadow-sm sm:px-8 sm:py-9">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(183,217,176,0.12),transparent_45%)]" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-3">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">Control plane</span>
              <span className="h-px w-8 bg-border" />
              <span className="text-[11px] text-muted-foreground">Workspace overview</span>
            </div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Access, under control.</h1>
            <p className="max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
              See what your agents can access, manage the credentials they use, and follow every operation from one place.
            </p>
          </div>
          <Button asChild className="w-fit gap-2 shadow-sm">
            <Link href="/agents"><Plus className="size-4" /> Register agent</Link>
          </Button>
        </div>
      </section>

      {error && (
        <div className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between">
          <p>{error}</p>
          <Button variant="outline" size="sm" onClick={() => { setLoading(true); void loadOverview(); }}>Try again</Button>
        </div>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div><h2 className="text-sm font-semibold">Workspace activity</h2><p className="mt-1 text-xs text-muted-foreground">A live snapshot of your registered resources.</p></div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Last 24 hours</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {loading ? Array.from({ length: 4 }, (_, i) => (
            <Card key={i} className="border-border bg-card"><CardContent className="space-y-3 p-5"><div className="h-3 w-28 animate-pulse rounded bg-muted" /><div className="h-8 w-16 animate-pulse rounded bg-muted" /><div className="h-3 w-24 animate-pulse rounded bg-muted" /></CardContent></Card>
          )) : statCards.map((stat) => (
            <Link href={stat.href} key={stat.label} className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card className="h-full border-border bg-card transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-primary/40 group-hover:shadow-md">
                <CardContent className="flex items-start justify-between gap-3 p-5">
                  <div className="min-w-0 space-y-3">
                    <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
                    <p className="font-mono text-3xl font-medium tracking-tight tabular-nums">{stat.value}</p>
                    <p className="text-xs text-muted-foreground">{stat.detail}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/70 p-2.5 text-primary transition-colors group-hover:border-primary/20 group-hover:bg-primary/10">
                    <stat.icon className="size-4" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div className="space-y-1"><CardTitle className="text-base">Recent activity</CardTitle><CardDescription>Latest agent operations across your workspace.</CardDescription></div>
            <Button asChild variant="ghost" size="sm" className="shrink-0 text-muted-foreground"><Link href="/audit-logs">View logs<ArrowUpRight className="ml-1 size-3.5" /></Link></Button>
          </CardHeader>
          <CardContent>
            {loading ? <div className="space-y-4 py-3">{Array.from({ length: 4 }, (_, i) => <div key={i} className="flex gap-3"><div className="size-9 animate-pulse rounded-lg bg-muted" /><div className="flex-1 space-y-2 py-1"><div className="h-3 w-2/5 animate-pulse rounded bg-muted" /><div className="h-3 w-3/5 animate-pulse rounded bg-muted" /></div></div>)}</div> : activity.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-10 text-center">
                <div className="mb-3 flex size-11 items-center justify-center rounded-xl border border-border bg-secondary/60 text-muted-foreground"><Activity className="size-5" /></div>
                <p className="text-sm font-medium">No activity yet</p>
                <p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">Once an agent starts making requests, its authorization decisions and execution results will appear here.</p>
                <Button asChild variant="outline" size="sm" className="mt-4"><Link href="/agents">Register your first agent<ArrowRight className="ml-2 size-3.5" /></Link></Button>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {activity.map((item) => {
                  const isProblem = ["denied", "blocked", "failed", "rejected"].includes(item.outcome);
                  return (
                    <div key={item.execution_id} className="flex flex-col gap-3 py-4 first:pt-1 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="rounded-lg border border-border bg-secondary/60 p-2">{isProblem ? <ShieldX className="size-4 text-destructive" /> : <ShieldCheck className="size-4 text-primary" />}</div>
                        <div className="min-w-0 space-y-1"><p className="truncate text-sm font-medium">{item.operation ?? item.resource ?? "Agent execution"}</p><p className="truncate text-xs text-muted-foreground">{item.agent_name ?? "Unknown agent"} · {item.resource ?? "—"} / {item.action ?? "—"} · {item.source ?? "agent"}</p></div>
                      </div>
                      <div className="flex items-center gap-3 pl-11 sm:pl-0"><Badge variant="outline" className={isProblem ? "border-destructive/30 text-destructive" : "border-primary/30 text-primary"}>{item.outcome}</Badge><span className="whitespace-nowrap font-mono text-[10px] text-muted-foreground">{new Date(item.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card className="border-border bg-card">
            <CardHeader><CardTitle className="text-base">Get started</CardTitle><CardDescription>Set up your first protected workflow.</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              {shortcuts.map((item) => (
                <Link key={item.href} href={item.href} className="group flex items-center gap-3 rounded-xl border border-border/70 p-3 transition-colors hover:border-primary/30 hover:bg-secondary/40">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"><item.icon className="size-4" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{item.title}</span><span className="mt-0.5 block text-xs text-muted-foreground">{item.description}</span></span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link>
              ))}
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardHeader><CardTitle className="text-base">Security controls</CardTitle><CardDescription>Controls currently represented in this build.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              {[
                ["Credential encryption", "AES-256-GCM", "Enabled"],
                ["Capability authentication", "Scoped bearer tokens", "Enabled"],
                ["Operation audit", "Authorization and execution outcomes", "Active"],
              ].map(([title, description, status]) => (
                <div key={title} className="flex items-center justify-between gap-3">
                  <div className="min-w-0"><p className="text-sm font-medium">{title}</p><p className="mt-0.5 text-xs text-muted-foreground">{description}</p></div>
                  <Badge variant="outline" className="shrink-0 border-primary/30 text-primary">{status}</Badge>
                </div>
              ))}
              <div className="rounded-lg border border-border bg-secondary/30 p-3"><p className="text-[11px] leading-5 text-muted-foreground">These controls are part of a private beta and are not a production security certification. Complete the release-readiness review before inviting external users.</p></div>
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
