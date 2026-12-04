import { parseSlugId } from "../lib/hashids.js";
/**
 * Events and Attendees routes — mounted at /api/events/.
 *
 * Allows students and campus clubs/spheres to create, discover, and RSVP to
 * campus events (Welcome Week, MathScam, Hackathons, Masterclasses, etc.)
 */

import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import {
  EventCategory,
  EventMode,
  EventAttendeeStatus,
  Prisma,
} from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  eventInclude,
  serializeEvent,
  serializeEventAttendee,
  type SerializableEvent,
} from "../serializers/event.js";
import { userSelect } from "../serializers/user.js";
import { ok, created, list, noContent } from "../lib/envelope.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import { currentActor, requireActor, requireAuth } from "../middleware/auth.js";
import { notifySphereMembersNewEvent } from "../services/eventNotifications.js";
import { httpCache, autoInvalidate } from "../lib/cache.js";
import { isSafeHttpUrl, isSafeMediaUrl, normalizeSafeHttpUrl, sanitizeCsvCell } from "../lib/urlSafety.js";

export const eventsRouter: Router = Router();
eventsRouter.use(autoInvalidate("events"));

// ── Zod Schemas ─────────────────────────────────────────────────────────────

const CategorySchema = z.enum([
  "conference",
  "hackathon",
  "party",
  "competition",
  "workshop",
  "other",
]);

const AttendeeStatusSchema = z.enum(["interested", "going", "attended"]);

const EventModeSchema = z.enum(["campus", "external"]);

const CreateEventSchema = z.object({
  title: z.string().trim().min(1, "Le titre est obligatoire").max(200),
  description: z.string().optional().default(""),
  category: CategorySchema.default("other"),
  eventMode: EventModeSchema.optional().default("campus"),
  organizerName: z.preprocess(
    (val) => {
      if (!val || val === "" || val === null) return null;
      const s = String(val).trim();
      return s || null;
    },
    z.string().max(150).nullable().optional()
  ),
  startDate: z.coerce.date(),
  endDate: z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : val),
    z.coerce.date().nullable().optional()
  ),
  location: z.string().optional().default(""),
  isOnline: z.boolean().optional().default(false),
  onlineLink: z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : String(val).trim()),
    z.string().refine((v) => isSafeHttpUrl(v), "URL de réunion invalide (http/https requis)").nullable().optional()
  ),
  coverImage: z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : String(val).trim()),
    z.string().refine((v) => isSafeMediaUrl(v), "URL d'image de couverture invalide").nullable().optional()
  ),
  maxAttendees: z.preprocess(
    (val) => (val === "" || val === undefined || val === null ? null : Number(val)),
    z.number().int().positive().nullable().optional()
  ),
  isPublic: z.boolean().optional().default(true),
  isFeatured: z.boolean().optional().default(false),
  hasTicketing: z.boolean().optional().default(false),
  registrationUrl: z.preprocess(
    (val) => {
      if (val === "" || val === undefined || val === null) return null;
      return normalizeSafeHttpUrl(val) ?? "__INVALID_URL__";
    },
    z.string().refine((v) => isSafeHttpUrl(v), "URL d'inscription invalide (http/https requis)").nullable().optional()
  ),
  sphereId: z.preprocess(
    (val) => (val === "" || val === undefined || val === null || val === "none" ? null : Number(val)),
    z.number().int().positive().nullable().optional()
  ),
});

const UpdateEventSchema = CreateEventSchema.partial();

const RegisterSchema = z.object({
  status: AttendeeStatusSchema.default("going"),
});

// Helper function to resolve category string to Prisma Enum
function toPrismaCategory(cat: string): EventCategory {
  const map: Record<string, EventCategory> = {
    conference: EventCategory.CONFERENCE,
    hackathon: EventCategory.HACKATHON,
    party: EventCategory.PARTY,
    competition: EventCategory.COMPETITION,
    workshop: EventCategory.WORKSHOP,
    other: EventCategory.OTHER,
  };
  return map[cat.toLowerCase()] || EventCategory.OTHER;
}

function toPrismaStatus(status: string): EventAttendeeStatus {
  const map: Record<string, EventAttendeeStatus> = {
    interested: EventAttendeeStatus.INTERESTED,
    going: EventAttendeeStatus.GOING,
    attended: EventAttendeeStatus.ATTENDED,
  };
  return map[status.toLowerCase()] || EventAttendeeStatus.INTERESTED;
}

