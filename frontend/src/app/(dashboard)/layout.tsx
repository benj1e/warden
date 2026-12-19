import { UserButton } from "@clerk/nextjs";
import { AppSidebar } from "@/components/app-sidebar";
import { CurrentUserSummary } from "@/components/current-user-summary";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ShieldCheck } from "lucide-react";

const isClerkMode = process.env.WARDEN_AUTH_PROVIDER === "clerk";

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="min-w-0 bg-background">
          <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b border-border/80 bg-background/85 px-4 backdrop-blur-xl sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">Workspace</p>
                <p className="hidden text-[11px] text-muted-foreground sm:block">Agent security control plane</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="gap-2 border-border bg-card/70 px-2.5 py-1 font-normal text-muted-foreground">
                <span className="size-1.5 rounded-full bg-primary" />
                {isClerkMode ? "Private beta" : "Development"}
              </Badge>
              {isClerkMode ? (
                <>
                  <CurrentUserSummary />
                  <UserButton
                  appearance={{
                    elements: {
                      avatarBox: "size-8 ring-1 ring-border",
                    },
                  }}
                  />
                </>
              ) : (
                <div className="flex size-8 items-center justify-center rounded-full border border-border bg-card text-muted-foreground" title="Local development">
                  <ShieldCheck className="size-4" />
                </div>
              )}
            </div>
          </header>
          <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
