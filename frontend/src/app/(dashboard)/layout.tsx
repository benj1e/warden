import { UserButton } from "@clerk/nextjs";
import { AppSidebar } from "@/components/app-sidebar";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { TooltipProvider } from "@/components/ui/tooltip";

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
      <SidebarInset>
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-border px-5">
          <div className="flex items-center gap-3">
            <SidebarTrigger />
            <span className="text-sm font-medium">Workspace</span>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="outline" className="gap-2 border-border font-normal text-muted-foreground">
              <span className="size-1.5 rounded-full bg-primary" />
              {isClerkMode ? "Private beta" : "Development"}
            </Badge>
            {isClerkMode && <UserButton />}
          </div>
        </header>
        <main className="flex-1 p-6 md:p-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
    </TooltipProvider>
  );
}
