import { getAccessToken, getAccountType } from "@/services/api/client";

export type AccountKind = "guest" | "student" | "partner" | "admin";

export type VerificationPolicy = "student_card" | "partner_review" | "none";

export type CreatableType = "post" | "resource" | "sphere" | "event" | "message";

export type SettingsProfile = "student" | "partner";

export type PostVisibilityOption = "public" | "university" | "private";

export interface CapabilityUser {
  id?: string | number | null;
  username?: string | null;
  slug?: string | null;
  role?: string | null;
  user_type?: string | null;
  isPartner?: boolean | null;
  is_partner?: boolean | null;
  is_staff?: boolean | null;
  is_superuser?: boolean | null;
  isStaff?: boolean | null;
  isSuperuser?: boolean | null;
}

export interface AccountCapabilities {
  kind: AccountKind;
  isAuthenticated: boolean;
  verificationPolicy: VerificationPolicy;
  settingsProfile: SettingsProfile;
  modules: {
    resources: boolean;
    connections: boolean;
    savedItems: boolean;
    notifications: boolean;
    spheraSso: boolean;
    impactScore: boolean;
    events: boolean;
    spheres: boolean;
    messages: boolean;
    partnersDirectory: boolean;
    profileEdit: boolean;
    admin: boolean;
  };
  creatableTypes: readonly CreatableType[];
  feed: {
    showResources: boolean;
    showFriendSuggestions: boolean;
    showWelcomeTeam: boolean;
    showVerificationBanner: boolean;
    showCertificationModal: boolean;
  };
  interactions: {
    canRateImpact: boolean;
    canComment: boolean;
    canShare: boolean;
    canSavePosts: boolean;
    canReportPosts: boolean;
    canLikePosts: boolean;
    canAttendEvents: boolean;
    canJoinSpheres: boolean;
    canLikeComments: boolean;
    canFollowPartners: boolean;
    canConnectUsers: boolean;
  };
  postVisibilities: readonly PostVisibilityOption[];
  spheres: {
    defaultTab: "discover" | "mine";
    canBrowsePublic: boolean;
  };
}

const PARTNER_CAPABILITIES: AccountCapabilities = {
  kind: "partner",
  isAuthenticated: true,
  verificationPolicy: "partner_review",
  settingsProfile: "partner",
  modules: {
    resources: false,
    connections: false,
    savedItems: false,
    notifications: false,
    spheraSso: false,
    impactScore: false,
    events: true,
    spheres: true,
    messages: true,
    partnersDirectory: true,
    profileEdit: false,
    admin: false,
  },
  creatableTypes: ["post", "event", "sphere", "message"],
  feed: {
    showResources: false,
    showFriendSuggestions: false,
    showWelcomeTeam: false,
    showVerificationBanner: false,
    showCertificationModal: false,
  },
  interactions: {
    canRateImpact: true,
    canComment: true,
    canShare: true,
    canSavePosts: false,
    canReportPosts: false,
    canLikePosts: false,
    canAttendEvents: false,
    canJoinSpheres: false,
    canLikeComments: false,
    canFollowPartners: false,
    canConnectUsers: false,
  },
  postVisibilities: ["public"],
  spheres: {
    defaultTab: "mine",
    canBrowsePublic: true,
  },
};

function buildStudentCapabilities(isAdmin: boolean): AccountCapabilities {
  return {
    kind: isAdmin ? "admin" : "student",
    isAuthenticated: true,
    verificationPolicy: "student_card",
    settingsProfile: "student",
    modules: {
      resources: true,
      connections: true,
      savedItems: true,
      notifications: true,
      spheraSso: true,
      impactScore: true,
      events: true,
      spheres: true,
      messages: true,
      partnersDirectory: true,
      profileEdit: true,
      admin: isAdmin,
    },
    creatableTypes: ["post", "resource", "sphere", "event", "message"],
    feed: {
      showResources: true,
      showFriendSuggestions: true,
      showWelcomeTeam: true,
      showVerificationBanner: true,
      showCertificationModal: true,
    },
    interactions: {
      canRateImpact: true,
      canComment: true,
      canShare: true,
      canSavePosts: true,
      canReportPosts: true,
      canLikePosts: true,
      canAttendEvents: true,
      canJoinSpheres: true,
      canLikeComments: true,
      canFollowPartners: true,
      canConnectUsers: true,
    },
    postVisibilities: ["public", "university", "private"],
    spheres: {
      defaultTab: "discover",
      canBrowsePublic: true,
    },
  };
}

