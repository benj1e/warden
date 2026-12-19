
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiRequest } from "@/lib/api";

import {
  Activity,
  ArrowUpRight,
  Bot,
  KeyRound,
  ShieldCheck,
  ShieldX,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Stats = {
  agents_total: number;
  agents_active: number;
  credentials_total: number;
  capabilities_active: number;
  permissions_total: number;
  audit_events_today: number;
  audit_events_denied_today: number;
};

type AuditEvent = {
  id: string;
  agent_id: string | null;
  event_type: string;
  resource: string | null;
  action: string | null;
  outcome: string;
  reason: string | null;
  created_at: string;
};

export default function OverviewPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [activity, setActivity] = useState<AuditEvent[]>([]);

  useEffect(() => {
    void Promise.all([
      apiRequest<Stats>("/stats"),
      apiRequest<AuditEvent[]>("/audit-events?limit=5&offset=0"),
    ]).then(([nextStats, events]) => {
      setStats(nextStats);
      setActivity(events);
    });
  }, []);

  const statCards = stats ? [
    { label: "Registered agents", value: stats.agents_total, detail: `${stats.agents_active} currently active`, icon: Bot },
    { label: "Stored credentials", value: stats.credentials_total, detail: "Encrypted at rest", icon: KeyRound },
    { label: "Active permissions", value: stats.permissions_total, detail: `${stats.capabilities_active} active capabilities`, icon: ShieldCheck },
    { label: "Audit events today", value: stats.audit_events_today, detail: `${stats.audit_events_denied_today} denied`, icon: Activity },
  ] : [];

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
            Workspace / Overview
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Access, under control.
          </h1>
          <p className="max-w-xl text-sm text-muted-foreground">
            Visibility into every agent. Control over every operation.
          </p>
        </div>

        <Button asChild className="w-fit gap-2">
          <Link href="/agents">
            Register agent
            <ArrowUpRight className="size-4" />
          </Link>
        </Button>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => (
          <Card key={stat.label} className="border-border bg-card">
            <CardContent className="flex items-start justify-between p-5">
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  {stat.label}
                </p>
                <p className="font-mono text-3xl font-medium tracking-tight">
                  {stat.value}
                </p>
                <p className="text-xs text-muted-foreground">
                  {stat.detail}
                </p>
              </div>

              <div className="rounded-lg border border-border bg-secondary p-2.5">
                <stat.icon className="size-4 text-primary" />
              </div>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="space-y-1">
              <CardTitle className="text-base">Recent activity</CardTitle>
              <CardDescription>
                Latest agent operations across your workspace.
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" className="text-muted-foreground">
              View logs
              <ArrowUpRight className="ml-1 size-3.5" />
            </Button>
          </CardHeader>

          <CardContent>
            <div className="space-y-0">
              {activity.map((item, index) => (
                <div
                  key={item.id}
                  className={`flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between ${
                    index !== activity.length - 1
                      ? "border-b border-border"
                      : ""
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="rounded-md bg-secondary p-2">
                      {item.outcome !== "denied" ? (
                        <ShieldCheck className="size-4 text-primary" />
                      ) : (
                        <ShieldX className="size-4 text-destructive" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-medium">
                        {item.resource ?? item.event_type}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {item.resource ?? "—"} / {item.action ?? item.event_type}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pl-11 sm:pl-0">
                    <Badge
                      variant="outline"
                      className={
                        item.outcome !== "denied"
                          ? "border-primary/30 text-primary"
                          : "border-destructive/30 text-destructive"
                      }
                    >
                      {item.outcome}
                    </Badge>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {new Date(item.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-base">Security posture</CardTitle>
            <CardDescription>
              Workspace security at a glance.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-secondary p-2">
                  <ShieldCheck className="size-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium">Credential encryption</p>
                  <p className="text-xs text-muted-foreground">
                    AES-256-GCM
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-primary">
                Enabled
              </Badge>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-secondary p-2">
                  <KeyRound className="size-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium">Capability authentication</p>
                  <p className="text-xs text-muted-foreground">
                    Opaque bearer tokens
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-primary">
                Enabled
              </Badge>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-secondary p-2">
                  <Activity className="size-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium">Activity monitoring</p>
                  <p className="text-xs text-muted-foreground">
                    Audit events are recorded
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-primary">
                Active
              </Badge>
            </div>

            <div className="rounded-lg border border-border bg-secondary/50 p-3">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Counts and recent activity are loaded from your Warden workspace.
                Security indicators describe configured prototype capabilities.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
