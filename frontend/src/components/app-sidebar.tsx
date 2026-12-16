import Link from "next/link";
import {
  Activity,
  ShieldCheck,
} from "lucide-react";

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
  { title: "Permissions", url: "/permissions", icon: "permissions" },
  { title: "Audit logs", url: "/audit-logs", icon: "audit" },
] as const;

export function AppSidebar() {
  return (
    <Sidebar>
      <SidebarHeader className="border-b border-sidebar-border px-5 py-5">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <ShieldCheck className="size-5" />
          </div>

          <div className="flex flex-col">
            <span className="text-sm font-semibold tracking-[0.16em]">
              WARDEN
            </span>
            <span className="text-xs text-muted-foreground">
              Agent security gateway
            </span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent className="px-2 py-4">
        <SidebarGroup>
          <SidebarGroupLabel className="px-3 text-[10px] font-semibold tracking-[0.16em] text-muted-foreground">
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
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-4">
        <div className="flex items-center gap-3">
          <div className="flex size-8 items-center justify-center rounded-full bg-sidebar-accent text-sidebar-foreground">
            <Activity className="size-4" />
          </div>

          <div className="flex flex-col">
            <span className="text-xs font-medium">Local environment</span>
            <span className="text-[11px] text-muted-foreground">
              Development workspace
            </span>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
