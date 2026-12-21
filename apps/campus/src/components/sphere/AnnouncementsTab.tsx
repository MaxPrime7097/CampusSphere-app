import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Megaphone, Plus, PushPin as Pin, Clock, User, Trash, Spinner as Loader2 } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  listSphereAnnouncements,
  createSphereAnnouncement,
  updateSphereAnnouncement,
  deleteSphereAnnouncement,
} from "@/services/api";
import { useToast } from "@/hooks/use-toast";

interface Announcement {
  id: number | string;
  title: string;
  content: string;
  author: {
    id?: string | number | null;
    name: string;
    avatar?: string | null;
    role: string;
  };
  created_at: string;
  is_pinned?: boolean;
}

interface AnnouncementsTabProps {
  sphereId: string;
  canModerate: boolean;
}

export function AnnouncementsTab({ sphereId, canModerate }: AnnouncementsTabProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [pinOnCreate, setPinOnCreate] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Announcement | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const announcementsQuery = useQuery<Announcement[]>({
    queryKey: ["sphere-announcements", sphereId],
    queryFn: () => listSphereAnnouncements(sphereId),
    enabled: Boolean(sphereId),
    staleTime: 30 * 1000,
  });

  const announcements = announcementsQuery.data ?? [];

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["sphere-announcements", sphereId] });
    void queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] });
  };

  const handleCreate = async () => {
    if (!newTitle.trim() || !newContent.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const created = await createSphereAnnouncement(sphereId, {
        title: newTitle.trim(),
        content: newContent.trim(),
        is_pinned: pinOnCreate,
      });
      if (created && typeof created === "object") {
        queryClient.setQueryData<Announcement[]>(["sphere-announcements", sphereId], (old = []) =>
          [created as Announcement, ...old].sort((a, b) => Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)))
        );
      }
      setNewTitle("");
      setNewContent("");
      setPinOnCreate(false);
      setShowForm(false);
      invalidate();
      toast({ title: "Annonce publiée", description: "Tous les membres actifs ont été notifiés." });
    } catch (e: unknown) {
      toast({
        title: "Erreur",
        description: (e instanceof Error ? e.message : "") || "Impossible de publier l'annonce.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTogglePin = async (ann: Announcement) => {
    const nextPinned = !ann.is_pinned;
    const prev = queryClient.getQueryData<Announcement[]>(["sphere-announcements", sphereId]);
    queryClient.setQueryData<Announcement[]>(["sphere-announcements", sphereId], (old = []) =>
      old
        .map((a) => (String(a.id) === String(ann.id) ? { ...a, is_pinned: nextPinned } : a))
        .sort((a, b) => Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)))
    );
    setBusyId(String(ann.id));
    try {
      await updateSphereAnnouncement(sphereId, ann.id, { is_pinned: nextPinned });
      void queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] });
    } catch (e: unknown) {
      if (prev) queryClient.setQueryData(["sphere-announcements", sphereId], prev);
      toast({ title: "Erreur", description: (e instanceof Error ? e.message : "") || "Action impossible.", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    const prev = queryClient.getQueryData<Announcement[]>(["sphere-announcements", sphereId]);
    setPendingDelete(null);
    queryClient.setQueryData<Announcement[]>(
      ["sphere-announcements", sphereId],
      (old = []) => old.filter((a) => String(a.id) !== String(target.id))
    );
    try {
      await deleteSphereAnnouncement(sphereId, target.id);
      void queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] });
      toast({ title: "Annonce supprimée" });
    } catch (e: unknown) {
      if (prev) queryClient.setQueryData(["sphere-announcements", sphereId], prev);
      toast({ title: "Erreur", description: (e instanceof Error ? e.message : "") || "Impossible de supprimer.", variant: "destructive" });
    }
  };

  const formatDate = (iso: string) => {
    const date = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return "À l'instant";
    if (diffMin < 60) return `Il y a ${diffMin} min`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `Il y a ${diffH}h`;
    return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-primary" />
            <h3 className="font-bold text-sm">Annonces officielles</h3>
            {announcements.length > 0 && (
              <Badge variant="secondary" className="text-xs">
                {announcements.length}
              </Badge>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Messages importants épinglés et notifiés à tous les membres de la sphère.
          </p>
        </div>
        {canModerate && (
          <Button
            size="sm"
            className="bg-secondary text-secondary-foreground hover:bg-muted border border-border/60 gap-1.5 text-xs"
            onClick={() => setShowForm(!showForm)}
          >
            <Plus className="h-3.5 w-3.5" />
            Nouvelle annonce
          </Button>
        )}
      </div>

      {/* Formulaire de création */}
      {showForm && canModerate && (
        <div className="border rounded-xl bg-card p-4 space-y-3 shadow-sm">
          <p className="text-xs font-semibold text-muted-foreground tracking-wider">
            Nouvelle annonce
          </p>
          <div className="space-y-2">
            <Label htmlFor="ann-title" className="text-xs">
              Titre *
            </Label>
            <Input
              id="ann-title"
              placeholder="Ex: Rappel — Rendu du TP 2"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="h-9 text-sm"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ann-content" className="text-xs">
              Message *
            </Label>
            <Textarea
              id="ann-content"
              placeholder="Contenu de l'annonce..."
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              className="min-h-[80px] text-sm"
            />
          </div>
          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-2">
              <Switch id="ann-pin" checked={pinOnCreate} onCheckedChange={setPinOnCreate} />
              <Label htmlFor="ann-pin" className="text-xs text-muted-foreground cursor-pointer">
                Épingler en haut de la sphère
              </Label>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowForm(false)}
                className="text-xs"
                disabled={isSubmitting}
              >
                Annuler
              </Button>
              <Button
                size="sm"
                className="bg-secondary text-secondary-foreground hover:bg-muted border border-border/60 text-xs gap-1.5"
                disabled={!newTitle.trim() || !newContent.trim() || isSubmitting}
                onClick={handleCreate}
              >
                {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Publier
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Liste des annonces */}
      {announcementsQuery.isLoading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground gap-2 text-xs">
          <Loader2 className="h-4 w-4 animate-spin" /> Chargement des annonces...
        </div>
      ) : announcements.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 gap-3 text-center">
          <div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center">
            <Megaphone className="h-7 w-7 text-primary" />
          </div>
          <div>
            <p className="font-semibold text-sm">Aucune annonce</p>
            <p className="text-xs text-muted-foreground mt-1">
              {canModerate
                ? "Publiez votre première annonce officielle pour la sphère."
                : "Aucune annonce officielle pour le moment."}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {announcements.map((ann) => (
            <div
              key={ann.id}
              className={`border rounded-xl bg-card p-4 space-y-2 transition-colors ${
                ann.is_pinned ? "border-primary/40 bg-primary/5" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {ann.is_pinned && <Pin className="h-3.5 w-3.5 text-primary flex-shrink-0" weight="fill" />}
                  <p className="font-semibold text-sm truncate">{ann.title}</p>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <Badge variant="outline" className="text-[10px]">
                    {ann.is_pinned ? "Épinglé" : "Officiel"}
                  </Badge>
                  {canModerate && (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-primary"
                        disabled={busyId === String(ann.id)}
                        title={ann.is_pinned ? "Désépingler" : "Épingler"}
                        onClick={() => void handleTogglePin(ann)}
                      >
                        <Pin className="h-3.5 w-3.5" weight={ann.is_pinned ? "fill" : "regular"} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        disabled={busyId === String(ann.id)}
                        title="Supprimer"
                        onClick={() => setPendingDelete(ann)}
                      >
                        <Trash className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>

              <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                {ann.content}
              </p>

              <div className="flex items-center gap-3 pt-1">
                <div className="flex items-center gap-1.5">
                  <Avatar className="h-5 w-5">
                    <AvatarImage src={ann.author?.avatar || undefined} />
                    <AvatarFallback className="text-[9px]">{ann.author?.name?.[0] || "A"}</AvatarFallback>
                  </Avatar>
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <User className="h-2.5 w-2.5" />
                    {ann.author?.name || "Administrateur"}
                  </span>
                </div>
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Clock className="h-2.5 w-2.5" />
                  {formatDate(ann.created_at)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <AlertDialog open={Boolean(pendingDelete)} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette annonce ?</AlertDialogTitle>
            <AlertDialogDescription>
              L'annonce « {pendingDelete?.title} » sera définitivement supprimée pour tous les membres de la sphère.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleDeleteConfirm()} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
