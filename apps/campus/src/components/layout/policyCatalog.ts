import type React from "react";
import {
  Cookie,
  Copyright as CopyrightIcon,
  FileText,
  Receipt,
  Scales,
  ShieldCheck,
  Trash,
  UsersThree,
} from "@phosphor-icons/react";

export type PolicyCatalogKey =
  | "privacy"
  | "terms"
  | "termsOfSale"
  | "legalNotice"
  | "dataDeletion"
  | "communityGuidelines"
  | "cookiePolicy"
  | "copyright";

export interface PolicyNavItem {
  key: PolicyCatalogKey;
  slug: string;
  icon: React.ElementType;
}

export const POLICY_CATALOG: PolicyNavItem[] = [
  { key: "privacy", slug: "/cs/policies/privacy", icon: ShieldCheck },
  { key: "terms", slug: "/cs/policies/terms", icon: FileText },
  { key: "termsOfSale", slug: "/cs/policies/terms-of-sale", icon: Receipt },
  { key: "legalNotice", slug: "/cs/policies/legal-notice", icon: Scales },
  { key: "dataDeletion", slug: "/cs/policies/datadeletion", icon: Trash },
  { key: "communityGuidelines", slug: "/cs/policies/community-guidelines", icon: UsersThree },
  { key: "cookiePolicy", slug: "/cs/policies/cookiepolicy", icon: Cookie },
  { key: "copyright", slug: "/cs/policies/copyright", icon: CopyrightIcon },
];