function toPrismaEventMode(mode?: string | null): EventMode {
  return mode?.toLowerCase() === "external" ? EventMode.EXTERNAL : EventMode.CAMPUS;
}

function generateTicketCode(eventId: number, userId: number): string {
  const hash = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `CS-EVT-${eventId}-${userId}-${hash}`;
}

function idParam(req: Request, name = "id"): number {
  const raw = String(req.params[name] ?? "").trim();
  const match = raw.match(/^(\d+)(?:-.*)?$/);
  if (match) {
    const num = Number(match[1]);
    if (Number.isInteger(num) && num > 0) return num;
  }
  throw notFound("Événement introuvable.");
}

async function assertCanViewEvent(
  event: { id: number; isPublic: boolean; organizerId: number | null; partnerId?: number | null; sphereId: number | null },
  user: Request["user"] | null | undefined,
  partner: Request["partner"] | null | undefined = null,
): Promise<void> {
  if (event.isPublic) return;
  if (partner && event.partnerId === partner.id) return;
  if (!user) throw notFound("Événement introuvable.");
  if (user.id === event.organizerId || user.isStaff || user.isSuperuser) return;
  if (event.sphereId) {
    const member = await prisma.sphereMember.findFirst({
      where: { sphereId: event.sphereId, userId: user.id, status: "ACTIVE" },
      select: { id: true },
    });
    if (member) return;
  }
  const attendee = await prisma.eventAttendee.findUnique({
    where: { eventId_userId: { eventId: event.id, userId: user.id } },
    select: { id: true },
  });
  if (attendee) return;
  throw notFound("Événement introuvable.");
}

// ── Endpoints ───────────────────────────────────────────────────────────────

/**
 * GET /api/events/mine
 * List events organized or registered by current authenticated user.
 */
eventsRouter.get("/mine", requireActor, httpCache({ namespace: "events", ttlSeconds: 60 }), async (req, res) => {
  const actor = currentActor(req);
  if (actor.type === "partner") {
    const createdEvents = await prisma.event.findMany({
      where: { partnerId: actor.partner.id },
      include: eventInclude,
      orderBy: { startDate: "asc" },
    });
    const createdSerialized = createdEvents.map((e) =>
      serializeEvent(e as unknown as SerializableEvent, { viewerId: null })
    );
    res.json({ success: true, data: { created: createdSerialized, registered: [] } });
    return;
  }

  const user = actor.user;
  try {
    const [createdEvents, attendances] = await Promise.all([
      prisma.event.findMany({
        where: { organizerId: user.id },
        include: eventInclude,
        orderBy: { startDate: "asc" },
      }),
      prisma.eventAttendee.findMany({
        where: { userId: user.id },
        include: {
          event: {
            include: eventInclude,
          },
        },
        orderBy: { registeredAt: "desc" },
      }),
    ]);

    const createdSerialized = createdEvents.map((e) =>
      serializeEvent(e as unknown as SerializableEvent, {
        viewerId: user.id,
        userStatus: e.eventMode === EventMode.EXTERNAL ? null : EventAttendeeStatus.GOING,
      })
    );

    const registeredSerialized = attendances.map((a) =>
      serializeEvent(a.event as unknown as SerializableEvent, {
        viewerId: user.id,
        userStatus: a.status,
      })
    );

    res.json({
      success: true,
      data: {
        created: createdSerialized,
        registered: registeredSerialized,
      },
    });
  } catch (error: any) {
    if (error?.code === "P2021" || error?.message?.includes("does not exist")) {
      return res.json({
        success: true,
        data: { created: [], registered: [] },
      });
    }
    throw error;
  }
});

/**
 * GET /api/events
 * List all events with optional filters (category, sphereId, upcoming, search, timeframe).
 */
