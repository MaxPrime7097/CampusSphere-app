/**
 * Aggregate counts shown on a profile — API_CONTRACT §2 `<User>`.
 *
 * `connections_count` counts ACCEPTED connections in either direction; pending
 * requests are excluded. `contributions_count` is posts + resources.
 */

import { prisma } from "./prisma.js";
import type { UserCounts } from "../serializers/user.js";

export async function loadUserCounts(userId: number): Promise<UserCounts> {
  const [joinedSpheres, connections, posts, resources, followers] = await Promise.all([
    prisma.sphereMember.count({ where: { userId, status: "ACTIVE" } }),
    prisma.connection.count({
      where: { status: "ACCEPTED", OR: [{ requesterId: userId }, { recipientId: userId }] },
    }),
    prisma.post.count({ where: { authorId: userId } }),
    prisma.resource.count({ where: { authorId: userId, audience: { not: "sphera_internal" } } }),
    prisma.follow.count({ where: { partnerId: userId } }),
  ]);

  return { joinedSpheres, connections, contributions: posts + resources, followers };
}

/** Batch-load profile counts for many users in 6 groupBy queries instead of 5N counts. */
export async function loadUserCountsMany(userIds: number[]): Promise<Map<number, Required<UserCounts>>> {
  const uniqueIds = Array.from(new Set(userIds.filter((id) => Number.isInteger(id) && id > 0)));
  const result = new Map<number, Required<UserCounts>>();
  for (const id of uniqueIds) {
    result.set(id, { joinedSpheres: 0, connections: 0, contributions: 0, followers: 0 });
  }
  if (uniqueIds.length === 0) return result;

  const [spheres, connRequester, connRecipient, posts, resources, followers] = await Promise.all([
    prisma.sphereMember.groupBy({
      by: ["userId"],
      where: { userId: { in: uniqueIds }, status: "ACTIVE" },
      _count: { _all: true },
    }),
    prisma.connection.groupBy({
      by: ["requesterId"],
      where: { requesterId: { in: uniqueIds }, status: "ACCEPTED" },
      _count: { _all: true },
    }),
    prisma.connection.groupBy({
      by: ["recipientId"],
      where: { recipientId: { in: uniqueIds }, status: "ACCEPTED" },
      _count: { _all: true },
    }),
    prisma.post.groupBy({
      by: ["authorId"],
      where: { authorId: { in: uniqueIds } },
      _count: { _all: true },
    }),
    prisma.resource.groupBy({
      by: ["authorId"],
      where: { authorId: { in: uniqueIds }, audience: { not: "sphera_internal" } },
      _count: { _all: true },
    }),
    prisma.follow.groupBy({
      by: ["partnerId"],
      where: { partnerId: { in: uniqueIds } },
      _count: { _all: true },
    }),
  ]);

  for (const row of spheres) {
    const entry = result.get(row.userId);
    if (entry) entry.joinedSpheres = row._count._all;
  }
  for (const row of connRequester) {
    const entry = result.get(row.requesterId);
    if (entry) entry.connections += row._count._all;
  }
  for (const row of connRecipient) {
    const entry = result.get(row.recipientId);
    if (entry) entry.connections += row._count._all;
  }
  for (const row of posts) {
    const entry = result.get(row.authorId);
    if (entry) entry.contributions += row._count._all;
  }
  for (const row of resources) {
    const entry = result.get(row.authorId);
    if (entry) entry.contributions += row._count._all;
  }
  for (const row of followers) {
    const entry = result.get(row.partnerId);
    if (entry) entry.followers = row._count._all;
  }

  return result;
}
