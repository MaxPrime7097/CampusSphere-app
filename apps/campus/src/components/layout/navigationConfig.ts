import type { Icon as LucideIcon } from "@phosphor-icons/react";
import { Buildings, Scales as Scale, BookmarkSimple, FolderOpen, House as Home, Info, Lifebuoy as LifeBuoy, ChatCircle as MessageSquare, Scroll as ScrollText, Gear as Settings, Shield, User, Sphere, Bell, Plus, Link, Calendar, MagnifyingGlass as Search, Lightning as Zap } from "@phosphor-icons/react";
import { SpheraIcon } from "@/components/ui/sphera-icon";
import { getAccessToken } from "@/services/api/client";

export interface NavigationUser {
  username?: string | null;
  slug?: string | null;
  name?: string | null;
  avatar?: string | null;
  isVerified?: boolean;
  isPartner?: boolean;
  is_partner?: boolean;
  role?: string | null;
  user_type?: string | null;
  is_staff?: boolean;
  is_superuser?: boolean;
}

export interface NavigationItem {
  title: string;
  url: string;
  icon: any; // Using any to support both LucideIcon and custom SVG/React components like SpheraIcon
  external?: boolean;
}

export interface NavigationSections {
  navigationItems: NavigationItem[];
  quickActions: NavigationItem[];
  utilities: NavigationItem[];
  mobileItems: NavigationItem[];
}

function isAdminUser(user?: NavigationUser | null) {
  if (!user) return false;

  const role = `${user.role ?? ""}`.toLowerCase();
  const userType = `${user.user_type ?? ""}`.toLowerCase();

  return Boolean(user.is_staff || user.is_superuser || role === "admin" || userType === "admin");
}

export function getNavigationSections(
  user?: NavigationUser | null,
  t?: (key: string, options?: { defaultValue?: string }) => string
): NavigationSections {
  const tr = (key: string, fallback: string) => (t ? t(key, { defaultValue: fallback }) : fallback);
  const isAuthenticated = Boolean(user?.username || user?.slug) || Boolean(getAccessToken());
  const isPartner = Boolean(
    user?.isPartner ||
      user?.is_partner ||
      `${user?.role ?? ""}`.toLowerCase() === "impact_partner"
  );
  const profileUrl = isPartner
    ? `/partners/${user?.slug || user?.username || ""}`
    : `/profile/${user?.username || "current"}`;
  const newPost = "#create-post";
  const adminEntry = isAdminUser(user) ? [{ title: tr("admin", "Admin"), url: "/admin/dashboard", icon: Shield }] : [];

  // Define basic navigation items
  const navigationItems: NavigationItem[] = [
    { title: tr("home", "Accueil"), url: "/", icon: Home },
  ];

  // Add protected items only if authenticated
  if (isAuthenticated) {
    navigationItems.push({
      title: isPartner ? tr("myPartnerPage", "Ma page") : tr("profile", "Profil"),
      url: profileUrl,
      icon: isPartner ? Buildings : User,
    });
  }
  
  // Resources is now public-read
  navigationItems.push({ title: tr("resources", "Ressources"), url: "/resources", icon: FolderOpen });
  navigationItems.push({ title: tr("events", "Événements"), url: "/events", icon: Calendar });
  
  if (isAuthenticated) {
    navigationItems.push({ title: tr("spheres", "Sphères"), url: "/spheres", icon: Sphere });
  }

  const quickActions: NavigationItem[] = [];
  if (isAuthenticated) {
    if (!isPartner) {
      quickActions.push({ title: tr("connections", "Connexions"), url: "/connections", icon: Link });
    }
    quickActions.push(
      { title: tr("partners", "Impact Partners"), url: "/partners", icon: Buildings },
      { title: tr("messages", "Messages"), url: "/messages", icon: MessageSquare },
      { title: tr("saved", "Enregistrements"), url: "/saved", icon: BookmarkSimple },
      { title: tr("settings", "Paramètres"), url: "/settings", icon: Settings }
    );
  } else {
    quickActions.push({ title: tr("partners", "Impact Partners"), url: "/partners", icon: Buildings });
  }

  const utilities: NavigationItem[] = [
    ...(!isPartner
      ? [{ title: tr("openSphera", "Ouvrir Sphera"), url: "/sphera/sso", icon: SpheraIcon, external: true }]
      : []),
    ...adminEntry,
    ...(!isPartner ? [{ title: tr("impactScore", "Impact Score"), url: "/cs/impact-score", icon: Zap }] : []),
    { title: tr("about", "À propos"), url: "/cs/about", icon: Info },
    { title: tr("policies", "Politiques"), url: "/cs/policies", icon: Scale },
    { title: tr("help", "Aide"), url: "/cs/contact", icon: LifeBuoy },
  ];

  const mobileItems: NavigationItem[] = [
    { title: tr("home", "Accueil"), url: "/", icon: Home },
    { title: tr("resources", "Ressources"), url: "/resources", icon: FolderOpen },
    { title: tr("publish", "Publier"), url: newPost, icon: Plus },
    { title: tr("events", "Événements"), url: "/events", icon: Calendar },
    { title: tr("spheres", "Sphères"), url: "/spheres", icon: Sphere },
  ];

  return {
    navigationItems,
    quickActions,
    utilities,
    mobileItems,
  };
}