eventsRouter.get("/", httpCache({ namespace: "events", ttlSeconds: 60 }), async (req, res) => {
  const user = req.user ?? null;
  const { category, upcoming, sphereId, sphere_id, search, timeframe, mode, limit, sort } = req.query;

  const visibilityOr: Prisma.EventWhereInput[] = [{ isPublic: true }];
  if (req.partner) visibilityOr.push({ partnerId: req.partner.id });
  if (user) visibilityOr.push({ organizerId: user.id });

  const andClauses: Prisma.EventWhereInput[] = [{ OR: visibilityOr }];
  const where: Prisma.EventWhereInput = {};

  if (mode && typeof mode === "string" && mode !== "all") {
    if (mode.toLowerCase() === "campus") {
      where.eventMode = EventMode.CAMPUS;
    } else if (mode.toLowerCase() === "external") {
      where.eventMode = EventMode.EXTERNAL;
    }
  }

  if (category && typeof category === "string" && category !== "all") {
    where.category = toPrismaCategory(category);
  }

  const sid = sphereId || sphere_id;
  if (sid && typeof sid === "string") {
    const numSid = Number(sid);
    if (Number.isInteger(numSid)) {
      where.sphereId = numSid;
    }
  }

  const now = new Date();
  if (upcoming === "true") {
    andClauses.push({
      OR: [{ startDate: { gte: now } }, { endDate: { gte: now } }],
    });
  }

  if (timeframe === "today") {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);
    where.startDate = { gte: startOfDay, lte: endOfDay };
  } else if (timeframe === "this_week") {
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    where.startDate = { gte: now, lte: nextWeek };
  } else if (timeframe === "this_month") {
    const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    where.startDate = { gte: now, lte: nextMonth };
  } else if (timeframe === "past") {
    where.startDate = { lt: now };
  }

  if (search && typeof search === "string" && search.trim()) {
    const term = search.trim();
    andClauses.push({
      OR: [
        { title: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } },
        { location: { contains: term, mode: "insensitive" } },
      ],
    });
  }

  where.AND = andClauses;

  try {
    const parsedLimit = typeof limit === "string" ? Number(limit) : NaN;
    const take = Number.isInteger(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 100) : undefined;
    const orderBy: Prisma.EventOrderByWithRelationInput =
      sort === "recent" ? { createdAt: "desc" } : { startDate: "asc" };

    const events = await prisma.event.findMany({
      where,
      include: eventInclude,
      orderBy,
      ...(take ? { take } : {}),
    });

    if (events.length === 0) {
      return list(res, []);
    }

    // Fetch viewer attendances in bulk to avoid N+1
    const eventIds = events.map((e) => e.id);
    const [attendeeCounts, userAttendances] = await Promise.all([
      prisma.eventAttendee.groupBy({
        by: ["eventId"],
        where: {
          eventId: { in: eventIds },
          status: { in: [EventAttendeeStatus.GOING, EventAttendeeStatus.ATTENDED] },
        },
        _count: { id: true },
      }),
      user
        ? prisma.eventAttendee.findMany({
            where: {
              eventId: { in: eventIds },
              userId: user.id,
            },
            select: { eventId: true, status: true, ticketCode: true, checkedInAt: true },
          })
        : Promise.resolve([]),
    ]);

    const countMap = new Map<number, number>(
      attendeeCounts.map((c) => [c.eventId, c._count.id])
    );
    const attendanceMap = new Map<number, (typeof userAttendances)[0]>(
      userAttendances.map((a) => [a.eventId, a])
    );

    const payload = events.map((event) => {
      const isExt = event.eventMode === EventMode.EXTERNAL;
      return serializeEvent(event as unknown as SerializableEvent, {
        viewerId: user?.id ?? null,
        attendeesCount: isExt ? 0 : countMap.get(event.id) ?? 0,
        userStatus: isExt ? null : attendanceMap.get(event.id)?.status ?? null,
        userAttendee: isExt ? null : attendanceMap.get(event.id) ?? null,
      });
    });

    list(res, payload);
  } catch (error: any) {
    if (error?.code === "P2021" || error?.message?.includes("does not exist")) {
      return list(res, []);
    }
    throw error;
  }
});

/**
 * GET /api/events/:id
 * Retrieve details of a single event.
 */
