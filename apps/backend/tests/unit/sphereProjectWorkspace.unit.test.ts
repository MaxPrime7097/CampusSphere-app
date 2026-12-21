import { describe, expect, it } from "vitest";
import {
  extractLinksFromMessage,
  extractSphereIdFromConversationName,
  normalizeLinkUrl,
} from "../../src/lib/chatLinkExtractor.js";
import { isUploadMimeAllowed, normalizeUploadMime } from "../../src/middleware/upload.js";
import { isPrivateOrReservedIp, parseOpenGraphHtml } from "../../src/services/linkPreview.js";
import { SphereType } from "@prisma/client";
import { computeExpiry, getSphereFeatures } from "../../src/lib/sphereConfig.js";
import { classifyReminderWindow } from "../../src/services/projectReminders.js";
import { detectLinkProvider } from "../../src/routes/spheres/projectHub.routes.js";
import {
  attachMilestoneDates,
  parseDefenseCoachJson,
  parseDeliverableAuditJson,
  parseKickoffPlanJson,
  parseMeetingSummaryJson,
} from "../../src/services/ai/projectCopilot.js";

describe("sphereConfig — aligned features & computeExpiry", () => {
  it("aligns PROJET features with frontend (kanban, tasks, sphera, resources, chat)", () => {
    const f = getSphereFeatures(SphereType.PROJET);
    expect(f.has_kanban).toBe(true);
    expect(f.has_tasks).toBe(true);
    expect(f.has_sphera).toBe(true);
    expect(f.has_resources).toBe(true);
    expect(f.has_chat).toBe(true);
    expect(f.has_events).toBe(false);
  });

  it("aligns COMMUNAUTE features with frontend (announcements, events, resources, chat)", () => {
    const f = getSphereFeatures(SphereType.COMMUNAUTE);
    expect(f.has_announcements).toBe(true);
    expect(f.has_events).toBe(true);
    expect(f.has_resources).toBe(true);
    expect(f.has_feed).toBe(false);
  });

  it("computes expiry for short / medium / long keys sent by CreateSphereModal", () => {
    const base = new Date("2026-01-01T00:00:00.000Z");
    const dayMs = 24 * 60 * 60 * 1000;

    expect(computeExpiry("short", base)?.getTime()).toBe(base.getTime() + 90 * dayMs);
    expect(computeExpiry("medium", base)?.getTime()).toBe(base.getTime() + 180 * dayMs);
    expect(computeExpiry("long", base)?.getTime()).toBe(base.getTime() + 365 * dayMs);
    expect(computeExpiry("permanent", base)).toBeNull();
    expect(computeExpiry("flexible", base)).toBeNull();
  });
});

describe("projectReminders — classifyReminderWindow", () => {
  const now = new Date("2026-06-01T10:00:00.000Z");
  const h = 60 * 60 * 1000;

  it("detects 24h and 48h reminder windows accurately", () => {
    expect(classifyReminderWindow(new Date(now.getTime() + 24 * h), now)).toBe("24h");
    expect(classifyReminderWindow(new Date(now.getTime() + 48 * h), now)).toBe("48h");
    expect(classifyReminderWindow(new Date(now.getTime() + 12 * h), now)).toBeNull();
    expect(classifyReminderWindow(new Date(now.getTime() + 72 * h), now)).toBeNull();
  });
});

describe("projectHub — detectLinkProvider", () => {
  it("recognizes major student collaboration tools", () => {
    expect(detectLinkProvider("https://docs.google.com/document/d/123")).toBe("gdocs");
    expect(detectLinkProvider("https://www.figma.com/file/abc")).toBe("figma");
    expect(detectLinkProvider("https://github.com/org/repo")).toBe("github");
    expect(detectLinkProvider("https://www.overleaf.com/project/xyz")).toBe("overleaf");
    expect(detectLinkProvider("https://www.notion.so/page")).toBe("notion");
    expect(detectLinkProvider("https://www.canva.com/design/1")).toBe("canva");
    expect(detectLinkProvider("https://example.org/paper.pdf")).toBe("other");
  });
});

