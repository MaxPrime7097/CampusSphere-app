import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Link as LinkIcon,
  Plus,
  Trash,
  ArrowSquareOut,
  PushPin as Pin,
  Spinner as Loader2,
  CaretDown,
  CaretUp,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  listSphereLinks,
  createSphereLink,
  updateSphereLink,
  deleteSphereLink,
} from "@/services/api";
import { useToast } from "@/hooks/use-toast";

interface SphereLinksAndTemplatesProps {
  sphereId: string;
  onFileAdded?: () => void;
}

const PROVIDER_META: Record<string, { label: string; cls: string }> = {
  gdocs:    { label: "Google Docs", cls: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25" },
  figma:    { label: "Figma",       cls: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/25" },
  github:   { label: "GitHub",      cls: "bg-slate-500/15 text-foreground border-slate-500/30" },
  overleaf: { label: "Overleaf",    cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25" },
  notion:   { label: "Notion",      cls: "bg-zinc-500/15 text-foreground border-zinc-500/30" },
  canva:    { label: "Canva",       cls: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-400 border-cyan-500/25" },
  miro:     { label: "Miro",        cls: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25" },
  other:    { label: "Lien",        cls: "bg-muted text-muted-foreground border-border" },
};

interface SphereLinkItem {
  id: number;
  title: string;
  url: string;
  provider: string;
  category: string;
  is_pinned: boolean;
}

const getErrorMessage = (e: unknown, fallback: string) =>
  e instanceof Error && e.message ? e.message : fallback;

/**
 * Compact "Espaces de travail & Liens" bar rendered directly at the top of the Files tab.
 * Surfaces Google Docs, Figma, GitHub, Overleaf & auto-captured chat links in 1 click.
 */
export function SphereLinksAndTemplatesSection({ sphereId }: SphereLinksAndTemplatesProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [showAddLink, setShowAddLink] = useState(false);
  const [showAllLinks, setShowAllLinks] = useState(false);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkCategory, setLinkCategory] = useState("doc");
  const [savingLink, setSavingLink] = useState(false);

  const linksQuery = useQuery<SphereLinkItem[]>({
    queryKey: ["sphere-links", sphereId],
    queryFn: () => listSphereLinks(sphereId),
    enabled: Boolean(sphereId),
    staleTime: 30 * 1000,
  });

  const links = linksQuery.data ?? [];
  const visibleLinks = showAllLinks ? links : links.slice(0, 4);

  const handleCreateLink = async () => {
    if (!linkTitle.trim() || !linkUrl.trim() || savingLink) return;
    setSavingLink(true);
    try {
      const created = await createSphereLink(sphereId, {
        title: linkTitle.trim(),
        url: linkUrl.trim(),
        category: linkCategory,
      });
      if (created && typeof created === "object") {
        queryClient.setQueryData<SphereLinkItem[]>(
          ["sphere-links", sphereId],
          (old = []) => [created as SphereLinkItem, ...old]
        );
      }
      setLinkTitle("");
      setLinkUrl("");
      setShowAddLink(false);
      void queryClient.invalidateQueries({ queryKey: ["sphere-links", sphereId] });
      void queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] });
      toast({ title: "Espace ajouté aux liens de la sphère" });
    } catch (e: unknown) {
      toast({
        title: "Lien invalide",
        description: getErrorMessage(e, "Vérifie que l'URL commence par https://"),
        variant: "destructive",
      });
    } finally {
      setSavingLink(false);
    }
  };

  const handleTogglePinLink = async (link: SphereLinkItem) => {
    const nextPinned = !link.is_pinned;
    const prev = queryClient.getQueryData<SphereLinkItem[]>(["sphere-links", sphereId]);
    queryClient.setQueryData<SphereLinkItem[]>(["sphere-links", sphereId], (old = []) =>
      old
        .map((item) => (item.id === link.id ? { ...item, is_pinned: nextPinned } : item))
        .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned))
    );
    try {
      await updateSphereLink(sphereId, link.id, { is_pinned: nextPinned });
    } catch (e: unknown) {
      if (prev) queryClient.setQueryData(["sphere-links", sphereId], prev);
      toast({ title: "Erreur", description: getErrorMessage(e, "Action impossible."), variant: "destructive" });
    }
  };

  const handleDeleteLink = async (link: SphereLinkItem) => {
    const prev = queryClient.getQueryData<SphereLinkItem[]>(["sphere-links", sphereId]);
    queryClient.setQueryData<SphereLinkItem[]>(
      ["sphere-links", sphereId],
      (old = []) => old.filter((item) => item.id !== link.id)
    );
    try {
      await deleteSphereLink(sphereId, link.id);
      void queryClient.invalidateQueries({ queryKey: ["sphere-overview", sphereId] });
      toast({ title: "Lien supprimé" });
    } catch (e: unknown) {
      if (prev) queryClient.setQueryData(["sphere-links", sphereId], prev);
      toast({ title: "Erreur", description: getErrorMessage(e, "Suppression impossible."), variant: "destructive" });
    }
  };

  return (
    <div className="border rounded-xl bg-card p-3.5 space-y-3 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <LinkIcon className="h-4 w-4 text-foreground" />
            <h4 className="font-bold text-sm">Espaces de travail & Liens</h4>
            <Badge variant="secondary" className="text-[11px]">{links.length}</Badge>
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Google Docs, Figma, GitHub, Overleaf ou liens partagés dans le chat — accès direct en 1 clic.
          </p>
        </div>

        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs gap-1 shrink-0 active:scale-[0.98] transition-all"
          onClick={() => setShowAddLink((v) => !v)}
        >
          <Plus className="h-3.5 w-3.5" /> Ajouter un lien
        </Button>
      </div>

      {showAddLink && (
        <div className="border rounded-xl bg-muted/20 p-3 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Input
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
              placeholder="Ex : Rapport collaboratif Google Docs"
              className="h-8 text-xs sm:col-span-2 bg-background"
            />
            <select
              value={linkCategory}
              onChange={(e) => setLinkCategory(e.target.value)}
              className="h-8 text-xs rounded-md border border-border bg-background px-2"
            >
              <option value="doc">Document</option>
              <option value="design">Design / Maquette</option>
              <option value="code">Code / Dépôt</option>
              <option value="slides">Présentation</option>
              <option value="reference">Source / Article</option>
              <option value="other">Autre</option>
            </select>
          </div>
          <Input
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://docs.google.com/... ou https://figma.com/... ou https://github.com/..."
            className="h-8 text-xs bg-background"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setShowAddLink(false)}>
              Annuler
            </Button>
            <Button
              size="sm"
              className="h-7 text-xs gap-1"
              disabled={!linkTitle.trim() || !linkUrl.trim() || savingLink}
              onClick={() => void handleCreateLink()}
            >
              {savingLink && <Loader2 className="h-3 w-3 animate-spin" />}
              Enregistrer
            </Button>
          </div>
        </div>
      )}

      {links.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/70 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Aucun lien encore. Envoyez un lien dans le chat ou ajoutez votre Google Docs / Figma / GitHub ici.</span>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {visibleLinks.map((l) => {
              const pMeta = PROVIDER_META[l.provider] || PROVIDER_META.other;
              return (
                <div
                  key={l.id}
                  className="border rounded-lg bg-background/70 px-2.5 py-2 flex items-center justify-between gap-2 hover:border-primary/40 transition-colors group"
                >
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 min-w-0 flex-1"
                  >
                    <Badge variant="outline" className={`text-[10px] shrink-0 ${pMeta.cls}`}>
                      {pMeta.label}
                    </Badge>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate group-hover:text-primary flex items-center gap-1">
                        {l.is_pinned && <Pin className="h-3 w-3 text-amber-500 shrink-0" weight="fill" />}
                        <span className="truncate">{l.title}</span>
                      </p>
                    </div>
                  </a>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-amber-600 active:scale-95 transition-all"
                      onClick={() => void handleTogglePinLink(l)}
                      title={l.is_pinned ? "Désépingler" : "Épingler en premier"}
                    >
                      <Pin className="h-3 w-3" weight={l.is_pinned ? "fill" : "regular"} />
                    </Button>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center h-6 w-6 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground"
                      title="Ouvrir"
                    >
                      <ArrowSquareOut className="h-3.5 w-3.5" />
                    </a>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive active:scale-95 transition-all"
                      onClick={() => void handleDeleteLink(l)}
                      title="Supprimer"
                    >
                      <Trash className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {links.length > 4 && (
            <button
              type="button"
              onClick={() => setShowAllLinks((v) => !v)}
              className="text-[11px] font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
            >
              {showAllLinks ? (
                <>
                  <CaretUp className="h-3 w-3" /> Réduire
                </>
              ) : (
                <>
                  <CaretDown className="h-3 w-3" /> Voir tous les liens ({links.length})
                </>
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
