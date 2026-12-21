/**
 * Format compatibility & deep-link builders for Campus → Sphera resource handoff.
 * Extension list mirrors `apps/backend/src/services/extraction.ts`.
 */

export const SPHERA_SUPPORTED_EXTENSIONS = [
  ".pdf",
  ".docx",
  ".txt",
  ".md",
  ".markdown",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
] as const;

const MIME_OR_TYPE_TO_EXT: Record<string, string> = {
  "application/pdf": ".pdf",
  pdf: ".pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  docx: ".docx",
  "text/plain": ".txt",
  txt: ".txt",
  "text/markdown": ".md",
  "text/x-markdown": ".md",
  md: ".md",
  markdown: ".md",
  "image/png": ".png",
  png: ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  jpg: ".jpg",
  jpeg: ".jpeg",
  "image/webp": ".webp",
  webp: ".webp",
};

function getExtensionFromPath(value?: string | null): string {
  if (!value) return "";
  const cleaned = value.split("?")[0].split("#")[0].trim().toLowerCase();
  const segment = cleaned.split("/").pop() || "";
  const dot = segment.lastIndexOf(".");
  if (dot <= 0 || dot === segment.length - 1) return "";
  return segment.slice(dot);
}

export interface SpheraCandidateResource {
  title?: string | null;
  type?: string | null;
  category?: string | null;
  resource_type?: string | null;
  fileType?: string | null;
  file_type?: string | null;
  fileUrl?: string | null;
  file_url?: string | null;
  file?: string | null;
  isFolder?: boolean;
  is_folder?: boolean;
}

export function resolveResourceExtension(resource?: SpheraCandidateResource | null): string {
  if (!resource) return "";
  const urlExt =
    getExtensionFromPath(resource.fileUrl) ||
    getExtensionFromPath(resource.file_url) ||
    getExtensionFromPath(resource.file);
  if (urlExt) return urlExt;

  const titleExt = getExtensionFromPath(resource.title);
  if (titleExt) return titleExt;

  const rawType = (resource.fileType || resource.file_type || "")
    .trim()
    .toLowerCase()
    .replace(/^\./, "");
  if (rawType && MIME_OR_TYPE_TO_EXT[rawType]) {
    return MIME_OR_TYPE_TO_EXT[rawType];
  }
  return "";
}

/**
 * Returns true if the Campus resource or SphereFile can be extracted by Sphera.
 * Folders and unsupported binary formats (ZIP, video, audio, PPTX, DOC) return false.
 */
export function isSpheraSupportedResource(resource?: SpheraCandidateResource | null): boolean {
  if (!resource) return false;
  if (resource.isFolder || resource.is_folder) return false;

  const ext = resolveResourceExtension(resource);
  if (!ext) {
    // If metadata is incomplete (e.g. a lightweight card without fileUrl or fileType),
    // allow opening the launcher so the backend `/resource-context/` performs the authoritative check.
    const hasFileHint = Boolean(resource.fileUrl || resource.file_url || resource.file || resource.fileType || resource.file_type);
    return !hasFileHint;
  }

  return (SPHERA_SUPPORTED_EXTENSIONS as readonly string[]).includes(ext);
}

export function isExamResource(resource?: SpheraCandidateResource | null): boolean {
  if (!resource) return false;
  const raw = String(resource.type || resource.resource_type || resource.category || "")
    .trim()
    .toLowerCase();
  return raw === "exams" || raw === "exam" || raw === "annales" || raw === "annale" || raw === "examen";
}

export type SpheraHandoffIntent =
  | "workspace"
  | "tool"
  | "annale_workspace"
  | "annale_correct"
  | "live";

export type SpheraStudyTool = "fiche" | "quiz" | "flashcards" | "mindmap" | "audio";

export function buildSpheraOpenResourceUrl(params: {
  resourceId?: string | number;
  sphereFileId?: string | number;
  intent: SpheraHandoffIntent;
  tool?: SpheraStudyTool;
  mode?: "complete" | "rapide";
  title?: string;
}): string {
  const qs = new URLSearchParams();
  if (params.resourceId !== undefined) qs.set("resource_id", String(params.resourceId));
  if (params.sphereFileId !== undefined) qs.set("sphere_file_id", String(params.sphereFileId));
  qs.set("intent", params.intent);
  if (params.tool) qs.set("tool", params.tool);
  if (params.mode) qs.set("mode", params.mode);
  if (params.title) qs.set("title", params.title.slice(0, 120));
  return `/sphera/open-resource?${qs.toString()}`;
}

export function buildSpheraSessionUrl(kind: "session" | "annale", id: number | string): string {
  const safeId = encodeURIComponent(String(id));
  return kind === "annale" ? `/sphera/annales/${safeId}` : `/sphera/sessions/${safeId}`;
}
