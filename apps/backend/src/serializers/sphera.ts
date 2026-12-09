/**
 * Sphera session serialisation — API_CONTRACT §2 `<StudySession>` / `<AnnaleSession>`.
 *
 * List serializers (`serializeStudySessionListItem`, `serializeAnnaleSessionListItem`)
 * omit `extracted_text` and expose `has_qa` instead so list payloads stay compact,
 * while single-session detail serializers (`serializeStudySession`, `serializeAnnaleSession`)
 * return `extracted_text` for the Sphera workspace text viewer and chapter detection.
 */

import type { AnnaleSession, Resource, SphereFile, StudySession } from "@prisma/client";

type ResourceRef = Pick<Resource, "id" | "title" | "fileUrl"> | null;
type SphereRef = { id: number; name: string } | null;
type SphereFileRef = Pick<SphereFile, "id" | "title" | "fileUrl"> | null;
type SubjectRef = { id: number; name: string; color: string; examDate: string | null } | null;

type OwnerRef = {
  id?: number;
  username: string;
  firstName?: string | null;
  lastName?: string | null;
  avatar?: string | null;
};

export type SerializableStudySession = StudySession & {
  owner: OwnerRef;
  resource: ResourceRef;
  sphereFile: SphereFileRef;
  sharedSphere: SphereRef;
  subject?: SubjectRef;
};

export type SerializableAnnaleSession = AnnaleSession & {
  owner: OwnerRef;
  resource: ResourceRef;
  coursResource: ResourceRef;
  sharedSphere: SphereRef;
  subject?: SubjectRef;
};

function serializeOwnerInfo(owner: OwnerRef, fallbackId: number) {
  const fullName = `${owner.firstName ?? ""} ${owner.lastName ?? ""}`.trim() || owner.username;
  return {
    id: owner.id ?? fallbackId,
    username: owner.username,
    name: fullName,
    avatar: owner.avatar ?? null,
  };
}

export const studySessionListInclude = {
  owner: { select: { id: true, username: true, firstName: true, lastName: true, avatar: true } },
  resource: { select: { id: true, title: true, fileUrl: true } },
  sphereFile: { select: { id: true, title: true, fileUrl: true } },
  sharedSphere: { select: { id: true, name: true } },
  subject: { select: { id: true, name: true, color: true, examDate: true } },
};

export const studySessionInclude = {
  ...studySessionListInclude,
  artefacts: { orderBy: { createdAt: "desc" as const } },
  chatThreads: {
    include: {
      messages: { orderBy: { createdAt: "asc" as const } },
    },
    orderBy: { createdAt: "desc" as const },
  },
};

export const annaleSessionInclude = {
  owner: { select: { id: true, username: true, firstName: true, lastName: true, avatar: true } },
  resource: { select: { id: true, title: true, fileUrl: true } },
  coursResource: { select: { id: true, title: true, fileUrl: true } },
  sharedSphere: { select: { id: true, name: true } },
  subject: { select: { id: true, name: true, color: true, examDate: true } },
};

/**
 * Title of the first generated tool, for list rows.
 *
 * Iterates `tool_types` rather than `Object.keys(content)` so the preview is
 * deterministic — JSON key order is stable in practice but is not a guarantee, and
 * a session's first *requested* tool is the meaningful one.
 */
function contentPreview(content: unknown, toolTypes: string[]): string {
  if (typeof content !== "object" || content === null) return "";
  const record = content as Record<string, unknown>;

  const keys = [...toolTypes.map((t) => t.toLowerCase()), ...Object.keys(record)];
  for (const key of keys) {
    const tool = record[key];
    if (typeof tool === "object" && tool !== null && "titre" in tool) {
      const titre = (tool as { titre?: unknown }).titre;
      if (typeof titre === "string") return titre;
    }
  }
  return "";
}

const lowerTools = (session: StudySession): string[] => session.toolTypes.map((t) => t.toLowerCase());

