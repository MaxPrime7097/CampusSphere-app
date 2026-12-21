/**
 * Transactional email — API_CONTRACT §4.
 *
 * **Django never sent a single one of these.** `EmailNotificationService` rendered
 * `emails/<type>.html` through `render_to_string`, with a fallback to
 * `emails/default_notification.html` — and no `templates/emails/` directory exists
 * anywhere in the tree. Every call raised `TemplateDoesNotExist`, the fallback
 * raised it again, and the outer `except` swallowed it into a log line. The
 * templates are replaced here by inline builders, which cannot go missing.
 *
 * Delivery is **off unless SMTP credentials are configured**. Django's defaults
 * were the literal placeholders `your-email@gmail.com` / `your-app-password`, so
 * nothing was configured to begin with; starting to email real people as a side
 * effect of a backend migration is not a decision this code should make silently.
 * Set EMAIL_HOST_USER and EMAIL_HOST_PASSWORD to turn it on.
 *
 * Sending is best-effort and never blocks a response: callers use `void`, and every
 * failure is logged rather than raised.
 */

import type { NotificationType } from "@prisma/client";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { resolveCampusNotificationUrl } from "./push.js";

/**
 * Django shipped the literal placeholders `your-email@gmail.com` and
 * `your-app-password` as defaults. If either was copied into the Render dashboard
 * verbatim, treating it as configuration would mean every send fails against
 * Gmail — so the placeholders count as "unconfigured".
 */
const PLACEHOLDERS = new Set(["your-email@gmail.com", "your-app-password"]);

export const resendEnabled = Boolean(env.email.resendApiKey);

export const smtpEnabled =
  Boolean(env.email.user && env.email.password) &&
  !PLACEHOLDERS.has(env.email.user) &&
  !PLACEHOLDERS.has(env.email.password);

export const emailEnabled = resendEnabled || smtpEnabled;

let transporter: Transporter | null = null;

function getTransport(): Transporter | null {
  if (!smtpEnabled) return null;
  transporter ??= nodemailer.createTransport({
    host: env.email.host,
    port: env.email.port,
    // 587 is STARTTLS: connect in clear, upgrade. Only 465 is implicit TLS.
    secure: env.email.port === 465,
    auth: { user: env.email.user, pass: env.email.password },
    // Force IPv4 to prevent ENETUNREACH in containerized hosting without IPv6 routing
    family: 4,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  } as any);
  return transporter;
}

interface Mail {
  to: string;
  subject: string;
  html: string;
  brand?: "campus" | "sphera";
}

/** Strip tags for the text/plain alternative, as Django's strip_tags did. */
function toText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h1|h2|h3|div|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function resolveFromAddress(brand: "campus" | "sphera" = "campus"): string {
  const configured = env.email.resendFrom || env.email.from;
  const emailMatch = configured.match(/<([^>]+)>/);
  const rawAddr = (emailMatch?.[1] || configured).trim();
  if (!rawAddr.includes("@")) {
    return brand === "sphera"
      ? "Sphera by CampusSphere <no-reply@campussphere.app>"
      : "CampusSphere <no-reply@campussphere.app>";
  }
  return brand === "sphera"
    ? `Sphera by CampusSphere <${rawAddr}>`
    : `CampusSphere <${rawAddr}>`;
}

function getCampusBaseUrl(): string {
  const candidate = (env.frontendUrl || "").trim().replace(/\/$/, "");
  if (!candidate || (env.isProduction && candidate.includes("localhost"))) {
    return "https://campussphere.app";
  }
  return candidate;
}

async function sendViaResend(mail: Mail): Promise<boolean> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.email.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: resolveFromAddress(mail.brand ?? "campus"),
        to: [mail.to],
        subject: mail.subject,
        html: mail.html,
        text: toText(mail.html),
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[email][resend] HTTP ${res.status} for "${mail.subject}" -> ${mail.to}: ${body}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error(`[email][resend] failed to send "${mail.subject}" to ${mail.to}:`, error);
    return false;
  }
}

