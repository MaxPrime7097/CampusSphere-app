import { Router } from "express";
import { z } from "zod";
import crypto from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { badRequest, notFound } from "../lib/errors.js";
import { requireAuth, requireAdmin, currentUser } from "../middleware/auth.js";
import { hashPassword } from "../lib/password.js";
import { sendPartnerWelcomeEmail } from "../services/email.js";
import { serializeUser, userSelect } from "../serializers/user.js";
import { PartnerOrgType, PartnerApplicationStatus } from "@prisma/client";

import { env } from "../config/env.js";

export const partnerApplicationsRouter: Router = Router();

async function syncSupabaseAuthUser(
  email: string,
  password: string,
  name: string,
): Promise<string | null> {
  const url = env.supabase.url;
  const key = env.supabase.serviceRoleKey;
  if (!url || !key) return null;

  try {
    // Only provision brand-new Supabase Auth users — never overwrite credentials
    // of an existing account during partner approval.
    const createRes = await fetch(`${url.replace(/\/$/, "")}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { name, role: "impact_partner" },
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (createRes.ok) {
      const data = (await createRes.json()) as { id?: string };
      return data?.id ?? null;
    }

    console.warn(
      `[partner-approval] Supabase user creation returned HTTP ${createRes.status} (existing account preserved without password overwrite).`,
    );
  } catch (err) {
    console.warn("[partner-approval] Failed to sync new user to Supabase Auth:", err);
  }
  return null;
}

const orgTypeSchema = z.enum(["entreprise", "club", "association", "institution"]);

const createApplicationSchema = z.object({
  organizationName: z.string().trim().min(2, "Le nom de l'organisation doit comporter au moins 2 caractères.").max(100),
  organizationType: orgTypeSchema,
  contactEmail: z.string().trim().email("Adresse email de contact invalide."),
  description: z.string().trim().max(2000).default(""),
});

function toPrismaOrgType(type: z.infer<typeof orgTypeSchema>): PartnerOrgType {
  switch (type) {
    case "entreprise":
      return PartnerOrgType.ENTREPRISE;
    case "club":
      return PartnerOrgType.CLUB;
    case "association":
      return PartnerOrgType.ASSOCIATION;
    case "institution":
      return PartnerOrgType.INSTITUTION;
  }
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
}

// ── Public submission ─────────────────────────────────────────────────────────

partnerApplicationsRouter.post("/", async (req, res) => {
  const input = createApplicationSchema.parse(req.body);

  const application = await prisma.partnerApplication.create({
    data: {
      organizationName: input.organizationName,
      organizationType: toPrismaOrgType(input.organizationType),
      contactEmail: input.contactEmail.toLowerCase(),
      description: input.description,
      status: PartnerApplicationStatus.PENDING,
    },
  });

  res.status(201).json({
    success: true,
    message: "Candidature reçue. Notre équipe vous recontacte sous 48h.",
    data: application,
  });
});

// ── Admin routes ─────────────────────────────────────────────────────────────

partnerApplicationsRouter.get("/pending", requireAuth, requireAdmin, async (_req, res) => {
  const pending = await prisma.partnerApplication.findMany({
    where: { status: PartnerApplicationStatus.PENDING },
    orderBy: { createdAt: "desc" },
  });

  res.json({ success: true, data: pending });
});

partnerApplicationsRouter.get("/", requireAuth, requireAdmin, async (req, res) => {
  const statusParam = req.query.status ? String(req.query.status).toUpperCase() : undefined;
  const statusFilter = statusParam && Object.values(PartnerApplicationStatus).includes(statusParam as any)
    ? (statusParam as PartnerApplicationStatus)
    : undefined;

  const applications = await prisma.partnerApplication.findMany({
    where: statusFilter ? { status: statusFilter } : undefined,
    include: {
      reviewedBy: {
        select: { id: true, username: true, firstName: true, lastName: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  res.json({ success: true, data: applications });
});

partnerApplicationsRouter.patch("/:id/approve", requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw notFound("Candidature introuvable.");

  const application = await prisma.partnerApplication.findUnique({ where: { id } });
  if (!application) throw notFound("Candidature introuvable.");
  if (application.status === PartnerApplicationStatus.APPROVED) {
    throw badRequest("Cette candidature a déjà été approuvée.");
  }

  const admin = currentUser(req);

  // Check if an account with this email already exists before minting any credentials.
  const existingUser = await prisma.user.findUnique({
    where: { email: application.contactEmail },
    select: userSelect,
  });

  if (existingUser) {
    // Existing account: elevate role to IMPACT_PARTNER without overwriting their password.
    const [updatedUser, updatedApp] = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: existingUser.id },
        data: {
          role: "IMPACT_PARTNER",
          isVerified: true,
        },
        select: userSelect,
      });

      await tx.partnerProfile.upsert({
        where: { userId: existingUser.id },
        create: {
          userId: existingUser.id,
          organizationName: application.organizationName,
          organizationType: application.organizationType,
          isVerified: true,
          verifiedAt: new Date(),
          verifiedById: admin.id,
        },
        update: {
          organizationName: application.organizationName,
          organizationType: application.organizationType,
          isVerified: true,
          verifiedAt: new Date(),
          verifiedById: admin.id,
        },
      });

      const appRow = await tx.partnerApplication.update({
        where: { id },
        data: {
          status: PartnerApplicationStatus.APPROVED,
          reviewedById: admin.id,
          reviewedAt: new Date(),
        },
      });

      return [u, appRow] as const;
    });

    void sendPartnerWelcomeEmail(
      application.contactEmail,
      application.organizationName,
    );

    res.json({
      success: true,
      message: "Candidature approuvée et compte existant promu Impact Partner avec succès.",
      data: {
        application: updatedApp,
        user: serializeUser(updatedUser, { viewerId: admin.id }),
        email: application.contactEmail,
        username: updatedUser.username,
        credentialsSentByEmail: false,
      },
    });
    return;
  }

  // Brand-new partner account: generate unique username + high-entropy temporary password.
  const baseUsername = slugify(application.organizationName) || "partner";
  let username = baseUsername;
  let counter = 1;
  while (await prisma.user.findUnique({ where: { username } })) {
    username = `${baseUsername}-${counter++}`;
  }

  const tempPassword = `Partner-${crypto.randomBytes(8).toString("hex")}!`;
  const passwordHash = await hashPassword(tempPassword);

  const supabaseUid = await syncSupabaseAuthUser(
    application.contactEmail,
    tempPassword,
    application.organizationName,
  );

  const [createdUser, updatedApp] = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        email: application.contactEmail,
        username,
        firstName: application.organizationName,
        lastName: "",
        passwordHash,
        role: "IMPACT_PARTNER",
        isVerified: true,
        bio: application.description.slice(0, 500),
        ...(supabaseUid ? { supabaseUid } : {}),
        partnerProfile: {
          create: {
            organizationName: application.organizationName,
            organizationType: application.organizationType,
            isVerified: true,
            verifiedAt: new Date(),
            verifiedById: admin.id,
          },
        },
      },
      select: userSelect,
    });

    const appRow = await tx.partnerApplication.update({
      where: { id },
      data: {
        status: PartnerApplicationStatus.APPROVED,
        reviewedById: admin.id,
        reviewedAt: new Date(),
      },
    });

    return [u, appRow] as const;
  });

  // Deliver temporary password strictly via welcome email — never echo it in JSON responses.
  void sendPartnerWelcomeEmail(
    application.contactEmail,
    application.organizationName,
    tempPassword,
  );

  res.json({
    success: true,
    message: "Candidature approuvée et compte Impact Partner créé avec succès.",
    data: {
      application: updatedApp,
      user: serializeUser(createdUser, { viewerId: admin.id }),
      email: application.contactEmail,
      username: createdUser.username,
      credentialsSentByEmail: true,
    },
  });
});

partnerApplicationsRouter.patch("/:id/reject", requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw notFound("Candidature introuvable.");

  const admin = currentUser(req);
  const updatedApp = await prisma.partnerApplication.update({
    where: { id },
    data: {
      status: PartnerApplicationStatus.REJECTED,
      reviewedById: admin.id,
      reviewedAt: new Date(),
    },
  });

  res.json({
    success: true,
    message: "Candidature rejetée.",
    data: updatedApp,
  });
});