/** Full study session, including generated content and Q&A history. */
export function serializeStudySession(session: SerializableStudySession): Record<string, unknown> {
  return {
    id: session.id,
    owner: session.ownerId,
    owner_username: session.owner.username,
    owner_info: serializeOwnerInfo(session.owner, session.ownerId),
    resource: session.resourceId,
    resource_title: session.resource?.title ?? session.sourceFilename ?? "",
    resource_file_url: session.resource?.fileUrl ?? session.sphereFile?.fileUrl ?? null,
    // Distinct from `resource`: the two id spaces are independent. Conflating them
    // is exactly the bug this field exists to fix (FE-02).
    sphere_file: session.sphereFileId,
    source_filename: session.sourceFilename,
    tool_types: lowerTools(session),
    content: session.content ?? {},
    fiche_content: (session as any).ficheContent ?? null,
    page_count: (session as any).pageCount ?? 1,
    artefacts: (session as any).artefacts ?? [],
    chat_threads: (session as any).chatThreads ?? [],
    qa_history: session.qaHistory ?? [],
    has_qa: Boolean(session.extractedText),
    extracted_text: session.extractedText ?? "",
    is_shared: session.isShared,
    shared_in_sphere: session.sharedSphereId,
    sphere_name: session.sharedSphere?.name ?? null,
    subject_id: session.subjectId ?? null,
    subject: session.subject
      ? {
          id: session.subject.id,
          name: session.subject.name,
          color: session.subject.color,
          exam_date: session.subject.examDate,
        }
      : null,
    created_at: session.createdAt.toISOString(),
    updated_at: session.updatedAt.toISOString(),
  };
}

/** List row: drops `content` and `qa_history`, adds `content_preview`. */
export function serializeStudySessionListItem(session: SerializableStudySession): Record<string, unknown> {
  return {
    id: session.id,
    owner: session.ownerId,
    owner_username: session.owner.username,
    owner_info: serializeOwnerInfo(session.owner, session.ownerId),
    resource: session.resourceId,
    resource_title: session.resource?.title ?? session.sphereFile?.title ?? session.sourceFilename ?? "Document personnel",
    sphere_file: session.sphereFileId,
    source_filename: session.sourceFilename,
    tool_types: lowerTools(session),
    content_preview: contentPreview(session.content, lowerTools(session)),
    has_qa: Boolean(session.extractedText),
    is_shared: session.isShared,
    shared_in_sphere: session.sharedSphereId,
    sphere_name: session.sharedSphere?.name ?? null,
    subject_id: session.subjectId ?? null,
    subject: session.subject
      ? {
          id: session.subject.id,
          name: session.subject.name,
          color: session.subject.color,
          exam_date: session.subject.examDate,
        }
      : null,
    created_at: session.createdAt.toISOString(),
  };
}

export function serializeAnnaleSession(session: SerializableAnnaleSession): Record<string, unknown> {
  return {
    id: session.id,
    owner: session.ownerId,
    owner_username: session.owner.username,
    mode: session.mode.toLowerCase(),
    source_filename: session.sourceFilename,
    resource: session.resourceId,
    source_title: session.resource?.title ?? session.sourceFilename ?? "Annale",
    resource_file_url: session.resource?.fileUrl ?? null,
    cours_resource: session.coursResourceId,
    cours_title: session.coursResource?.title ?? null,
    content: session.content ?? {},
    qa_history: session.qaHistory ?? [],
    has_qa: Boolean(session.extractedText),
    extracted_text: session.extractedText ?? "",
    tool_types: ["annale"],
    is_shared: session.isShared,
    shared_in_sphere: session.sharedSphereId,
    sphere_name: session.sharedSphere?.name ?? null,
    subject_id: session.subjectId ?? null,
    subject: session.subject
      ? {
          id: session.subject.id,
          name: session.subject.name,
          color: session.subject.color,
          exam_date: session.subject.examDate,
        }
      : null,
    created_at: session.createdAt.toISOString(),
    updated_at: session.updatedAt.toISOString(),
  };
}

/**
 * Number of corrected questions.
 *
 * **[CHANGE]** Django read `content["corrections"]`, a key the generator has never
 * produced — the annale prompts emit `sections[].questions[]`. Every list row
 * therefore reported 0. Counted properly here.
 */
export function correctionsCount(content: unknown): number {
  if (typeof content !== "object" || content === null) return 0;
  const sections = (content as { sections?: unknown }).sections;
  if (!Array.isArray(sections)) return 0;

  return sections.reduce<number>((total, section) => {
    const questions = (section as { questions?: unknown } | null)?.questions;
    return total + (Array.isArray(questions) ? questions.length : 0);
  }, 0);
}

export function serializeAnnaleSessionListItem(session: SerializableAnnaleSession): Record<string, unknown> {
  return {
    id: session.id,
    owner: session.ownerId,
    owner_username: session.owner.username,
    owner_info: serializeOwnerInfo(session.owner, session.ownerId),
    mode: session.mode.toLowerCase(),
    source_filename: session.sourceFilename,
    resource: session.resourceId,
    source_title: session.resource?.title ?? session.sourceFilename ?? "Annale",
    corrections_count: correctionsCount(session.content),
    is_shared: session.isShared,
    shared_in_sphere: session.sharedSphereId,
    sphere_name: session.sharedSphere?.name ?? null,
    created_at: session.createdAt.toISOString(),
  };
}
