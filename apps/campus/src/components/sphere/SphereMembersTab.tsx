import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SealCheck as BadgeCheck,
  Crown,
  DotsThreeVertical as MoreVertical,
  MagnifyingGlass as Search,
  GraduationCap,
  ShieldCheck,
  UsersThree as Users,
  Briefcase,
  Check,
  X,
} from "@phosphor-icons/react";
import { updateSphereMember, updateMySphereProjectRole } from "@/services/api";
import { useToast } from "@/hooks/use-toast";

const PROJECT_ROLE_PRESETS = [
  "Coordinateur",
  "Recherche",
  "Rédaction",
  "Développement",
  "Design / Slides",
  "Relecture",
];

export interface SphereMemberItem {
  id: string;
  userId: string;
  name: string;
  username?: string;
  avatar?: string;
  role: string;
  projectRole?: string;
  isVerified?: boolean;
  isCreator?: boolean;
}

interface SphereMembersTabProps {
  sphereId?: string;
  isProjectSphere?: boolean;
  members: SphereMemberItem[];
  canModerateMembers: boolean;
  currentUserId: string | null;
  onUpdateRole: (memberId: string, currentRole: string) => Promise<void>;
  onRemoveMember: (memberId: string) => Promise<void>;
  onProjectRoleUpdated?: () => Promise<void> | void;
}