describe("projectCopilot — structured JSON parsing & 48h safety margin", () => {
  it("parses kickoff JSON and keeps all milestone due dates >= 48h before official deadline", () => {
    const now = new Date("2026-06-01T00:00:00.000Z");
    const deadline = new Date("2026-06-21T00:00:00.000Z");
    const raw = JSON.stringify({
      brief_summary: "Concevoir une application web complète avec rapport et soutenance.",
      expected_format: "Rapport PDF 15p + Slides + Repo GitHub",
      evaluation_criteria: ["Qualité technique", "Clarté du rapport"],
      suggested_roles: ["Coordinateur", "Dev", "Rédaction"],
      milestones: [
        { title: "Recherche & Architecture", description: "Valider le plan", days_before_deadline: 14 },
        { title: "Relecture finale", description: "Relire avant dépôt", days_before_deadline: 2 },
      ],
      tasks: [
        { title: "Rédiger le cahier des charges", description: "", priority: "high", milestone_index: 0, suggested_role: "Coordinateur" },
      ],
    });

    const parsed = parseKickoffPlanJson(raw);
    const dated = attachMilestoneDates(parsed, deadline.toISOString(), now);
    const latestSafeMs = deadline.getTime() - 48 * 60 * 60 * 1000;

    for (const ms of dated.milestones) {
      expect(ms.due_date).toBeTruthy();
      expect(new Date(ms.due_date!).getTime()).toBeLessThanOrEqual(latestSafeMs);
    }
  });

  it("validates deliverable audit, defense coach, and meeting summary payloads", () => {
    const audit = parseDeliverableAuditJson(
      JSON.stringify({
        conformity_score: 82,
        executive_summary: "Bon rapport dans l'ensemble, manque la bibliographie normalisée.",
        strengths: ["Problématique claire"],
        missing_or_weak_points: [
          {
            criterion: "Bibliographie",
            severity: "high",
            explanation: "Aucune référence APA",
            suggested_fix_task: "Formater la bibliographie en APA",
          },
        ],
        coherence_and_form_notes: ["Uniformiser les titres"],
      }),
    );
    expect(audit.conformity_score).toBe(82);
    expect(audit.missing_or_weak_points).toHaveLength(1);

    const coach = parseDefenseCoachJson(
      JSON.stringify({
        total_duration_minutes: 15,
        opening_hook: "Saviez-vous que 70% des retards de projets étudiants viennent du cadrage ?",
        speaking_plan: [
          { speaker: "Alice", role: "Coordinatrice", section: "Intro", minutes: 5, key_points: ["Contexte"] },
        ],
        jury_questions: [
          {
            category: "technique",
            question: "Pourquoi ce choix de base de données ?",
            strong_answer_outline: "Comparer relationnel vs NoSQL sur nos contraintes.",
            trap_to_avoid: "Dire 'parce qu'on connaissait'",
          },
        ],
      }),
    );
    expect(coach.jury_questions).toHaveLength(1);

    const summary = parseMeetingSummaryJson(
      JSON.stringify({
        title: "Point semaine 2",
        decisions: "Plan validé et répartition faite.",
        action_items: [{ title: "Faire les maquettes", assignee_name: "Léo" }],
      }),
    );
    expect(summary.action_items[0].title).toBe("Faire les maquettes");
  });

  it("extracts sphere id and deduplicated safe links from chat messages", () => {
    expect(extractSphereIdFromConversationName("Projet IA [sphere-42]")).toBe(42);
    expect(extractSphereIdFromConversationName("Discussion privée")).toBeNull();

    const links = extractLinksFromMessage(
      "Maquette accueil : https://www.figma.com/file/abc123/Projet-Campus?node-id=1-2.\n" +
        "Repo : https://github.com/MaxPrime7097/CampusSphere-app/ and duplicate https://www.figma.com/file/abc123/Projet-Campus?node-id=1-2",
    );
    expect(links).toHaveLength(2);
    expect(links[0].provider).toBe("figma");
    expect(links[0].category).toBe("design");
    expect(links[0].title).toBe("Maquette accueil");
    expect(links[0].url).toBe("https://www.figma.com/file/abc123/Projet-Campus?node-id=1-2");
    expect(links[1].provider).toBe("github");
    expect(links[1].category).toBe("code");
    expect(links[1].title).toBe("Repo");
    expect(normalizeLinkUrl("https://github.com/A/B/")).toBe("https://github.com/A/B");
  });

  it("allows voice audio uploads (with codec parameters) in chatAttachment uploads", () => {
    expect(normalizeUploadMime("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(isUploadMimeAllowed("chatAttachment", "audio/webm;codecs=opus", "vocal_123.webm")).toBe(true);
    expect(isUploadMimeAllowed("chatAttachment", "audio/ogg;codecs=opus", "vocal_123.ogg")).toBe(true);
    expect(isUploadMimeAllowed("chatAttachment", "audio/mp4", "vocal_123.m4a")).toBe(true);
    expect(isUploadMimeAllowed("chatAttachment", "application/octet-stream", "vocal_123.webm")).toBe(true);
    expect(isUploadMimeAllowed("chatAttachment", "text/html", "evil.html")).toBe(false);
    expect(isUploadMimeAllowed("avatar", "audio/webm", "vocal.webm")).toBe(false);
  });

  it("parses OpenGraph link previews safely and blocks private SSRF IPs", () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("10.0.0.5")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.10")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);

    const html = `
      <html>
        <head>
          <title>Fallback Title</title>
          <meta property="og:title" content="Maquette &amp; Design System" />
          <meta property="og:description" content="Prototype complet du projet" />
          <meta property="og:image" content="/cover.png" />
          <meta property="og:site_name" content="Figma" />
        </head>
      </html>
    `;
    const parsed = parseOpenGraphHtml(html, "https://www.figma.com/file/abc/demo");
    expect(parsed.title).toBe("Maquette & Design System");
    expect(parsed.description).toBe("Prototype complet du projet");
    expect(parsed.image).toBe("https://www.figma.com/cover.png");
    expect(parsed.site_name).toBe("Figma");
    expect(parsed.provider).toBe("figma");
  });
});
