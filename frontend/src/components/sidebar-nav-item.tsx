"use client"

import { Suspense } from "react"
import {
  Bot,
  LayoutDashboard,
  KeyRound,
  ScrollText,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

type SidebarNavItemProps = {
  title: string
  url: string
  icon: "overview" | "agents" | "credentials" | "permissions" | "audit"
}

const icons: Record<SidebarNavItemProps["icon"], LucideIcon> = {
  overview: LayoutDashboard,
  agents: Bot,
  credentials: KeyRound,
  permissions: ShieldCheck,
  audit: ScrollText,
}

function SidebarNavLink({ title, url, icon, active }: SidebarNavItemProps & { active: boolean }) {
  const Icon = icons[icon]
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={active}
        tooltip={title}
        className="h-10 px-3"
      >
        <Link href={url}>
          <Icon className="size-[18px]" />
          <span>{title}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

function ActiveSidebarNavItem(props: SidebarNavItemProps) {
  const pathname = usePathname()
  const active =
    props.url === "/"
      ? pathname === "/"
      : pathname.startsWith(props.url)

  return <SidebarNavLink {...props} active={active} />
}

export function SidebarNavItem(props: SidebarNavItemProps) {
  return (
    <Suspense fallback={<SidebarNavLink {...props} active={false} />}>
      <ActiveSidebarNavItem {...props} />
    </Suspense>
  )
}