eventsRouter.get("/:id", httpCache({ namespace: "events", ttlSeconds: 60 }), async (req, res) => {
  const rawId = String(req.params.id ?? "").trim();
  const parsed = parseSlugId(rawId, { context: "events" });
  const numId = parsed ?? NaN;
  const isNumeric = Number.isInteger(numId) && numId > 0;
  const user = req.user ?? null;

  try {
    const event = isNumeric
      ? await prisma.event.findUnique({
          where: { id: numId },
          include: eventInclude,
        })
      : await prisma.event.findFirst({
          where: {
            OR: [
              { title: { equals: rawId.replace(/-/g, " "), mode: "insensitive" } },
              { title: { contains: rawId.replace(/-/g, " "), mode: "insensitive" } },
            ],
          },
          include: eventInclude,
        });

    if (!event) throw notFound("Événement introuvable.");
    await assertCanViewEvent(event, user, req.partner ?? null);

    const [attendeesCount, userAttendance] = await Promise.all([
      prisma.eventAttendee.count({
        where: {
          eventId: event.id,
          status: { in: [EventAttendeeStatus.GOING, EventAttendeeStatus.ATTENDED] },
        },
      }),
      user
        ? prisma.eventAttendee.findUnique({
            where: { eventId_userId: { eventId: event.id, userId: user.id } },
            select: { status: true, ticketCode: true, checkedInAt: true },
          })
        : Promise.resolve(null),
    ]);

    const isExt = event.eventMode === EventMode.EXTERNAL;

    ok(
      res,
      serializeEvent(event as unknown as SerializableEvent, {
        viewerId: user?.id ?? null,
        attendeesCount: isExt ? 0 : attendeesCount,
        userStatus: isExt ? null : userAttendance?.status ?? null,
        userAttendee: isExt ? null : userAttendance,
      })
    );
  } catch (error: any) {
    if (error?.code === "P2021" || error?.message?.includes("does not exist")) {
      throw notFound("Événement introuvable.");
    }
    throw error;
  }
});

/**
 * POST /api/events
 * Create a new event.
 */
eventsRouter.post("/", requireActor, async (req, res) => {
  const actor = currentActor(req);
  const parsed = CreateEventSchema.safeParse(req.body);
  if (!parsed.success) {
    throw badRequest(parsed.error.errors.map((e) => e.message).join(", "));
  }

  const {
    title,
    description,
    category,
    eventMode,
    organizerName,
    startDate,
    endDate,
    location,
    isOnline,
    onlineLink,
    coverImage,
    maxAttendees,
    isPublic,
    isFeatured,
    hasTicketing,
    registrationUrl,
    sphereId,
  } = parsed.data;

  // Validate sphere membership/ownership if attached to a sphere
  if (sphereId) {
    if (actor.type === "partner") {
      const owned = await prisma.sphere.findFirst({
        where: { id: sphereId, partnerId: actor.partner.id },
        select: { id: true },
      });
      if (!owned) throw forbidden("Vous devez être propriétaire de la sphère pour y créer un événement.");
    } else {
      const user = actor.user;
      const membership = await prisma.sphereMember.findUnique({
        where: { sphereId_userId: { sphereId, userId: user.id } },
      });
      if (!membership && !user.isSuperuser && !user.isStaff) {
        throw forbidden("Vous devez être membre de la sphère pour y créer un événement.");
      }
    }
  }

  const resolvedMode = toPrismaEventMode(eventMode);
  const isExternal = resolvedMode === EventMode.EXTERNAL;
  const effectiveTicketing = isExternal ? false : Boolean(hasTicketing);

  const isStaffUser = actor.type === "user" && (actor.user.isStaff || actor.user.isSuperuser);

  const event = await prisma.event.create({
    data: {
      title,
      description,
      category: toPrismaCategory(category),
      eventMode: resolvedMode,
      organizerName: isExternal ? organizerName || null : actor.type === "partner" ? actor.partner.name : null,
      startDate,
      endDate: endDate || null,
      location,
      isOnline,
      onlineLink: onlineLink || null,
      coverImage: coverImage || null,
      maxAttendees: isExternal ? null : maxAttendees || null,
      isPublic,
      isFeatured: isStaffUser ? Boolean(isFeatured) : false,
      hasTicketing: effectiveTicketing,
      registrationUrl: registrationUrl || null,
      sphereId: sphereId || null,
      organizerId: actor.type === "user" ? actor.user.id : null,
      partnerId: actor.type === "partner" ? actor.partner.id : null,
    },
    include: eventInclude,
  });

  // Auto-register organizer as 'GOING' only for Campus-managed events created by a human user
  let organizerAttendee: { status: EventAttendeeStatus; ticketCode: string | null; checkedInAt: Date | null } | null = null;
  if (!isExternal && actor.type === "user") {
    const organizerTicketCode = effectiveTicketing ? generateTicketCode(event.id, actor.user.id) : null;
    organizerAttendee = await prisma.eventAttendee.create({
      data: {
        eventId: event.id,
        userId: actor.user.id,
        status: EventAttendeeStatus.GOING,
        ticketCode: organizerTicketCode,
      },
    });
  }

  // Broadcast to sphere members if attached
  if (sphereId) {
    const organizerForNotif = event.organizer
      ? event.organizer
      : actor.type === "partner"
        ? {
            id: -actor.partner.id,
            username: actor.partner.slug,
            firstName: actor.partner.name,
            lastName: "",
            avatar: event.partner?.logo ?? null,
          }
        : null;
    if (organizerForNotif) {
      void notifySphereMembersNewEvent(event, organizerForNotif);
    }
  }

  created(
    res,
    serializeEvent(event as unknown as SerializableEvent, {
      viewerId: actor.type === "user" ? actor.user.id : null,
      attendeesCount: !isExternal && actor.type === "user" ? 1 : 0,
      userStatus: !isExternal && actor.type === "user" ? EventAttendeeStatus.GOING : null,
      userAttendee: organizerAttendee,
    })
  );
});

