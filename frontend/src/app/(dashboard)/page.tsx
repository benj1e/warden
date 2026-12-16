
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

const stats = [
  {
    label: "Registered agents",
    value: "08",
    detail: "6 currently active",
    icon: Bot,
  },
  {
    label: "Stored credentials",
    value: "12",
    detail: "Encrypted at rest",
    icon: KeyRound,
  },
  {
    label: "Active permissions",
    value: "24",
    detail: "Across all agents",
    icon: ShieldCheck,
  },
  {
    label: "Requests today",
    value: "146",
    detail: "12 denied",
    icon: Activity,
  },
];

const activity = [
  {
    agent: "CRM Assistant",
    action: "customer:read",
    resource: "CRM",
    result: "Allowed",
    time: "12:42:08",
  },
  {
    agent: "Research Agent",
    action: "customer:delete",
    resource: "CRM",
    result: "Denied",
    time: "12:39:51",
  },
  {
    agent: "CRM Assistant",
    action: "contact:update",
    resource: "CRM",
    result: "Allowed",
    time: "12:35:22",
  },
  {
    agent: "Reporting Agent",
    action: "report:export",
    resource: "Analytics",
    result: "Allowed",
    time: "12:31:04",
  },
];

export default function OverviewPage() {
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

        <Button className="w-fit gap-2">
          Register agent
          <ArrowUpRight className="size-4" />
        </Button>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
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
                  key={`${item.agent}-${item.action}-${item.time}`}
                  className={`flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between ${
                    index !== activity.length - 1
                      ? "border-b border-border"
                      : ""
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="rounded-md bg-secondary p-2">
                      {item.result === "Allowed" ? (
                        <ShieldCheck className="size-4 text-primary" />
                      ) : (
                        <ShieldX className="size-4 text-destructive" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-medium">
                        {item.agent}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {item.resource} / {item.action}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pl-11 sm:pl-0">
                    <Badge
                      variant="outline"
                      className={
                        item.result === "Allowed"
                          ? "border-primary/30 text-primary"
                          : "border-destructive/30 text-destructive"
                      }
                    >
                      {item.result}
                    </Badge>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {item.time}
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
                    Audit integration pending
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-muted-foreground">
                Pending
              </Badge>
            </div>

            <div className="rounded-lg border border-border bg-secondary/50 p-3">
              <p className="text-xs leading-relaxed text-muted-foreground">
                This dashboard currently displays demonstration data.
                Security indicators describe implemented prototype
                capabilities, not a production security assessment.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
