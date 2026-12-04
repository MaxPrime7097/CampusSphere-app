import type { Prisma } from "@prisma/client";

export const partnerSelect = {
  id: true,
  slug: true,
  name: true,
  email: true,
  organizationType: true,
  sector: true,
  description: true,
  website: true,
  city: true,
  logo: true,
  coverPhoto: true,
  socialLinks: true,
  isVerified: true,
  verifiedAt: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ImpactPartnerSelect;

export type SerializablePartner = Prisma.ImpactPartnerGetPayload<{ select: typeof partnerSelect }>;

export interface PartnerCounts {
  followers?: number;
  posts?: number;
  events?: number;
  spheres?: number;
}

export function serializePartner(
  partner: SerializablePartner,
  options: { isFollowing?: boolean; counts?: PartnerCounts; includePrivate?: boolean } = {},
): Record<string, unknown> {
  const { isFollowing = false, counts = {} } = options;
  const orgType = partner.organizationType.toLowerCase();

  return {
    id: partner.id,
    slug: partner.slug,
    name: partner.name,
    email: partner.email,
    organizationType: orgType,
    organization_type: orgType,
    sector: partner.sector,
    description: partner.description,
    website: partner.website,
    city: partner.city,
    logo: partner.logo,
    avatar: partner.logo,
    coverPhoto: partner.coverPhoto,
    cover_photo: partner.coverPhoto,
    socialLinks: Array.isArray(partner.socialLinks) ? partner.socialLinks : [],
    social_links: Array.isArray(partner.socialLinks) ? partner.socialLinks : [],
    isVerified: partner.isVerified,
    is_verified: partner.isVerified,
    verifiedAt: partner.verifiedAt ? partner.verifiedAt.toISOString() : null,
    verified_at: partner.verifiedAt ? partner.verifiedAt.toISOString() : null,
    isActive: partner.isActive,
    is_active: partner.isActive,
    followersCount: counts.followers ?? 0,
    followers_count: counts.followers ?? 0,
    postsCount: counts.posts ?? 0,
    posts_count: counts.posts ?? 0,
    eventsCount: counts.events ?? 0,
    events_count: counts.events ?? 0,
    spheresCount: counts.spheres ?? 0,
    spheres_count: counts.spheres ?? 0,
    isFollowing,
    is_following: isFollowing,
    createdAt: partner.createdAt.toISOString(),
    created_at: partner.createdAt.toISOString(),
    updatedAt: partner.updatedAt.toISOString(),
    updated_at: partner.updatedAt.toISOString(),
  };
}

/**
 * Namespaced actor shape used when an Impact Partner acts as a session user,
 * post author, comment author, event organizer, sphere creator, or chat participant.
 * `id` is `"partner:" + partner.id` so it can never collide with `User.id`!
 */
export function serializePartnerAsActor(
  partner: SerializablePartner,
  options: { counts?: PartnerCounts; isFollowing?: boolean } = {},
): Record<string, unknown> {
  const { counts = {}, isFollowing = false } = options;
  const orgType = partner.organizationType.toLowerCase();
  const actorId = `partner:${partner.id}`;

  return {
    id: actorId,
    partner_id: partner.id,
    partnerId: partner.id,
    is_partner: true,
    isPartner: true,
    role: "impact_partner",
    username: partner.slug,
    slug: partner.slug,
    name: partner.name,
    full_name: partner.name,
    first_name: partner.name,
    last_name: "",
    email: partner.email,
    avatar: partner.logo,
    logo: partner.logo,
    cover_photo: partner.coverPhoto,
    coverPhoto: partner.coverPhoto,
    bio: partner.description,
    town: partner.city,
    city: partner.city,
    university: "",
    faculty: "",
    study_year: "",
    studyYear: "",
    impact_score: 0,
    is_verified: partner.isVerified,
    isVerified: partner.isVerified,
    is_staff: false,
    is_superuser: false,
    is_profile_complete: true,
    followers_count: counts.followers ?? 0,
    followersCount: counts.followers ?? 0,
    is_following: isFollowing,
    isFollowing,
    partner_profile: {
      organization_name: partner.name,
      organizationName: partner.name,
      organization_type: orgType,
      organizationType: orgType,
      sector: partner.sector,
      website: partner.website,
      city: partner.city,
      social_links: Array.isArray(partner.socialLinks) ? partner.socialLinks : [],
      is_verified: partner.isVerified,
      isVerified: partner.isVerified,
      verified_at: partner.verifiedAt ? partner.verifiedAt.toISOString() : null,
      verifiedAt: partner.verifiedAt ? partner.verifiedAt.toISOString() : null,
    },
    stats: {
      posts: counts.posts ?? 0,
      events: counts.events ?? 0,
      spheres: counts.spheres ?? 0,
      followers: counts.followers ?? 0,
      connections: 0,
      contributions: 0,
    },
    date_joined: partner.createdAt.toISOString(),
    updated_at: partner.updatedAt.toISOString(),
  };
}
