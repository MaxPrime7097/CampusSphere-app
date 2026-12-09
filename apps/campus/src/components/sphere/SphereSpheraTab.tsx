import { useState, useEffect } from "react";
import { FileText, BookOpen, Spinner as Loader2, ArrowRight } from "@phosphor-icons/react";
import { SpheraIcon } from "@/components/ui/sphera-icon";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SpheraResourceLauncher } from "@/sphera/components/SpheraResourceLauncher";
import { isSpheraSupportedResource } from "@/sphera/lib/resourceSupport";
import { getSphereFiles, getSphereStudySessions } from "@/services/api";
import { useNavigate } from "react-router-dom";
import { ProjectCopilotWorkspace } from "./ProjectCopilotWorkspace";

interface SphereSpheraMember {
  id: string;
  userId?: string;
  name: string;
  projectRole?: string;
}

interface SphereSpheraTabProps {
  sphereId: string;
  sphereType?: string;
  members?: SphereSpheraMember[];
  initialBrief?: string;
  initialDeadline?: string | null;
  initialAuditFileId?: number | null;
  onAuditFileConsumed?: () => void;
  onTabChange?: (tab: string) => void;
}

interface SphereFile {
  id: number;
  title: string;
  file_url: string;
  file_type: string;
  file_size: number;
  created_at: string;
}

interface SharedSphereSession {
  id: number;
  resource_title?: string;
  source_filename?: string;
  tool_types?: string[];
  created_at: string;
  owner_info?: {
    id?: number;
    username?: string;
    name?: string;
    avatar?: string | null;
  } | null;
}

