import type { ToolType } from "@cs/types";
import { apiFetch, getAccessToken, unwrapItem } from "./client";

export {
  generateStudyTools,
  generateStudyToolsFromUpload,
  generateFromUpload,
  generateMindmap,
  generateAudioSummary,
  getStudySessions,
  getStudySession,
  deleteStudySession,
  addToolToSession,
  shareStudySession,
  unshareStudySession,
  getSphereStudySessions,
  askStudyQuestion,
  generateAnnale,
  getAnnaleSessions,
  getAnnaleSession,
  deleteAnnaleSession,
  shareAnnaleSession,
  unshareAnnaleSession,
  getSphereAnnaleSessions,
  getGenerationQuota,
} from "@cs/api-client";

export type ApiStudyToolType = ToolType;

export interface SpheraExistingSessionSummary {
  id: number;
  kind: "session" | "annale";
  title: string;
  tool_types: string[];
  artefacts_count: number;
  mode: string | null;
  is_corrected: boolean;
  updated_at: string;
}

export interface SpheraResourceContext {
  source_type: "resource" | "sphere_file";
  id: number;
  title: string;
  resource_type: string | null;
  is_exam: boolean;
  file_type: string;
  extension: string;
  supported: boolean;
  unsupported_reason: string | null;
  quota: {
    used: number;
    remaining: number;
    limit: number;
    resetsOn: string;
  };
  existing_sessions: SpheraExistingSessionSummary[];
}

export async function getSpheraResourceContext(
  params: { resource_id?: string | number; sphere_file_id?: string | number },
  token?: string,
): Promise<SpheraResourceContext | null> {
  const qs = new URLSearchParams();
  if (params.resource_id !== undefined) qs.set("resource_id", String(params.resource_id));
  if (params.sphere_file_id !== undefined) qs.set("sphere_file_id", String(params.sphere_file_id));
  const response = await apiFetch<{ success: boolean; data: SpheraResourceContext }>(
    `api/sphera/resource-context/?${qs.toString()}`,
    {
      token: token || getAccessToken(),
    },
  );
  return unwrapItem<SpheraResourceContext>(response);
}