/**
 * PUT/PATCH /api/events/:id
 * Update an existing event (organizer or staff only).
 */
const updateEventHandler = async (req: Request, res: Response) => {
  const id = idParam(req);
  const actor = currentActor(req);

  const existing = await prisma.event.findUnique({
    where: { id },
    select: { organizerId: true, partnerId: true, eventMode: true, hasTicketing: true },
  });

  if (!existing) throw notFound("Événement introuvable.");

  const isOwnerOrStaff =
    (actor.type === "user" && (existing.organizerId === actor.user.id || actor.user.isStaff || actor.user.isSuperuser)) ||
    (actor.type === "partner" && existing.partnerId === actor.partner.id);
  if (!isOwnerOrStaff) {
    throw forbidden("Seul l'organisateur peut modifier cet événement.");
  }

  const parsed = UpdateEventSchema.safeParse(req.body);
  if (!parsed.success) {
    throw badRequest(parsed.error.errors.map((e) => e.message).join(", "));
  }

  const effectiveMode =
    parsed.data.eventMode !== undefined
      ? toPrismaEventMode(parsed.data.eventMode)
      : existing.eventMode;
  const isExternal = effectiveMode === EventMode.EXTERNAL;
  const effectiveTicketing = isExternal
    ? false
    : parsed.data.hasTicketing !== undefined
    ? parsed.data.hasTicketing
    : existing.hasTicketing;

  const data: Prisma.EventUpdateInput = {};
  if (parsed.data.title !== undefined) data.title = parsed.data.title;
  if (parsed.data.description !== undefined) data.description = parsed.data.description;
  if (parsed.data.category !== undefined) data.category = toPrismaCategory(parsed.data.category);
  if (parsed.data.eventMode !== undefined) data.eventMode = effectiveMode;
  if (parsed.data.organizerName !== undefined) {
    data.organizerName = isExternal ? parsed.data.organizerName : null;
  } else if (!isExternal && parsed.data.eventMode !== undefined) {
    data.organizerName = null;
  }
  if (parsed.data.startDate !== undefined) data.startDate = parsed.data.startDate;
  if (parsed.data.endDate !== undefined) data.endDate = parsed.data.endDate;
  if (parsed.data.location !== undefined) data.location = parsed.data.location;
  if (parsed.data.isOnline !== undefined) data.isOnline = parsed.data.isOnline;
  if (parsed.data.onlineLink !== undefined) data.onlineLink = parsed.data.onlineLink;
  if (parsed.data.coverImage !== undefined) data.coverImage = parsed.data.coverImage;
  if (isExternal) {
    data.maxAttendees = null;
    data.hasTicketing = false;
  } else {
    if (parsed.data.maxAttendees !== undefined) data.maxAttendees = parsed.data.maxAttendees;
    if (parsed.data.hasTicketing !== undefined) data.hasTicketing = parsed.data.hasTicketing;
  }
  if (parsed.data.isPublic !== undefined) data.isPublic = parsed.data.isPublic;
  if (parsed.data.isFeatured !== undefined && actor.type === "user" && (actor.user.isStaff || actor.user.isSuperuser)) {
    data.isFeatured = parsed.data.isFeatured;
  }
  if (parsed.data.registrationUrl !== undefined) data.registrationUrl = parsed.data.registrationUrl;
  if (parsed.data.sphereId !== undefined) {
    data.sphere = parsed.data.sphereId ? { connect: { id: parsed.data.sphereId } } : { disconnect: true };
  }

  const updated = await prisma.event.update({
    where: { id },
    data,
    include: eventInclude,
  });

  // Backfill ticket codes if ticketing was just enabled on a campus event
  if (!isExternal && effectiveTicketing && !existing.hasTicketing) {
    const missingTicketAttendees = await prisma.eventAttendee.findMany({
      where: {
        eventId: id,
        status: { in: [EventAttendeeStatus.GOING, EventAttendeeStatus.ATTENDED] },
        ticketCode: null,
      },
      select: { id: true, userId: true },
    });
    if (missingTicketAttendees.length > 0) {
      await Promise.all(
        missingTicketAttendees.map((att) =>
          prisma.eventAttendee.update({
            where: { id: att.id },
            data: { ticketCode: generateTicketCode(id, att.userId) },
          })
        )
      );
    }
  }

  const viewerId = actor.type === "user" ? actor.user.id : null;
  const [attendeesCount, viewerAttendance] = await Promise.all([
    prisma.eventAttendee.count({
      where: { eventId: id, status: { in: ["GOING", "ATTENDED"] } },
    }),
    viewerId
      ? prisma.eventAttendee.findUnique({
          where: { eventId_userId: { eventId: id, userId: viewerId } },
          select: { status: true, ticketCode: true, checkedInAt: true },
        })
      : Promise.resolve(null),
  ]);

  ok(
    res,
    serializeEvent(updated as unknown as SerializableEvent, {
      viewerId,
      attendeesCount: isExternal ? 0 : attendeesCount,
      userStatus: isExternal ? null : viewerAttendance?.status ?? null,
      userAttendee: isExternal ? null : viewerAttendance,
    })
  );
};