export function SphereSpheraTab({
  sphereId,
  sphereType = "cours",
  members = [],
  initialBrief = "",
  initialDeadline = null,
  initialAuditFileId = null,
  onAuditFileConsumed,
  onTabChange,
}: SphereSpheraTabProps) {
  const [files, setFiles] = useState<SphereFile[]>([]);
  const [sharedSessions, setSharedSessions] = useState<SharedSphereSession[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const [studyModal, setStudyModal] = useState<{
    open: boolean;
    sphereFileId?: number;
    resourceTitle?: string;
    fileType?: string;
  }>({ open: false });

  const isProject = sphereType === "projet";

  useEffect(() => {
    setLoading(true);
    Promise.allSettled([
      getSphereFiles(sphereId),
      getSphereStudySessions(sphereId)
    ])
      .then(([filesResult, sessionsResult]) => {
        if (filesResult.status === "fulfilled" && Array.isArray(filesResult.value)) {
          setFiles(filesResult.value);
        } else {
          setFiles([]);
        }

        if (sessionsResult.status === "fulfilled" && sessionsResult.value?.success) {
          setSharedSessions(sessionsResult.value.data || []);
        } else {
          setSharedSessions([]);
        }
      })
      .finally(() => setLoading(false));
  }, [sphereId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const getFileIcon = (fileType: string, fileName: string) => {
    if (fileType.startsWith("image/")) return <FileText className="h-4 w-4 text-blue-500" />;
    if (fileType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf"))
      return <BookOpen className="h-4 w-4 text-red-500" />;
    return <FileText className="h-4 w-4 text-primary" />;
  };

  return (
    <div className="space-y-4">
      {/* En-tête Contextualisé : Cours vs Projet */}
      {isProject ? (
        <ProjectCopilotWorkspace
          sphereId={sphereId}
          files={files}
          members={members}
          initialBrief={initialBrief}
          initialDeadline={initialDeadline}
          initialAuditFileId={initialAuditFileId}
          onAuditFileConsumed={onAuditFileConsumed}
          onTabChange={onTabChange}
        />
      ) : (
        <div className="bg-emerald-500/8 border border-emerald-500/25 rounded-xl p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center flex-shrink-0 text-emerald-600 dark:text-emerald-400">
            <SpheraIcon size="lg" />
          </div>
          <div>
            <p className="font-semibold text-sm">Réviser avec Sphera</p>
            <p className="text-xs text-muted-foreground">
              Choisissez un fichier ci-dessous pour générer fiches, quiz ou flashcards.
            </p>
          </div>
        </div>
      )}

      {/* Fichiers disponibles pour l'IA */}
      {files.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 gap-3 text-center px-4 bg-card border rounded-2xl">
          <div className="h-12 w-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <SpheraIcon size="lg" className="opacity-70" />
          </div>
          <div>
            <p className="font-semibold text-sm text-foreground">
              {isProject ? "Aucun livrable ou sujet déposé" : "Aucune ressource disponible"}
            </p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm leading-relaxed">
              Déposez vos PDF ou documents dans <strong>Fichiers</strong> pour les analyser avec Sphera.
            </p>
          </div>
          {onTabChange && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onTabChange("files")}
              className="text-xs gap-1.5 mt-1"
            >
              Aller aux fichiers <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {isProject ? "Documents analysables" : "Supports de cours"} ({files.length})
            </p>
          </div>
          {files.map((file) => {
            const supported = isSpheraSupportedResource({
              title: file.title,
              fileUrl: file.file_url,
              fileType: file.file_type,
            });
            return (
              <div
                key={file.id}
                className="border rounded-xl bg-card p-3 flex items-center justify-between gap-3 hover:border-emerald-500/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
                    {getFileIcon(file.file_type, file.title)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{file.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {file.file_size > 0 && `${(file.file_size / 1024 / 1024).toFixed(1)} MB · `}
                      {new Date(file.created_at).toLocaleDateString("fr-FR", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </p>
                  </div>
                </div>

                {supported ? (
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white gap-1.5 flex-shrink-0 text-xs px-3 transition-all"
                    onClick={() =>
                      setStudyModal({
                        open: true,
                        sphereFileId: file.id,
                        resourceTitle: file.title,
                        fileType: file.file_type,
                      })
                    }
                  >
                    <SpheraIcon size="sm" />
                    {isProject ? "Analyser" : "Étudier"}
                  </Button>
                ) : (
                  <Badge variant="outline" className="text-[10px] text-muted-foreground shrink-0">
                    Format non supporté
                  </Badge>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Sessions Partagées */}
      {sharedSessions.length > 0 && (
        <div className="pt-6 space-y-4">
          <div className="flex items-center gap-2 px-1 text-emerald-600 dark:text-emerald-400">
            <SpheraIcon size="md" />
            <h3 className="font-bold text-sm text-foreground">Sessions partagées par les membres</h3>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sharedSessions.map((session) => (
              <div
                key={session.id}
                className="group border rounded-xl bg-card p-4 hover:border-emerald-500/40 transition-all cursor-pointer shadow-sm hover:shadow-md"
                onClick={() => navigate(`/sphera/sessions/${session.id}`)}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="h-10 w-10 rounded-lg bg-emerald-500/10 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <BookOpen className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="flex gap-1">
                    {(session.tool_types || []).map((t: string) => (
                      <span key={t} className="px-1.5 py-0.5 rounded-md bg-muted text-[9px] font-bold uppercase tracking-wider">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                
                <h4 className="font-semibold text-sm line-clamp-1 mb-1">
                  {session.resource_title || session.source_filename || "Session d'étude"}
                </h4>
                
                <div className="flex items-center justify-between mt-4">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 rounded-full bg-muted overflow-hidden flex items-center justify-center text-[10px]">
                      {session.owner_info?.avatar ? (
                        <img src={session.owner_info.avatar} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span>{session.owner_info?.name?.[0] || "?"}</span>
                      )}
                    </div>
                    <span className="text-[10px] text-muted-foreground truncate max-w-[80px]">
                      {session.owner_info?.name || "Membre"}
                    </span>
                  </div>
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(session.created_at).toLocaleDateString("fr-FR", { day: 'numeric', month: 'short' })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Sphera Launcher */}
      <SpheraResourceLauncher
        open={studyModal.open}
        onOpenChange={(open) => setStudyModal((prev) => ({ ...prev, open }))}
        sphereFileId={studyModal.sphereFileId}
        resourceTitle={studyModal.resourceTitle || "Document de sphère"}
        fileType={studyModal.fileType}
      />
    </div>
  );
}