export function SphereMembersTab({
  sphereId,
  isProjectSphere = false,
  members,
  canModerateMembers,
  currentUserId,
  onUpdateRole,
  onRemoveMember,
  onProjectRoleUpdated,
}: SphereMembersTabProps) {
  const { t } = useTranslation("spheres");
  const { toast } = useToast();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [roleDraft, setRoleDraft] = useState("");
  const [savingRole, setSavingRole] = useState(false);
  const [optimisticRoles, setOptimisticRoles] = useState<Record<string, string>>({});

  const handleSaveProjectRole = async (m: SphereMemberItem) => {
    if (!sphereId) return;
    const nextRole = roleDraft.trim();
    const prevRole = optimisticRoles[m.id] ?? m.projectRole ?? "";
    setSavingRole(true);
    // 0ms optimistic role badge update
    setOptimisticRoles((prev) => ({ ...prev, [m.id]: nextRole }));
    setEditingMemberId(null);
    try {
      const isSelf = currentUserId && String(m.userId) === String(currentUserId);
      if (isSelf && !canModerateMembers) {
        await updateMySphereProjectRole(sphereId, nextRole);
      } else {
        await updateSphereMember(sphereId, m.id, { project_role: nextRole });
      }
      await onProjectRoleUpdated?.();
      toast({ title: "Rôle projet mis à jour" });
    } catch (e: unknown) {
      setOptimisticRoles((prev) => ({ ...prev, [m.id]: prevRole }));
      toast({ title: "Erreur", description: (e instanceof Error ? e.message : "") || "Mise à jour impossible.", variant: "destructive" });
    } finally {
      setSavingRole(false);
    }
  };

  const filteredMembers = useMemo(() => {
    if (!search.trim()) return members;
    const query = search.toLowerCase();
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(query) ||
        (m.username && m.username.toLowerCase().includes(query))
    );
  }, [members, search]);

  const renderRoleBadge = (m: SphereMemberItem) => {
    if (m.isCreator) {
      return (
        <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-amber-500/50 text-amber-600 dark:text-amber-400 bg-amber-500/10 gap-1 font-semibold">
          <Crown className="h-3 w-3 text-amber-500" /> {t("detail.membership.creator")}
        </Badge>
      );
    }
    if (m.role === "teacher") {
      return (
        <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-indigo-500/50 text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 gap-1 font-semibold">
          <GraduationCap className="h-3 w-3 text-indigo-500" /> {t("detail.membership.teacher")}
        </Badge>
      );
    }
    if (m.role === "admin") {
      return (
        <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-primary/50 text-primary bg-primary/10 gap-1 font-semibold">
          <ShieldCheck className="h-3 w-3 text-primary" /> {t("detail.membership.admin")}
        </Badge>
      );
    }
    return (
      <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">
        {t("detail.membership.member")}
      </span>
    );
  };

  return (
    <div className="space-y-4 mt-4">
      {/* Search & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <h3 className="font-bold text-sm">
              {t("membersTab.title")}
              <span className="ml-1.5 text-xs text-muted-foreground font-normal">
                ({search.trim() ? t("membersTab.outOf", { filtered: filteredMembers.length, total: members.length }) : members.length})
              </span>
            </h3>
          </div>
          {isProjectSphere && (
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Définissez le rôle de chaque membre (coordination, rédaction, dev, relecture) pour clarifier qui fait quoi.
            </p>
          )}
        </div>
        {members.length > 5 && (
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="text"
              placeholder={t("membersTab.searchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-8 text-xs rounded-lg"
            />
          </div>
        )}
      </div>

      {filteredMembers.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground text-xs">
          {t("membersTab.empty")}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredMembers.map((m) => (
            <div
              key={m.id}
              className="p-3 border rounded-xl flex justify-between items-center bg-card hover:border-primary/20 transition-colors"
            >
              <div
                className="flex items-center gap-3 cursor-pointer hover:opacity-85 transition-opacity min-w-0"
                onClick={() => m.username && navigate(`/profile/${m.username}`)}
              >
                <Avatar className="h-9 w-9 border flex-shrink-0">
                  <AvatarImage src={m.avatar} />
                  <AvatarFallback>{m.name?.[0] || "U"}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="font-bold text-sm flex items-center gap-1 truncate">
                    <span className="truncate">{m.name}</span>
                    {m.isVerified && (
                      <BadgeCheck className="h-3.5 w-3.5 text-primary flex-shrink-0" weight="fill" />
                    )}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    {renderRoleBadge(m)}
                    {isProjectSphere && (optimisticRoles[m.id] ?? m.projectRole) && editingMemberId !== m.id && (
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 gap-1 bg-muted text-foreground border border-border/70">
                        <Briefcase className="h-2.5 w-2.5 text-muted-foreground" />
                        {optimisticRoles[m.id] ?? m.projectRole}
                      </Badge>
                    )}
                  </div>
                  {isProjectSphere && editingMemberId === m.id && (
                    <div
                      className="mt-2 space-y-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1">
                        <Input
                          value={roleDraft}
                          onChange={(e) => setRoleDraft(e.target.value)}
                          placeholder="Ex: Rédaction, Dev..."
                          className="h-7 text-xs"
                          maxLength={80}
                        />
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-emerald-600"
                          disabled={savingRole}
                          onClick={() => void handleSaveProjectRole(m)}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground"
                          onClick={() => setEditingMemberId(null)}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {PROJECT_ROLE_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setRoleDraft(preset)}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {isProjectSphere &&
                    editingMemberId !== m.id &&
                    (canModerateMembers || (currentUserId && String(m.userId) === String(currentUserId))) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRoleDraft(optimisticRoles[m.id] ?? m.projectRole ?? "");
                          setEditingMemberId(m.id);
                        }}
                        className="mt-1 text-[10px] text-primary hover:underline block"
                      >
                        {(optimisticRoles[m.id] ?? m.projectRole) ? "Modifier rôle projet" : "+ Définir rôle projet"}
                      </button>
                    )}
                </div>
              </div>

              {canModerateMembers &&
                !m.isCreator &&
                m.userId &&
                String(m.userId) !== String(currentUserId) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="rounded-full flex-shrink-0">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onClick={() => onUpdateRole(m.id, m.role)}>
                        {m.role === "admin" ? t("membersTab.demote") : t("membersTab.promote")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="text-red-600 font-medium"
                        onClick={() => onRemoveMember(m.id)}
                      >
                        {t("membersTab.remove")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