eventsRouter.put("/:id", requireActor, updateEventHandler);
eventsRouter.patch("/:id", requireActor, updateEventHandler);

/**
 * DELETE /api/events/:id
 * Delete an event (organizer or staff only).
 */
eventsRouter.delete("/:id", requireActor, async (req, res) => {
  const id = idParam(req);
  const actor = currentActor(req);

  const existing = await prisma.event.findUnique({
    where: { id },
    select: { organizerId: true, partnerId: true },
  });

  if (!existing) throw notFound("Événement introuvable.");

  const isOwnerOrStaff =
    (actor.type === "user" && (existing.organizerId === actor.user.id || actor.user.isStaff || actor.user.isSuperuser)) ||
    (actor.type === "partner" && existing.partnerId === actor.partner.id);

  if (!isOwnerOrStaff) {
    throw forbidden("Non autorisé à supprimer cet événement.");
  }

  await prisma.event.delete({ where: { id } });
  noContent(res);
});

/**
 * POST /api/events/:id/register
 * RSVP to an event (interested | going).
 */
eventsRouter.post("/:id/register", requireAuth, async (req, res) => {
  const id = idParam(req);
  const user = req.user!;

  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    throw badRequest("Statut d'inscription invalide.");
  }

  const event = await prisma.event.findUnique({
    where: { id },
    select: { id: true, maxAttendees: true, eventMode: true, hasTicketing: true },
  });

  if (!event) throw notFound("Événement introuvable.");

  if (event.eventMode === EventMode.EXTERNAL) {
    throw badRequest("Les inscriptions pour cet événement se font sur la plateforme externe.");
  }

  const status = toPrismaStatus(parsed.data.status);

  // Check capacity if registering as GOING
  if (status === EventAttendeeStatus.GOING && event.maxAttendees) {
    const currentGoingCount = await prisma.eventAttendee.count({
      where: { eventId: id, status: EventAttendeeStatus.GOING },
    });
    if (currentGoingCount >= event.maxAttendees) {
      throw badRequest("Désolé, la capacité maximale de cet événement est atteinte.");
    }
  }

  const existing = await prisma.eventAttendee.findUnique({
    where: { eventId_userId: { eventId: id, userId: user.id } },
  });

  const ticketCode = event.hasTicketing
    ? existing?.ticketCode ||
      (status === EventAttendeeStatus.GOING ? generateTicketCode(id, user.id) : null)
    : existing?.ticketCode || null;

  const attendee = await prisma.eventAttendee.upsert({
    where: { eventId_userId: { eventId: id, userId: user.id } },
    create: {
      eventId: id,
      userId: user.id,
      status,
      ticketCode,
    },
    update: {
      status,
      ...(ticketCode ? { ticketCode } : {}),
    },
  });

  ok(res, {
    success: true,
    status: parsed.data.status,
    ticket_code: attendee.ticketCode,
    ticketCode: attendee.ticketCode,
  });
});

