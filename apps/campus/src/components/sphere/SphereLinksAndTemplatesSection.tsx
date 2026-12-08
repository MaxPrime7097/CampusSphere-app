import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Link as LinkIcon,
  Plus,
  Trash,
  ArrowSquareOut,
  PushPin as Pin,
  FileText,
  DownloadSimple,
  UploadSimple,
  Spinner as Loader2,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  listSphereLinks,
  createSphereLink,
  updateSphereLink,
  deleteSphereLink,
  uploadSphereFile,
} from "@/services/api";
import { useToast } from "@/hooks/use-toast";

interface SphereLinksAndTemplatesProps {
  sphereId: string;
  onFileAdded?: () => void;
}

const PROVIDER_META: Record<string, { label: string; cls: string }> = {
  gdocs:    { label: "Google Docs", cls: "bg-blue-500/10 text-blue-600 border-blue-500/25" },
  figma:    { label: "Figma",       cls: "bg-purple-500/10 text-purple-600 border-purple-500/25" },
  github:   { label: "GitHub",      cls: "bg-slate-500/15 text-foreground border-slate-500/30" },
  overleaf: { label: "Overleaf",    cls: "bg-emerald-500/10 text-emerald-600 border-emerald-500/25" },
  notion:   { label: "Notion",      cls: "bg-zinc-500/15 text-foreground border-zinc-500/30" },
  canva:    { label: "Canva",       cls: "bg-cyan-500/10 text-cyan-600 border-cyan-500/25" },
  miro:     { label: "Miro",        cls: "bg-amber-500/10 text-amber-700 border-amber-500/25" },
  other:    { label: "Lien",        cls: "bg-muted text-muted-foreground border-border" },
};

const STUDENT_TEMPLATES: Array<{ id: string; title: string; filename: string; desc: string; category: "deliverable" | "slides" | "general"; content: string }> = [
  {
    id: "rapport",
    title: "Modèle — Rapport de projet académique",
    filename: "Modele_Rapport_Projet.md",
    desc: "Page de garde, résumé, problématique, méthodologie, résultats, discussion & bibliographie.",
    category: "deliverable",
    content: `# Titre du Projet\n\n**Membres du groupe :** ...\n**Matière / Enseignant :** ...\n**Date de rendu :** ...\n\n## 1. Résumé exécutif\nPrésentation synthétique du problème, de la démarche et des principaux résultats (10-15 lignes).\n\n## 2. Introduction & Problématique\n- Contexte\n- Question centrale\n- Objectifs mesurables\n\n## 3. Méthodologie & Organisation\n- Approche retenue\n- Outils et sources\n- Répartition des rôles\n\n## 4. Résultats & Analyse\n- Résultats clés\n- Limites identifiées\n\n## 5. Conclusion & Perspectives\n\n## 6. Bibliographie (APA / IEEE)\n1. Auteur (Année). Titre. Source.\n`,
  },
  {
    id: "soutenance",
    title: "Modèle — Trame de soutenance orale",
    filename: "Trame_Soutenance_Orale.md",
    desc: "Structure slide par slide avec timing conseillé et répartition du temps de parole.",
    category: "slides",
    content: `# Plan de Soutenance (15 min)\n\n## Slide 1 — Accroche & Titre (1 min · Intervenant 1)\n- Phrase d'accroche\n- Problème traité\n\n## Slide 2 — Contexte & Enjeux (2 min · Intervenant 1)\n\n## Slide 3-4 — Démarche & Architecture (4 min · Intervenant 2)\n\n## Slide 5-6 — Résultats / Démo live (5 min · Intervenant 3)\n\n## Slide 7 — Limites & Retour d'expérience (2 min)\n\n## Slide 8 — Conclusion & Ouverture (1 min)\n\n## Questions probables du jury\n- Q1 : ...\n- Q2 : ...\n`,
  },
  {
    id: "cr",
    title: "Modèle — Compte-rendu de réunion",
    filename: "Modele_Compte_Rendu.md",
    desc: "Format ultra-court en 3 blocs : décisions, actions assignées, prochaine date.",
    category: "general",
    content: `# Compte-rendu — Point #1\n\n**Date :** ...\n**Présents :** ...\n\n## Décisions validées\n- ...\n\n## Actions (Qui fait quoi / Pour quand)\n- [ ] Action 1 — @Responsable — JJ/MM\n- [ ] Action 2 — @Responsable — JJ/MM\n\n## Prochaine réunion\n- Date & objectif : ...\n`,
  },
  {
    id: "cahier",
    title: "Modèle — Cahier des charges projet",
    filename: "Cahier_Des_Charges.md",
    desc: "Périmètre, livrables attendus, contraintes techniques et jalons internes.",
    category: "deliverable",
    content: `# Cahier des Charges\n\n## 1. Objectif du projet\n...\n\n## 2. Périmètre (Inclus / Hors périmètre)\n- Inclus :\n- Hors périmètre :\n\n## 3. Livrables & Critères d'acceptation\n- Livrable 1 :\n- Livrable 2 :\n\n## 4. Jalons internes (≥ 48h avant rendu officiel)\n- J1 : Recherche\n- J2 : Prototype / Plan\n- J3 : Version complète\n- J4 : Relecture & Soutenance\n`,
  },
];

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

