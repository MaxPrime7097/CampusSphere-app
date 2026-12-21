import { describe, it, expect } from "vitest";
import { serializeMessageReactions, type SerializableMessageReaction } from "../../src/serializers/conversation.js";
import { postsVisibleTo, spheresVisibleTo } from "../../src/lib/visibility.js";
import type { SerializableUser } from "../../src/serializers/user.js";
import type { SerializablePartner } from "../../src/serializers/partner.js";

const now = new Date("2026-12-06T06:00:00.000Z");

const studentFixture: SerializableUser = {
  id: 7,
  firstName: "Amina",
  lastName: "Diallo",
  username: "amina7",
  email: "amina@campus.edu",
  phoneNumber: "",
  dateOfBirth: null,
  avatar: null,
  coverPhoto: null,
  bio: "",
  university: "UCAD",
  faculty: "Sciences",
  studyYear: "L3",
  studentId: "",
  campus: "",
  town: "Dakar",
  language: "fr",
  profileVisibility: "PUBLIC",
  postVisibility: "PUBLIC",
  dataExportRequestedAt: null,
  impactScore: 10,
  currentMood: "",
  skills: [],
  interests: [],
  previousEducation: [],
  experiences: [],
  portfolioLinks: [],
  dateJoined: now,
  updatedAt: now,
  isStaff: false,
  isSuperuser: false,
  isVerified: true,
  role: "STUDENT",
};

const partnerFixture: SerializablePartner = {
  id: 42,
  slug: "green-impact",
  name: "Green Impact Org",
  email: "contact@greenimpact.org",
  organizationType: "ASSOCIATION",
  sector: "Environment",
  description: "Partner org",
  website: "https://greenimpact.org",
  city: "Dakar",
  logo: null,
  coverPhoto: null,
  socialLinks: [],
  isVerified: true,
  verifiedAt: now,
  isActive: true,
  createdAt: now,
  updatedAt: now,
};

describe("Partner message reactions serialization", () => {
  it("serializes mixed student and partner reactions without id collisions", () => {
    const input: SerializableMessageReaction[] = [
      {
        id: 1,
        messageId: 100,
        userId: 7,
        partnerId: null,
        emoji: "👍",
        createdAt: now,
        user: studentFixture,
        partner: null,
      },
      {
        id: 2,
        messageId: 100,
        userId: null,
        partnerId: 42,
        emoji: "👍",
        createdAt: now,
        user: null,
        partner: partnerFixture,
      },
    ];

    const { reactions, reactionsSummary } = serializeMessageReactions(input, null);

    expect(reactionsSummary).toEqual({
      "👍": ["7", "partner:42"],
    });

    expect(reactions).toHaveLength(2);
    expect(reactions[0]).toMatchObject({
      id: 1,
      emoji: "👍",
      user_id: 7,
      partner_id: null,
    });
    expect(reactions[1]).toMatchObject({
      id: 2,
      emoji: "👍",
      user_id: "partner:42",
      partner_id: 42,
      user: expect.objectContaining({
        id: "partner:42",
        is_partner: true,
        partner_id: 42,
        name: "Green Impact Org",
      }),
    });
  });
});

describe("Partner visibility predicates", () => {
  it("keeps spheresVisibleTo(null, null) public-only and includes owned spheres for partner viewers", async () => {
    expect(await spheresVisibleTo(null, null)).toEqual({ isPrivate: false });
    expect(await spheresVisibleTo(null, 42)).toEqual({
      OR: [{ isPrivate: false }, { partnerId: 42 }],
    });
  });

  it("includes partner posts and partner sphere posts in postsVisibleTo(null, partnerId)", async () => {
    const predicate = await postsVisibleTo(null, 42);
    expect(predicate).toEqual({
      OR: [
        { visibility: "PUBLIC" },
        { partnerId: { not: null }, partner: { isActive: true } },
        { partnerId: 42 },
        { sphere: { partnerId: 42 } },
      ],
    });
  });
});