/**
 * DELETE /api/events/:id/register
 * Unregister / Cancel RSVP.
 */
eventsRouter.delete("/:id/register", requireAuth, async (req, res) => {
  const id = idParam(req);
  const user = req.user!;

  await prisma.eventAttendee.deleteMany({
    where: {
      eventId: id,
      userId: user.id,
    },
  });

  ok(res, { success: true });
});

/**
 * GET /api/events/:id/attendees
 * List attendees of an event.
 */
eventsRouter.get("/:id/attendees", async (req, res) => {
  const id = idParam(req);
  const user = req.user ?? null;

  const event = await prisma.event.findUnique({
    where: { id },
    select: { id: true, isPublic: true, organizerId: true, partnerId: true, sphereId: true },
  });
  if (!event) throw notFound("Événement introuvable.");
  await assertCanViewEvent(event, user, req.partner ?? null);

  const canViewAllTickets = Boolean(
    (user && (user.id === event.organizerId || user.isStaff || user.isSuperuser)) ||
    (req.partner && req.partner.id === event.partnerId)
  );

  const attendees = await prisma.eventAttendee.findMany({
    where: { eventId: id },
    include: {
      user: {
        select: userSelect,
      },
    },
    orderBy: { registeredAt: "asc" },
  });

  const payload = attendees.map((a) =>
    serializeEventAttendee(a as any, user?.id ?? null, { includeTicketCode: canViewAllTickets })
  );

  list(res, payload);
});

const CheckInSchema = z
  .object({
    ticketCode: z.string().trim().min(1).max(128).optional(),
    userId: z.coerce.number().int().positive().optional(),
    attendeeId: z.coerce.number().int().positive().optional(),
  })
  .refine((d) => Boolean(d.ticketCode || d.userId || d.attendeeId), {
    message: "Code de billet ou identifiant de participant requis.",
  });

/**
 * POST /api/events/:id/check-in
 * Validate attendee ticket & mark as ATTENDED (organizer or staff only).
 */
eventsRouter.post("/:id/check-in", requireActor, async (req, res) => {
  const id = idParam(req);
  const actor = currentActor(req);

  const event = await prisma.event.findUnique({
    where: { id },
    select: { id: true, organizerId: true, partnerId: true, title: true, eventMode: true, hasTicketing: true },
  });
  if (!event) throw notFound("Événement introuvable.");

  if (event.eventMode === EventMode.EXTERNAL || !event.hasTicketing) {
    throw badRequest("La billetterie et le contrôle d'accès ne sont pas activés pour cet événement.");
  }

  const canCheckIn =
    (actor.type === "user" && (actor.user.isStaff || actor.user.isSuperuser || event.organizerId === actor.user.id)) ||
    (actor.type === "partner" && event.partnerId === actor.partner.id);
  if (!canCheckIn) {
    throw forbidden("Seul l'organisateur de l'événement ou le staff peut valider les entrées.");
  }

  const parsedCheckIn = CheckInSchema.safeParse(req.body ?? {});
  if (!parsedCheckIn.success) {
    throw badRequest(parsedCheckIn.error.errors.map((e) => e.message).join(", "));
  }
  const { ticketCode, userId, attendeeId } = parsedCheckIn.data;

  const attendee = await prisma.eventAttendee.findFirst({
    where: {
      eventId: id,
      OR: [
        ...(ticketCode ? [{ ticketCode }] : []),
        ...(userId ? [{ userId }] : []),
        ...(attendeeId ? [{ id: attendeeId }] : []),
      ],
    },
    include: {
      user: { select: userSelect },
    },
  });

  if (!attendee) {
    throw notFound("Billet introuvable pour cet événement.");
  }

  const viewerIdForCheckin = actor.type === "user" ? actor.user.id : null;
  if (attendee.status === EventAttendeeStatus.ATTENDED || attendee.checkedInAt !== null) {
    ok(res, {
      alreadyCheckedIn: true,
      success: true,
      message: "Billet déjà validé précédemment.",
      checkedInAt: attendee.checkedInAt?.toISOString() ?? new Date().toISOString(),
      attendee: serializeEventAttendee(attendee as any, viewerIdForCheckin),
    });
    return;
  }

  const now = new Date();
  const updated = await prisma.eventAttendee.update({
    where: { id: attendee.id },
    data: {
      status: EventAttendeeStatus.ATTENDED,
      checkedInAt: now,
      checkedInById: viewerIdForCheckin,
    },
    include: {
      user: { select: userSelect },
    },
  });

  ok(res, {
    success: true,
    alreadyCheckedIn: false,
    message: `Entrée validée pour ${updated.user.firstName || updated.user.username}.`,
    checkedInAt: now.toISOString(),
    attendee: serializeEventAttendee(updated as any, viewerIdForCheckin),
  });
});