const STUDENT_CAPABILITIES = buildStudentCapabilities(false);
const ADMIN_CAPABILITIES = buildStudentCapabilities(true);

const GUEST_CAPABILITIES: AccountCapabilities = {
  kind: "guest",
  isAuthenticated: false,
  verificationPolicy: "none",
  settingsProfile: "student",
  modules: {
    resources: true,
    connections: false,
    savedItems: false,
    notifications: false,
    spheraSso: false,
    impactScore: false,
    events: true,
    spheres: false,
    messages: false,
    partnersDirectory: true,
    profileEdit: false,
    admin: false,
  },
  creatableTypes: [],
  feed: {
    showResources: true,
    showFriendSuggestions: false,
    showWelcomeTeam: false,
    showVerificationBanner: false,
    showCertificationModal: false,
  },
  interactions: {
    canRateImpact: false,
    canComment: false,
    canShare: true,
    canSavePosts: false,
    canReportPosts: false,
    canLikePosts: false,
    canAttendEvents: false,
    canJoinSpheres: false,
    canLikeComments: false,
    canFollowPartners: false,
    canConnectUsers: false,
  },
  postVisibilities: ["public"],
  spheres: {
    defaultTab: "discover",
    canBrowsePublic: true,
  },
};

export function isPartnerUser(user?: CapabilityUser | null): boolean {
  if (!user) return false;
  return Boolean(
    user.isPartner ||
      user.is_partner ||
      `${user.role ?? ""}`.toLowerCase() === "impact_partner",
  );
}

export function isAdminAccount(user?: CapabilityUser | null): boolean {
  if (!user || isPartnerUser(user)) return false;
  const role = `${user.role ?? ""}`.toLowerCase();
  const userType = `${user.user_type ?? ""}`.toLowerCase();
  return Boolean(
    user.is_staff ||
      user.is_superuser ||
      user.isStaff ||
      user.isSuperuser ||
      role === "admin" ||
      userType === "admin",
  );
}

export function resolveAccountKind(
  user?: CapabilityUser | null,
  isAuthenticatedHint?: boolean,
): AccountKind {
  const hasToken = Boolean(getAccessToken());
  const authenticated =
    isAuthenticatedHint !== undefined
      ? isAuthenticatedHint
      : Boolean(user?.username || user?.slug || user?.id) || hasToken;

  if (!authenticated) {
    return "guest";
  }

  if (user) {
    if (isPartnerUser(user)) return "partner";
    if (isAdminAccount(user)) return "admin";
    return "student";
  }

  if (getAccountType() === "partner") {
    return "partner";
  }

  return "student";
}

export function getAccountCapabilities(
  user?: CapabilityUser | null,
  isAuthenticatedHint?: boolean,
): AccountCapabilities {
  const kind = resolveAccountKind(user, isAuthenticatedHint);
  switch (kind) {
    case "partner":
      return PARTNER_CAPABILITIES;
    case "admin":
      return ADMIN_CAPABILITIES;
    case "student":
      return STUDENT_CAPABILITIES;
    case "guest":
    default:
      return GUEST_CAPABILITIES;
  }
}

export function getStoredAccountCapabilities(): AccountCapabilities {
  const hasToken = Boolean(getAccessToken());
  if (!hasToken) return GUEST_CAPABILITIES;
  return getAccountType() === "partner" ? PARTNER_CAPABILITIES : STUDENT_CAPABILITIES;
}

export function getProfilePath(user?: CapabilityUser | null): string {
  if (isPartnerUser(user)) {
    return `/partners/${user?.slug || user?.username || ""}`;
  }
  return `/profile/${user?.username || "current"}`;
}