async function send(mail: Mail): Promise<boolean> {
  if (resendEnabled) {
    return sendViaResend(mail);
  }

  const transport = getTransport();
  if (!transport) {
    console.log(`[email] skipped (no RESEND_API_KEY or SMTP credentials configured): "${mail.subject}" -> ${mail.to}`);
    return false;
  }

  try {
    await transport.sendMail({
      from: resolveFromAddress(mail.brand ?? "campus"),
      to: mail.to,
      subject: mail.subject,
      text: toText(mail.html),
      html: mail.html,
    });
    return true;
  } catch (error) {
    console.error(`[email] failed to send "${mail.subject}" to ${mail.to}:`, error);
    return false;
  }
}

// ── Templates ───────────────────────────────────────────────────────────────

const BRAND = "CampusSphere";

function layout(heading: string, body: string, action?: { label: string; url: string }): string {
  const campusBase = getCampusBaseUrl();
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#ff9800;color:#ffffff;font-weight:700;padding:12px 22px;border-radius:10px;text-decoration:none;display:inline-block">${escapeHtml(action.label)}</a></p>`
    : "";

  return `<!doctype html><html><body style="margin:0;padding:24px;background:#09090b;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;padding:32px">
    <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#f57c00;margin-bottom:8px">${BRAND} · Ton espace étudiant</div>
    <h1 style="margin:0 0 16px;font-size:21px;color:#09090b">${escapeHtml(heading)}</h1>
    <div style="font-size:15px;line-height:1.6;color:#3f3f46">${body}</div>
    ${button}
    <hr style="border:none;border-top:1px solid #e4e4e7;margin:28px 0">
    <p style="font-size:12px;color:#71717a;margin:0">
      ${BRAND} · <a href="${escapeHtml(campusBase)}/settings" style="color:#f57c00">Gérer mes notifications</a>
    </p>
  </div></body></html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Subject line per notification type. Ported from Django's `_prepare_email_content`
 * chain, including the emoji, minus the branch that referenced missing templates.
 */
function subjectFor(type: NotificationType, title: string, data: Record<string, unknown>): string {
  const senderName = String(data.sender_name ?? data.user_name ?? "Quelqu'un");
  switch (type) {
    case "POST_LIKE": return `🎉 ${senderName} a aimé votre publication`;
    case "POST_COMMENT": return `💬 Nouveau commentaire de ${senderName}`;
    case "COMMENT_REPLY": return `💬 ${senderName} a répondu à votre commentaire`;
    case "MENTION_POST":
    case "MENTION_COMMENT": return `📣 ${senderName} vous a mentionné sur CampusSphere`;
    case "SPHERE_INVITATION": return `🌐 Invitation à rejoindre ${String(data.sphere_name ?? "une sphère")}`;
    case "SPHERE_JOIN_REQUEST": return `🌐 Nouvelle demande d'adhésion à votre sphère`;
    case "SPHERE_ANNOUNCEMENT": return `📢 Annonce dans ${String(data.sphere_name ?? "votre sphère")}`;
    case "TASK_ASSIGNED": return `✅ Nouvelle tâche assignée : ${String(data.task_title ?? "Tâche")}`;
    case "TASK_COMPLETED": return `🎯 Tâche terminée : ${String(data.task_title ?? "Tâche")}`;
    case "TASK_DEADLINE_REMINDER":
    case "MILESTONE_REMINDER": return `⏰ Rappel d'échéance sur CampusSphere`;
    case "RESOURCE_SHARED": return `📚 Nouvelle ressource partagée sur CampusSphere`;
    case "NEW_EVENT":
    case "EVENT_REMINDER": return `📅 ${title}`;
    case "CONNECTION_REQUEST": return `🤝 ${senderName} souhaite se connecter avec vous`;
    case "CONNECTION_ACCEPTED": return `🤝 ${senderName} a accepté votre connexion`;
    case "MESSAGE": return `💬 Nouveau message de ${senderName}`;
    case "VERIFICATION_STATUS": return `🎓 ${title}`;
    default: return title;
  }
}