/**
 * GET /api/events/:id/attendees/export
 * Export attendees to CSV format (organizer or staff only).
 */
eventsRouter.get("/:id/attendees/export", requireActor, async (req, res) => {
  const id = idParam(req);
  const actor = currentActor(req);

  const event = await prisma.event.findUnique({
    where: { id },
    select: { id: true, organizerId: true, partnerId: true, title: true, startDate: true, eventMode: true, hasTicketing: true },
  });
  if (!event) throw notFound("Événement introuvable.");

  if (event.eventMode === EventMode.EXTERNAL) {
    throw badRequest("L'export CSV des participants n'est pas disponible pour une annonce externe.");
  }

  const canExport =
    (actor.type === "user" && (actor.user.isStaff || actor.user.isSuperuser || event.organizerId === actor.user.id)) ||
    (actor.type === "partner" && event.partnerId === actor.partner.id);
  if (!canExport) {
    throw forbidden("Seul l'organisateur ou le staff peut exporter la liste des participants.");
  }

  const attendees = await prisma.eventAttendee.findMany({
    where: { eventId: id },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          firstName: true,
          lastName: true,
          email: true,
          university: true,
          faculty: true,
        },
      },
    },
    orderBy: { registeredAt: "asc" },
  });

  const escapeCsv = sanitizeCsvCell;

  const statusLabel = (s: EventAttendeeStatus) => {
    switch (s) {
      case EventAttendeeStatus.ATTENDED:
        return "Présent (Validé)";
      case EventAttendeeStatus.GOING:
        return "Inscrit";
      case EventAttendeeStatus.INTERESTED:
        return "Intéressé";
      default:
        return s;
    }
  };

  const includeTicketCols = Boolean(event.hasTicketing);

  const headers = includeTicketCols
    ? [
        "Nom complet",
        "Nom d'utilisateur",
        "Email",
        "Université",
        "Faculté / Filière",
        "Statut",
        "Code Billet",
        "Date d'inscription",
        "Date Check-in",
      ]
    : [
        "Nom complet",
        "Nom d'utilisateur",
        "Email",
        "Université",
        "Faculté / Filière",
        "Statut",
        "Date d'inscription",
      ];

  const rows = attendees.map((a) => {
    const fullName = [a.user.firstName, a.user.lastName].filter(Boolean).join(" ") || a.user.username;
    const registeredDate = new Date(a.registeredAt).toLocaleString("fr-FR");
    const checkInDate = a.checkedInAt ? new Date(a.checkedInAt).toLocaleString("fr-FR") : "Non scanné";

    const baseCols = [
      escapeCsv(fullName),
      escapeCsv(`@${a.user.username}`),
      escapeCsv(a.user.email),
      escapeCsv(a.user.university),
      escapeCsv(a.user.faculty),
      escapeCsv(statusLabel(a.status)),
    ];

    if (includeTicketCols) {
      return [
        ...baseCols,
        escapeCsv(a.ticketCode || "N/A"),
        escapeCsv(registeredDate),
        escapeCsv(checkInDate),
      ].join(";");
    }

    return [...baseCols, escapeCsv(registeredDate)].join(";");
  });

  const bom = "\uFEFF"; // UTF-8 Byte Order Mark for Excel
  const csvContent = bom + [headers.map((h) => `"${h}"`).join(";"), ...rows].join("\r\n");

  const safeFilename = `participants-event-${event.id}-${event.title.slice(0, 30).replace(/[^a-zA-Z0-9]/g, "_")}.csv`;

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}"`);
  res.status(200).send(csvContent);
});