export function SphereLinksAndTemplatesSection({ sphereId, onFileAdded }: SphereLinksAndTemplatesProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [showAddLink, setShowAddLink] = useState(false);
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkCategory, setLinkCategory] = useState("doc");
  const [savingLink, setSavingLink] = useState(false);
  const [uploadingTemplateId, setUploadingTemplateId] = useState<string | null>(null);
  const [addedTemplateIds, setAddedTemplateIds] = useState<Set<string>>(new Set());
  const [downloadedTemplateId, setDownloadedTemplateId] = useState<string | null>(null);

  const linksQuery = useQuery<SphereLinkItem[]>({
    queryKey: ["sphere-links", sphereId],
    queryFn: () => listSphereLinks(sphereId),
    enabled: Boolean(sphereId),
    staleTime: 30 * 1000,
  });

  const links = linksQuery.data ?? [];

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
      toast({ title: "Lien ajouté à la boîte à ressources" });
    } catch (e: unknown) {
      toast({ title: "Lien invalide", description: getErrorMessage(e, "Vérifie que l'URL commence par https://"), variant: "destructive" });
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

  const handleDownloadTemplate = (tpl: (typeof STUDENT_TEMPLATES)[number]) => {
    const blob = new Blob([tpl.content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = tpl.filename;
    a.click();
    URL.revokeObjectURL(url);
    setDownloadedTemplateId(tpl.id);
    window.setTimeout(() => setDownloadedTemplateId((cur) => (cur === tpl.id ? null : cur)), 2000);
  };

  const handleAddTemplateToSphere = async (tpl: (typeof STUDENT_TEMPLATES)[number]) => {
    setUploadingTemplateId(tpl.id);
    try {
      const file = new File([tpl.content], tpl.filename, { type: "text/markdown" });
      await uploadSphereFile(sphereId, file, tpl.title, { category: tpl.category });
      setAddedTemplateIds((prev) => new Set(prev).add(tpl.id));
      onFileAdded?.();
      toast({ title: "Modèle ajouté aux fichiers de la sphère !" });
    } catch (e: unknown) {
      toast({ title: "Erreur", description: getErrorMessage(e, "Impossible d'ajouter le modèle."), variant: "destructive" });
    } finally {
      setUploadingTemplateId(null);
    }
  };

  return (
    <div className="space-y-6 pt-2">
      {/* ── Boîte à liens partagés ── */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <LinkIcon className="h-4 w-4 text-foreground" />
              <h4 className="font-bold text-sm">Liens utiles & Documents collaboratifs</h4>
              <Badge variant="secondary" className="text-xs">{links.length}</Badge>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Centralisez Google Docs, Figma, GitHub, Overleaf ou sources en un seul endroit.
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
          <div className="border rounded-xl bg-card p-3.5 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Input
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                placeholder="Ex : Rapport collaboratif Google Docs"
                className="h-8 text-xs sm:col-span-2"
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
              className="h-8 text-xs"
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
                Épingler le lien
              </Button>
            </div>
          </div>
        )}

        {links.length === 0 ? (
          <div className="border border-dashed rounded-xl p-5 text-center space-y-2">
            <p className="text-xs text-muted-foreground">
              Aucun lien partagé pour le moment (Google Docs, Figma, GitHub, Overleaf...).
            </p>
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => setShowAddLink(true)}>
              <Plus className="h-3.5 w-3.5" /> Ajouter un premier lien
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {links.map((l) => {
              const pMeta = PROVIDER_META[l.provider] || PROVIDER_META.other;
              return (
                <div
                  key={l.id}
                  className="border rounded-xl bg-card p-3 flex items-center justify-between gap-2 hover:border-primary/40 transition-colors"
                >
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 min-w-0 flex-1 group"
                  >
                    <Badge variant="outline" className={`text-[10px] shrink-0 ${pMeta.cls}`}>
                      {pMeta.label}
                    </Badge>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate group-hover:text-primary flex items-center gap-1">
                        {l.is_pinned && <Pin className="h-3 w-3 text-primary shrink-0" weight="fill" />}
                        <span className="truncate">{l.title}</span>
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">{l.url}</p>
                    </div>
                  </a>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-primary active:scale-95 transition-all"
                      onClick={() => void handleTogglePinLink(l)}
                      title={l.is_pinned ? "Désépingler" : "Épingler"}
                    >
                      <Pin className="h-3.5 w-3.5" weight={l.is_pinned ? "fill" : "regular"} />
                    </Button>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center h-7 w-7 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground"
                      title="Ouvrir"
                    >
                      <ArrowSquareOut className="h-3.5 w-3.5" />
                    </a>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive active:scale-95 transition-all"
                      onClick={() => void handleDeleteLink(l)}
                    >
                      <Trash className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Bibliothèque de modèles ── */}
      <div className="space-y-3 pt-2 border-t border-border/40">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-foreground" />
            <h4 className="font-bold text-sm">Modèles prêts à l'emploi</h4>
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Téléchargez une trame ou ajoutez-la directement dans les fichiers de la sphère.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {STUDENT_TEMPLATES.map((tpl) => (
            <div key={tpl.id} className="border rounded-xl bg-card p-3.5 flex flex-col justify-between gap-2.5">
              <div>
                <p className="text-xs font-semibold text-foreground">{tpl.title}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">{tpl.desc}</p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] gap-1 flex-1 active:scale-[0.98] transition-all"
                  onClick={() => handleDownloadTemplate(tpl)}
                >
                  <DownloadSimple className="h-3.5 w-3.5" />
                  {downloadedTemplateId === tpl.id ? "Téléchargé ✓" : "Télécharger"}
                </Button>
                <Button
                  size="sm"
                  className="h-7 text-[11px] gap-1 flex-1 bg-secondary text-secondary-foreground hover:bg-muted border border-border/60 active:scale-[0.98] transition-all"
                  disabled={uploadingTemplateId === tpl.id}
                  onClick={() => void handleAddTemplateToSphere(tpl)}
                >
                  {uploadingTemplateId === tpl.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UploadSimple className="h-3.5 w-3.5" />
                  )}
                  {uploadingTemplateId === tpl.id
                    ? "Ajout..."
                    : addedTemplateIds.has(tpl.id)
                    ? "Ajouté ✓"
                    : "Ajouter à la sphère"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