function emailAllowed(
  type: NotificationType,
  settings: {
    emailPostLikes: boolean;
    emailPostComments: boolean;
    emailSphereInvitations: boolean;
    emailTaskAssignments: boolean;
    emailMessages: boolean;
    systemUpdates: boolean;
  },
): boolean {
  switch (type) {
    case "POST_LIKE": return settings.emailPostLikes;
    case "POST_COMMENT":
    case "COMMENT_REPLY":
    case "MENTION_POST":
    case "MENTION_COMMENT": return settings.emailPostComments;
    case "SPHERE_INVITATION":
    case "SPHERE_JOIN_REQUEST":
    case "SPHERE_ANNOUNCEMENT": return settings.emailSphereInvitations;
    case "TASK_ASSIGNED":
    case "TASK_COMPLETED":
    case "TASK_BLOCKED":
    case "TASK_DEADLINE_REMINDER":
    case "MILESTONE_REMINDER": return settings.emailTaskAssignments;
    case "CONNECTION_REQUEST":
    case "CONNECTION_ACCEPTED":
    case "MESSAGE": return settings.emailMessages;
    case "RESOURCE_SHARED":
    case "NEW_EVENT":
    case "EVENT_REMINDER":
    case "VERIFICATION_STATUS":
    case "SYSTEM": return settings.systemUpdates;
    default: return false;
  }
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Email a notification to its recipient, subject to their settings.
 *
 * Resolves to false — never rejects — when the user opted out, has no address, or
 * SMTP is unconfigured.
 */
export async function sendNotificationEmail(notificationId: number): Promise<boolean> {
  const notification = await prisma.notification.findUnique({
    where: { id: notificationId },
    include: {
      recipient: {
        select: { email: true, firstName: true, notificationSetting: true },
      },
    },
  });
  if (!notification?.recipient.email) return false;

  // Django created default settings on the fly here; the same default set is used
  // rather than writing a row as a side effect of sending mail.
  const settings = notification.recipient.notificationSetting ?? {
    emailPostLikes: true,
    emailPostComments: true,
    emailSphereInvitations: true,
    emailTaskAssignments: true,
    emailMessages: true,
    systemUpdates: true,
  };
  if (!emailAllowed(notification.type, settings)) return false;

  const data = (notification.data ?? {}) as Record<string, unknown>;
  const isSpheraNotif =
    String(data.kind ?? "").startsWith("sphera_") ||
    String(data.app ?? "").toLowerCase() === "sphera";

  if (isSpheraNotif) {
    const rawPath = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/app";
    const targetUrl = `${env.spheraUrl.replace(/\/$/, "")}${rawPath}`;
    return send({
      brand: "sphera",
      to: notification.recipient.email,
      subject: notification.title.toLowerCase().includes("sphera")
        ? notification.title
        : `Sphera · ${notification.title}`,
      html: spheraLayout(notification.title, `<p>${escapeHtml(notification.message)}</p>`, {
        label: "Ouvrir Sphera",
        url: targetUrl,
      }),
    });
  }

  const campusPath = resolveCampusNotificationUrl(notification.type, data);
  const campusTargetUrl = `${getCampusBaseUrl()}${campusPath}`;
  return send({
    brand: "campus",
    to: notification.recipient.email,
    subject: subjectFor(notification.type, notification.title, data),
    html: layout(notification.title, `<p>${escapeHtml(notification.message)}</p>`, {
      label: "Voir sur CampusSphere",
      url: campusTargetUrl,
    }),
  });
}

export async function sendWelcomeEmail(to: string, firstName: string): Promise<boolean> {
  return send({
    to,
    subject: `🎉 Bienvenue sur ${BRAND}!`,
    html: layout(
      `Bienvenue, ${escapeHtml(firstName)} !`,
      `<p>Votre compte ${BRAND} est prêt. Rejoignez des sphères, partagez des ressources et travaillez avec votre campus.</p>`,
      { label: "Commencer", url: env.frontendUrl },
    ),
  });
}

export async function sendPasswordResetEmail(to: string, resetLink: string): Promise<boolean> {
  return send({
    to,
    subject: `🔐 Réinitialisation de votre mot de passe ${BRAND}`,
    html: layout(
      "Réinitialisation du mot de passe",
      "<p>Cliquez sur le bouton ci-dessous pour choisir un nouveau mot de passe. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p>",
      { label: "Réinitialiser", url: resetLink },
    ),
  });
}

export async function sendPartnerWelcomeEmail(
  to: string,
  organizationName: string,
  temporaryPassword?: string,
): Promise<boolean> {
  const loginUrl = `${env.frontendUrl}/login`;
  const credsHtml = temporaryPassword
    ? `<div style="background:#f3f4f6;padding:16px;border-radius:8px;margin:20px 0;font-family:monospace">
        <strong>Identifiants de connexion :</strong><br>
        Identifiant / Email : <b>${escapeHtml(to)}</b><br>
        Mot de passe provisoire : <b>${escapeHtml(temporaryPassword)}</b>
      </div>
      <p style="color:#6b7280;font-size:13px">Nous vous invitons à changer votre mot de passe dans les paramètres de votre compte dès votre première connexion.</p>`
    : "";

  const body = `
    <p>Bonjour,</p>
    <p>Nous avons le plaisir de vous annoncer que la candidature de <strong>${escapeHtml(organizationName)}</strong> pour rejoindre le programme <strong>Impact Partners</strong> de CampusSphere a été validée avec succès !</p>
    <p>Votre page Impact Partner officielle est maintenant en ligne. Vous pouvez y publier vos offres et opportunités, organiser vos événements et créer vos Sphères officielles pour interagir avec l'ensemble des Spherians.</p>
    ${credsHtml}
    <p>Toute l'équipe CampusSphere vous souhaite la bienvenue !</p>
  `;

  return send({
    to,
    subject: `🚀 Bienvenue sur CampusSphere — Activation de votre profil Impact Partner`,
    html: layout(`Bienvenue sur CampusSphere, ${organizationName} !`, body, {
      label: "Accéder à mon espace Impact Partner",
      url: loginUrl,
    }),
  });
}

export async function sendRevisionReminderEmail(params: {
  to: string;
  firstName: string;
  subjectLine: string;
  heading: string;
  intro: string;
  tasks: Array<{ subjectName: string; label: string; estimatedMinutes: number }>;
  upcomingExams: Array<{ name: string; daysUntilExam: number }>;
}): Promise<boolean> {
  const spheraUrl = `${env.spheraUrl.replace(/\/$/, "")}/plan`;
  const examsHtml =
    params.upcomingExams.length > 0
      ? `<div style="background:#fffbeb;border:1px solid #fde68a;border-left:4px solid #d97706;border-radius:8px;padding:12px 14px;margin:16px 0">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:#92400e;margin-bottom:6px">Examens qui approchent</div>
          <ul style="margin:0;padding-left:18px;font-size:14px;color:#78350f">
            ${params.upcomingExams
              .map(
                (e) =>
                  `<li><strong>${escapeHtml(e.name)}</strong> — ${
                    e.daysUntilExam === 0
                      ? "C'est aujourd'hui, bon courage !"
                      : e.daysUntilExam === 1
                        ? "Demain (J-1)"
                        : `dans ${e.daysUntilExam} jours (J-${e.daysUntilExam})`
                  }</li>`,
              )
              .join("")}
          </ul>
        </div>`
      : "";

  const tasksHtml =
    params.tasks.length > 0
      ? `<div style="background:#f0fdf4;border:1px solid #bbf7d0;border-left:4px solid #10b981;border-radius:8px;padding:12px 14px;margin:16px 0">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;color:#047857;margin-bottom:6px">Ton programme du jour</div>
          <ul style="margin:0;padding-left:18px;font-size:14px;color:#064e3b">
            ${params.tasks
              .map(
                (t) =>
                  `<li style="margin-bottom:4px"><strong>${escapeHtml(t.subjectName)}</strong> : ${escapeHtml(t.label)} <span style="color:#6b7280;font-size:12px">(~${t.estimatedMinutes} min)</span></li>`,
              )
              .join("")}
          </ul>
        </div>`
      : "";

  const body = `
    <p>Bonjour ${escapeHtml(params.firstName || "Spherian")},</p>
    <p>${escapeHtml(params.intro)}</p>
    ${examsHtml}
    ${tasksHtml}
    <p style="font-size:13px;color:#6b7280">Pas de pression : tu peux rééquilibrer ton plan en 1 clic si ta journée change.</p>
  `;

  return send({
    brand: "sphera",
    to: params.to,
    subject: params.subjectLine,
    html: spheraLayout(params.heading, body, {
      label: "Ouvrir mon plan du jour",
      url: spheraUrl,
    }),
  });
}

function spheraLayout(heading: string, body: string, action?: { label: string; url: string }): string {
  const spheraBase = env.spheraUrl.replace(/\/$/, "");
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#22c55e;color:#090c0a;font-weight:700;padding:12px 22px;border-radius:10px;text-decoration:none;display:inline-block">${escapeHtml(action.label)}</a></p>`
    : "";

  return `<!doctype html><html><body style="margin:0;padding:24px;background:#0d0e10;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;padding:32px">
    <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#16a34a;margin-bottom:8px">Sphera · Compagnon de révision</div>
    <h1 style="margin:0 0 16px;font-size:21px;color:#0f172a">${escapeHtml(heading)}</h1>
    <div style="font-size:15px;line-height:1.6;color:#334155">${body}</div>
    ${button}
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0">
    <p style="font-size:12px;color:#64748b;margin:0">
      Sphera by CampusSphere · <a href="${escapeHtml(spheraBase)}/app" style="color:#16a34a">Gérer mes notifications dans Paramètres</a>
    </p>
  </div></body></html>`;
}

export async function sendSpheraActivationEmail(params: {
  to: string;
  firstName: string;
}): Promise<boolean> {
  const createUrl = `${env.spheraUrl.replace(/\/$/, "")}/create`;
  const body = `
    <p>Salut ${escapeHtml(params.firstName || "Spherian")} 👋</p>
    <p>Ton espace <strong>Sphera</strong> est prêt, et tes <strong>10 générations gratuites de la semaine</strong> t'attendent.</p>
    <p>Importe un PDF, un document Word ou même une simple photo de ton cahier : en moins d'une minute, Sphera te génère une fiche claire, des flashcards, un quiz d'entraînement et un cours en audio.</p>
  `;
  return send({
    brand: "sphera",
    to: params.to,
    subject: "✨ Importe ton premier cours sur Sphera (30 secondes)",
    html: spheraLayout("Prêt à tester Sphera sur un vrai cours ?", body, {
      label: "Importer mon premier cours",
      url: createUrl,
    }),
  });
}

export async function sendSpheraWeeklyQuotaEmail(params: {
  to: string;
  firstName: string;
}): Promise<boolean> {
  const appUrl = `${env.spheraUrl.replace(/\/$/, "")}/app`;
  const body = `
    <p>Bonjour ${escapeHtml(params.firstName || "Spherian")},</p>
    <p>Bonne semaine ! Ton compteur gratuit vient d'être rechargé : tu disposes à nouveau de <strong>10 générations offertes</strong> cette semaine sur Sphera (fiches, corrigés d'annales, quiz, flashcards et podcasts audio).</p>
    <p>Prends 5 minutes aujourd'hui pour préparer ton prochain contrôle ou examen.</p>
  `;
  return send({
    brand: "sphera",
    to: params.to,
    subject: "⚡ Tes 10 générations gratuites Sphera sont rechargées",
    html: spheraLayout("Nouvelle semaine, 10 générations offertes !", body, {
      label: "Ouvrir Sphera",
      url: appUrl,
    }),
  });
}

export async function sendSpheraAlertEmail(params: {
  to: string;
  firstName: string;
  subject: string;
  heading: string;
  message: string;
  ctaLabel?: string;
  path?: string;
}): Promise<boolean> {
  const targetPath = params.path?.startsWith("/") ? params.path : "/app";
  const url = `${env.spheraUrl.replace(/\/$/, "")}${targetPath}`;
  const body = `
    <p>Bonjour ${escapeHtml(params.firstName || "Spherian")},</p>
    <p>${escapeHtml(params.message)}</p>
  `;
  return send({
    brand: "sphera",
    to: params.to,
    subject: params.subject,
    html: spheraLayout(params.heading, body, {
      label: params.ctaLabel || "Ouvrir Sphera",
      url,
    }),
  });
}
