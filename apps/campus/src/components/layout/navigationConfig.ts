import {
  Buildings,
  Scales as Scale,
  BookmarkSimple,
  FolderOpen,
  House as Home,
  Info,
  Lifebuoy as LifeBuoy,
  ChatCircle as MessageSquare,
  Gear as Settings,
  Shield,
  User,
  Sphere,
  Plus,
  Link,
  Calendar,
  Lightning as Zap,
} from "@phosphor-icons/react";
import { SpheraIcon } from "@/components/ui/sphera-icon";
import { getAccessToken } from "@/services/api/client";
import {
  getAccountCapabilities,
  getProfilePath,
  type CapabilityUser,
} from "@/config/accountCapabilities";

export interface NavigationUser extends CapabilityUser {
  name?: string | null;
  avatar?: string | null;
  isVerified?: boolean;
}

export interface NavigationItem {
  title: string;
  url: string;
  icon: React.ComponentType<{ className?: string; weight?: "regular" | "bold" | "fill" | "duotone" | "light" | "thin" }>;
  external?: boolean;
  action?: "help";
}

export interface NavigationSections {
  navigationItems: NavigationItem[];
  quickActions: NavigationItem[];
  utilities: NavigationItem[];
  mobileItems: NavigationItem[];
}

function isAdminUser(user?: NavigationUser | null): boolean {
  return getAccountCapabilities(user).modules.admin;
}

export function getNavigationSections(
  user?: NavigationUser | null,
  t?: (key: string, options?: { defaultValue?: string }) => string,
): NavigationSections {
  const tr = (key: string, fallback: string) => (t ? t(key, { defaultValue: fallback }) : fallback);
  const isAuthenticated = Boolean(user?.username || user?.slug) || Boolean(getAccessToken());
  const capabilities = getAccountCapabilities(user, isAuthenticated);
  const { modules } = capabilities;
  const isPartner = capabilities.kind === "partner";
  const profileUrl = getProfilePath(user);
  const newPost = "#create-post";
  const adminEntry: NavigationItem[] = isAdminUser(user)
    ? [{ title: tr("admin", "Admin"), url: "/admin/dashboard", icon: Shield }]
    : [];

  const navigationItems: NavigationItem[] = [
    { title: tr("home", "Accueil"), url: "/", icon: Home },
  ];

  if (isAuthenticated) {
    navigationItems.push({
      title: isPartner ? tr("myPartnerPage", "Ma page") : tr("profile", "Profil"),
      url: profileUrl,
      icon: isPartner ? Buildings : User,
    });
  }

  if (modules.resources) {
    navigationItems.push({ title: tr("resources", "Ressources"), url: "/resources", icon: FolderOpen });
  }
  if (modules.events) {
    navigationItems.push({ title: tr("events", "Événements"), url: "/events", icon: Calendar });
  }
  if (isAuthenticated && modules.spheres) {
    navigationItems.push({ title: tr("spheres", "Sphères"), url: "/spheres", icon: Sphere });
  }

  const quickActions: NavigationItem[] = [];
  if (isAuthenticated) {
    if (modules.connections) {
      quickActions.push({ title: tr("connections", "Connexions"), url: "/connections", icon: Link });
    }
    if (modules.partnersDirectory) {
      quickActions.push({ title: tr("partners", "Impact Partners"), url: "/partners", icon: Buildings });
    }
    if (modules.messages) {
      quickActions.push({ title: tr("messages", "Messages"), url: "/messages", icon: MessageSquare });
    }
    if (modules.savedItems) {
      quickActions.push({ title: tr("saved", "Enregistrements"), url: "/saved", icon: BookmarkSimple });
    }
    quickActions.push({ title: tr("settings", "Paramètres"), url: "/settings", icon: Settings });
  } else if (modules.partnersDirectory) {
    quickActions.push({ title: tr("partners", "Impact Partners"), url: "/partners", icon: Buildings });
  }

  const utilities: NavigationItem[] = [
    ...(modules.spheraSso
      ? [{ title: tr("openSphera", "Ouvrir Sphera"), url: "/sphera/sso", icon: SpheraIcon, external: true }]
      : []),
    { title: tr("help", "Aide"), url: "#help", icon: LifeBuoy, action: "help" },
    ...adminEntry,
    ...(modules.impactScore
      ? [{ title: tr("impactScore", "Impact Score"), url: "/cs/impact-score", icon: Zap, external: true }]
      : []),
    { title: tr("about", "À propos"), url: "/cs/about", icon: Info, external: true },
    { title: tr("policies", "Politiques"), url: "/cs/policies", icon: Scale, external: true },
  ];

  const secondMobileItem: NavigationItem = modules.resources
    ? { title: tr("resources", "Ressources"), url: "/resources", icon: FolderOpen }
    : isAuthenticated
      ? {
          title: isPartner ? tr("myPartnerPage", "Ma page") : tr("profile", "Profil"),
          url: profileUrl,
          icon: isPartner ? Buildings : User,
        }
      : { title: tr("partners", "Impact Partners"), url: "/partners", icon: Buildings };

  const mobileItems: NavigationItem[] = [
    { title: tr("home", "Accueil"), url: "/", icon: Home },
    secondMobileItem,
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
