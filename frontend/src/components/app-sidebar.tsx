import Link from "next/link";
import { Activity, ShieldCheck, Sparkles } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
} from "@/components/ui/sidebar";
import { SidebarNavItem } from "@/components/sidebar-nav-item";

const navigation = [
  { title: "Overview", url: "/", icon: "overview" },
  { title: "Agents", url: "/agents", icon: "agents" },
  { title: "Credentials", url: "/credentials", icon: "credentials" },
  { title: "Audit logs", url: "/audit-logs", icon: "audit" },
] as const;

const isClerkMode = process.env.WARDEN_AUTH_PROVIDER === "clerk";

export function AppSidebar() {
  return (
    <Sidebar className="border-sidebar-border">
      <SidebarHeader className="border-b border-sidebar-border px-5 py-5">
        <Link href="/" className="group flex items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <div className="flex size-10 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary shadow-sm transition-transform group-hover:scale-105">
            <ShieldCheck className="size-5" strokeWidth={1.8} />
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="text-sm font-semibold tracking-[0.2em]">WARDEN</span>
            <span className="mt-0.5 text-[11px] text-muted-foreground">Agent security gateway</span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-3 py-5">
        <SidebarGroup>
          <SidebarGroupLabel className="px-3 pb-2 text-[10px] font-semibold tracking-[0.18em] text-muted-foreground">
            WORKSPACE
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navigation.map((item) => (
                <SidebarNavItem
                  key={item.url}
                  title={item.title}
                  url={item.url}
                  icon={item.icon}
                />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <div className="mx-3 mt-6 rounded-xl border border-sidebar-border bg-sidebar-accent/40 p-3">
          <div className="mb-2 flex items-center gap-2 text-sidebar-foreground">
            <Sparkles className="size-3.5 text-primary" />
            <span className="text-xs font-medium">A safer agent stack</span>
          </div>
          <p className="text-[11px] leading-5 text-muted-foreground">
            Scope access, protect credentials, and inspect every operation.
          </p>
        </div>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-4">
        <div className="flex items-center gap-3 rounded-xl bg-sidebar-accent/40 p-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-sidebar-border bg-sidebar text-sidebar-foreground">
            <Activity className="size-4 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium">{isClerkMode ? "Private beta" : "Local environment"}</p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {isClerkMode ? "Authenticated workspace" : "Development workspace"}
            </p>
          </div>
          <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-label="Environment indicator" />
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
