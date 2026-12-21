import { NavLink, useLocation } from "react-router-dom";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent,
  SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarFooter, SidebarRail, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowSquareOut as ExternalLink } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { getNavigationSections, type NavigationUser, type NavigationItem } from "./navigationConfig";
import { useUnreadCounts } from "@/hooks/useUnreadCounts";
import { SpheraIcon } from "@/components/ui/sphera-icon";
import { openHelpCenterModal } from "@/lib/events";

export function AppSidebar({ user: externalUser }: { user?: NavigationUser }) {
  const { t } = useTranslation('navigation');
  const { state } = useSidebar();
  const location = useLocation();
  const isCollapsed = state === "collapsed";
  const counts = useUnreadCounts();
  const { user: authUser } = useAuth();
  const user = externalUser || authUser || {};

  const { navigationItems, quickActions, utilities } = getNavigationSections(user, t);

  const isActive = (path: string) =>
    path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);

  const getBadge = (url: string): number | null => {
    if (url === "/notifications" && counts.notifications > 0) return counts.notifications;
    if (url === "/messages" && counts.messages > 0) return counts.messages;
    return null;
  };

  const renderItem = (item: NavigationItem) => {
    const badge = getBadge(item.url);
    const active = item.action ? false : isActive(item.url);
    const isSphera = item.url.includes("sphera");

    const innerContent = (
      <>
        {active && !isCollapsed && (
          <span className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-[3px] rounded-full bg-primary" />
        )}
        <div className="relative flex-shrink-0 flex items-center justify-center">
          {isSphera ? (
            <SpheraIcon size="md" />
          ) : (
            <item.icon className={["h-[18px] w-[18px]", active ? "text-foreground" : ""].join(" ")} />
          )}
          {badge !== null && isCollapsed && (
            <span className="absolute -top-1 -right-1 min-w-[14px] h-3.5 bg-destructive text-destructive-foreground text-[9px] font-bold rounded-full flex items-center justify-center px-0.5">
              {badge > 99 ? "99+" : badge}
            </span>
          )}
        </div>
        {!isCollapsed && (
          <span className="flex items-center justify-between flex-1 min-w-0">
            <span className="truncate">{item.title}</span>
            {item.external && (
              <ExternalLink className="h-3.5 w-3.5 text-muted-foreground/60 flex-shrink-0 ml-1 group-hover:text-foreground transition-colors" />
            )}
            {badge !== null && (
              <span className="ml-auto bg-destructive text-destructive-foreground text-[10px] font-bold rounded-full px-1.5 py-0.5 flex-shrink-0 min-w-[18px] text-center">
                {badge > 99 ? "99+" : badge}
              </span>
            )}
          </span>
        )}
      </>
    );

    return (
      <SidebarMenuItem key={item.title}>
        <SidebarMenuButton asChild>
          {item.action === "help" ? (
            <button
              type="button"
              onClick={() => openHelpCenterModal("help")}
              className="relative w-full flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2 text-sm transition-colors duration-150 text-muted-foreground font-medium hover:bg-accent hover:text-foreground group cursor-pointer text-left"
            >
              {innerContent}
            </button>
          ) : item.external ? (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="relative flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2 text-sm transition-colors duration-150 text-muted-foreground font-medium hover:bg-accent hover:text-foreground group cursor-pointer"
            >
              {innerContent}
            </a>
          ) : (
            <NavLink
              to={item.url}
              end
              className={[
                "relative flex items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2 text-sm transition-colors duration-150 group",
                active
                  ? "bg-accent text-foreground font-semibold"
                  : "text-muted-foreground font-medium hover:bg-accent hover:text-foreground",
              ].join(" ")}
            >
              {innerContent}
            </NavLink>
          )}
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarContent className="pt-[60px]">
        {navigationItems.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel className="sr-only">{t('navigation', { defaultValue: 'Navigation' })}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>{navigationItems.map(renderItem)}</SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {quickActions.length > 0 && (
          <SidebarGroup className="mt-4">
            <SidebarGroupLabel className="sr-only">{t('quickActions', { defaultValue: 'Actions' })}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>{quickActions.map(renderItem)}</SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {utilities.length > 0 && (
          <SidebarGroup className="mt-4">
            <SidebarGroupLabel className="sr-only">{t('utilities', { defaultValue: 'Utilitaires' })}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>{utilities.map(renderItem)}</SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="p-2 border-t border-sidebar-border/40">
        <div className={cn("flex items-center", isCollapsed ? "justify-center" : "justify-between px-2")}>
          {!isCollapsed && <span className="text-xs text-muted-foreground font-medium">{t('collapse', { defaultValue: 'Réduire' })}</span>}
          <SidebarTrigger className="text-muted-foreground hover:text-foreground hover:bg-accent transition-colors" />
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
