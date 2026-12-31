import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowsInSimple,
  ArrowsOutSimple,
  BookOpenText,
  Check,
  CheckSquare,
  Copy,
  DownloadSimple,
  FilmSlate,
  Image as ImageIcon,
  MagnifyingGlass,
  Square,
} from "@phosphor-icons/react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  MARKETING_DOCUMENTS,
  buildMotionStudioSrcDoc,
  type MarketingDocCategory,
} from "@/admin/marketing/registry";
import { PosterStudio } from "@/admin/marketing/PosterStudio";

const CHECKLIST_STORAGE_KEY = "cs_admin_marketing_checks_v1";

type CheckedMap = Record<string, boolean>;

function loadCheckedMap(): CheckedMap {
  try {
    const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as CheckedMap) : {};
  } catch {
    return {};
  }
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g);
  return tokens.map((tok, i) => {
    if (!tok) return null;
    if (tok.startsWith("`") && tok.endsWith("`")) {
      return (
        <code
          key={i}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-[12px] text-foreground"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith("**") && tok.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith("*") && tok.endsWith("*")) {
      return (
        <em key={i} className="italic text-muted-foreground">
          {tok.slice(1, -1)}
        </em>
      );
    }
    const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(tok);
    if (linkMatch) {
      const [, label, href] = linkMatch;
      if (href.startsWith("http://") || href.startsWith("https://")) {
        return (
          <a
            key={i}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline underline-offset-2 hover:opacity-80"
          >
            {label}
          </a>
        );
      }
      return (
        <span key={i} className="font-medium text-primary">
          {label}
        </span>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

interface MarkdownDocViewProps {
  docId: string;
  markdown: string;
  checkedMap: CheckedMap;
  onToggleCheck: (key: string, defaultChecked: boolean) => void;
  onCopyText: (text: string, label: string) => void;
}

function MarkdownDocView({
  docId,
  markdown,
  checkedMap,
  onToggleCheck,
  onCopyText,
}: MarkdownDocViewProps) {
  const [copiedBlockIdx, setCopiedBlockIdx] = useState<number | null>(null);

  const blocks = useMemo(() => {
    const lines = markdown.replace(/\r\n/g, "\n").split("\n");
    const result: ReactNode[] = [];
    let i = 0;
    let codeBlockIdx = 0;
    let checkCounter = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Fenced code block
      if (line.trim().startsWith("```")) {
        const lang = line.trim().slice(3).trim();
        const codeLines: string[] = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith("```")) {
          codeLines.push(lines[i]);
          i += 1;
        }
        i += 1;
        const codeText = codeLines.join("\n");
        const blockNum = codeBlockIdx++;
        result.push(
          <div
            key={`code-${blockNum}`}
            className="my-4 overflow-hidden rounded-xl border border-border bg-zinc-950 text-zinc-100"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/90 px-3.5 py-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                {lang || "Prompt / Script"}
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-7 gap-1.5 rounded-lg px-2.5 text-xs"
                onClick={() => {
                  onCopyText(codeText, "Bloc copié");
                  setCopiedBlockIdx(blockNum);
                  window.setTimeout(() => setCopiedBlockIdx((prev) => (prev === blockNum ? null : prev)), 1800);
                }}
              >
                {copiedBlockIdx === blockNum ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    Copié
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copier
                  </>
                )}
              </Button>
            </div>
            <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">
              {codeText}
            </pre>
          </div>,
        );
        continue;
      }

      // Horizontal rule
      if (/^---+$/.test(line.trim())) {
        result.push(<hr key={`hr-${i}`} className="my-6 border-border" />);
        i += 1;
        continue;
      }

      // Headings
      const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const content = renderInlineMarkdown(headingMatch[2]);
        if (level === 1) {
          result.push(
            <h1 key={`h-${i}`} className="mt-2 mb-4 text-2xl font-extrabold tracking-tight text-foreground">
              {content}
            </h1>,
          );
        } else if (level === 2) {
          result.push(
            <h2
              key={`h-${i}`}
              className="mt-7 mb-3 border-b border-border/70 pb-1.5 text-lg font-bold tracking-tight text-foreground"
            >
              {content}
            </h2>,
          );
        } else if (level === 3) {
          result.push(
            <h3 key={`h-${i}`} className="mt-5 mb-2 text-base font-bold text-foreground">
              {content}
            </h3>,
          );
        } else {
          result.push(
            <h4 key={`h-${i}`} className="mt-4 mb-1.5 text-sm font-bold text-foreground">
              {content}
            </h4>,
          );
        }
        i += 1;
        continue;
      }

      // Markdown table
      if (line.trim().startsWith("|") && i + 1 < lines.length && lines[i + 1].trim().startsWith("|")) {
        const tableLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          tableLines.push(lines[i]);
          i += 1;
        }
        const parseRow = (row: string) =>
          row
            .trim()
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((cell) => cell.trim());

        const headers = parseRow(tableLines[0]);
        const bodyRows = tableLines.slice(2).map(parseRow);
        result.push(
          <div key={`tbl-${i}`} className="my-4 overflow-x-auto rounded-xl border border-border">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead className="bg-muted/60">
                <tr>
                  {headers.map((h, hi) => (
                    <th key={hi} className="border-b border-border px-3 py-2.5 font-semibold text-foreground">
                      {renderInlineMarkdown(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bodyRows.map((row, ri) => (
                  <tr key={ri} className="border-b border-border/60 last:border-none hover:bg-muted/30">
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-3 py-2.5 align-top text-muted-foreground">
                        {cell.split(/<br\s*\/?>/gi).map((part, pi) => (
                          <div key={pi}>{renderInlineMarkdown(part)}</div>
                        ))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        continue;
      }

      // Blockquote
      if (line.trim().startsWith(">")) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith(">")) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
          i += 1;
        }
        result.push(
          <blockquote
            key={`q-${i}`}
            className="my-3 space-y-1 rounded-r-xl border-l-4 border-primary/70 bg-primary/5 px-4 py-3 text-sm text-muted-foreground"
          >
            {quoteLines.map((ql, qi) => (
              <p key={qi}>{renderInlineMarkdown(ql)}</p>
            ))}
          </blockquote>,
        );
        continue;
      }

      // Interactive checklist item
      const taskMatch = /^\s*-\s+\[([ xX])\]\s+(.+)$/.exec(line);
      if (taskMatch) {
        const defaultChecked = taskMatch[1].toLowerCase() === "x";
        const text = taskMatch[2];
        const key = `${docId}:${checkCounter++}`;
        const isChecked = key in checkedMap ? checkedMap[key] : defaultChecked;
        result.push(
          <button
            key={`chk-${key}`}
            type="button"
            onClick={() => onToggleCheck(key, defaultChecked)}
            className={`my-1.5 flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
              isChecked
                ? "border-emerald-500/30 bg-emerald-500/10 text-muted-foreground line-through"
                : "border-border bg-card hover:border-primary/40 text-foreground"
            }`}
          >
            {isChecked ? (
              <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" weight="fill" />
            ) : (
              <Square className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <span className="leading-relaxed">{renderInlineMarkdown(text)}</span>
          </button>,
        );
        i += 1;
        continue;
      }

      // Bullet or numbered list
      if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
        const listItems: string[] = [];
        const isOrdered = /^\s*\d+\.\s+/.test(line);
        while (
          i < lines.length &&
          /^\s*([-*]|\d+\.)\s+/.test(lines[i]) &&
          !/^\s*-\s+\[[ xX]\]\s+/.test(lines[i])
        ) {
          listItems.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ""));
          i += 1;
        }
        const ListTag = isOrdered ? "ol" : "ul";
        result.push(
          <ListTag
            key={`list-${i}`}
            className={`my-2.5 space-y-1.5 pl-5 text-sm text-muted-foreground ${
              isOrdered ? "list-decimal" : "list-disc"
            }`}
          >
            {listItems.map((item, li) => (
              <li key={li} className="leading-relaxed">
                {renderInlineMarkdown(item)}
              </li>
            ))}
          </ListTag>,
        );
        continue;
      }

      // Empty line
      if (!line.trim()) {
        i += 1;
        continue;
      }

      // Paragraph
      result.push(
        <p key={`p-${i}`} className="my-2 text-sm leading-relaxed text-muted-foreground">
          {renderInlineMarkdown(line)}
        </p>,
      );
      i += 1;
    }

    return result;
  }, [markdown, docId, checkedMap, copiedBlockIdx, onToggleCheck, onCopyText]);

  return <div>{blocks}</div>;
}

const CATEGORIES: MarketingDocCategory[] = ["Lancement", "Création & Médias", "Stratégie & Équipe"];

export function AdminMarketingHubPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<"studio" | "posters" | "docs">("posters");
  const [studioFullscreen, setStudioFullscreen] = useState(false);
  const [selectedDocId, setSelectedDocId] = useState<string>(MARKETING_DOCUMENTS[0].id);
  const [searchQuery, setSearchQuery] = useState("");
  const [checkedMap, setCheckedMap] = useState<CheckedMap>(() => loadCheckedMap());

  const studioSrcDoc = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return buildMotionStudioSrcDoc(origin);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedMap));
    } catch {
      // Ignore storage quota errors
    }
  }, [checkedMap]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return MARKETING_DOCUMENTS;
    return MARKETING_DOCUMENTS.filter(
      (doc) =>
        doc.title.toLowerCase().includes(q) ||
        doc.subtitle.toLowerCase().includes(q) ||
        doc.content.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const activeDoc =
    filteredDocs.find((d) => d.id === selectedDocId) ?? filteredDocs[0] ?? MARKETING_DOCUMENTS[0];

  const activeDocChecklistStats = useMemo(() => {
    const matches = activeDoc.content.match(/^\s*-\s+\[([ xX])\]\s+/gm) || [];
    if (matches.length === 0) return null;
    let done = 0;
    matches.forEach((m, idx) => {
      const def = /\[[xX]\]/.test(m);
      const key = `${activeDoc.id}:${idx}`;
      if (key in checkedMap ? checkedMap[key] : def) done += 1;
    });
    return { done, total: matches.length };
  }, [activeDoc, checkedMap]);

  const handleToggleCheck = (key: string, defaultChecked: boolean) => {
    setCheckedMap((prev) => {
      const current = key in prev ? prev[key] : defaultChecked;
      return { ...prev, [key]: !current };
    });
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: label, description: "Prêt à coller." });
    } catch {
      toast({
        title: "Copie impossible",
        description: "Sélectionne le texte manuellement.",
        variant: "destructive",
      });
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([activeDoc.content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = activeDoc.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight">Studio & Hub Marketing</h1>
            <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
              v3.0 + CampusSphere
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Crée tes vidéos Motion Design 60 fps et accède à tous tes playbooks, calendriers et prompts.
          </p>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "studio" | "posters" | "docs")}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="grid w-full max-w-xl grid-cols-3">
            <TabsTrigger value="posters" className="gap-2">
              <ImageIcon className="h-4 w-4" />
              Poster Studio (6)
            </TabsTrigger>
            <TabsTrigger value="studio" className="gap-2">
              <FilmSlate className="h-4 w-4" />
              Motion Studio (12)
            </TabsTrigger>
            <TabsTrigger value="docs" className="gap-2">
              <BookOpenText className="h-4 w-4" />
              Docs ({MARKETING_DOCUMENTS.length})
            </TabsTrigger>
          </TabsList>

          {activeTab === "studio" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2 rounded-xl"
              onClick={() => setStudioFullscreen((v) => !v)}
            >
              {studioFullscreen ? (
                <>
                  <ArrowsInSimple className="h-4 w-4" />
                  Quitter plein écran
                </>
              ) : (
                <>
                  <ArrowsOutSimple className="h-4 w-4" />
                  Mode plein écran
                </>
              )}
            </Button>
          )}
        </div>

        {/* ─── TAB 1: POSTER STUDIO HD ─── */}
        <TabsContent value="posters" className="mt-0">
          <PosterStudio />
        </TabsContent>

        {/* ─── TAB 2: MOTION DESIGN STUDIO ─── */}
        <TabsContent value="studio" className="mt-0">
          <div
            className={
              studioFullscreen
                ? "fixed inset-0 z-50 flex flex-col bg-zinc-950"
                : "overflow-hidden rounded-2xl border border-border bg-zinc-950 shadow-sm"
            }
          >
            {studioFullscreen && (
              <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4 py-2 text-zinc-100">
                <span className="text-xs font-semibold">
                  Sphera & CampusSphere Motion Studio — Mode Plein Écran (Export 60 fps)
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-7 gap-1.5 text-xs"
                  onClick={() => setStudioFullscreen(false)}
                >
                  <ArrowsInSimple className="h-3.5 w-3.5" />
                  Fermer
                </Button>
              </div>
            )}
            <iframe
              title="Sphera & CampusSphere Motion Studio"
              srcDoc={studioSrcDoc}
              className={studioFullscreen ? "h-full w-full flex-1 border-0" : "h-[78vh] min-h-[720px] w-full border-0"}
              allow="autoplay; fullscreen"
            />
          </div>
        </TabsContent>

        {/* ─── TAB 2: MARKETING DOCS & LAUNCH LIBRARY ─── */}
        <TabsContent value="docs" className="mt-0">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left selector */}
            <Card className="lg:col-span-4 h-fit lg:sticky lg:top-6">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Bibliothèque Marketing</CardTitle>
                <CardDescription>
                  Clique sur un document · Les cases du calendrier se sauvegardent automatiquement.
                </CardDescription>
                <div className="relative pt-2">
                  <MagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Rechercher un prompt, script, contact..."
                    className="pl-9 h-9 text-sm"
                  />
                </div>
              </CardHeader>
              <CardContent className="space-y-5 max-h-[65vh] overflow-y-auto pr-2">
                {CATEGORIES.map((category) => {
                  const items = filteredDocs.filter((d) => d.category === category);
                  if (items.length === 0) return null;
                  return (
                    <div key={category} className="space-y-1.5">
                      <p className="px-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/80">
                        {category}
                      </p>
                      <div className="space-y-1">
                        {items.map((doc) => {
                          const selected = activeDoc.id === doc.id;
                          return (
                            <button
                              key={doc.id}
                              type="button"
                              onClick={() => setSelectedDocId(doc.id)}
                              className={`w-full rounded-xl border p-2.5 text-left transition-all ${
                                selected
                                  ? "border-primary bg-primary/10 text-foreground shadow-xs"
                                  : "border-transparent hover:border-border hover:bg-muted/50 text-muted-foreground"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-foreground truncate">
                                  {doc.title}
                                </span>
                                {doc.badge && (
                                  <Badge variant="secondary" className="px-1.5 py-0 text-[10px] shrink-0">
                                    {doc.badge}
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] text-muted-foreground line-clamp-1">
                                {doc.subtitle}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {filteredDocs.length === 0 && (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    Aucun document ne correspond à « {searchQuery} ».
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Right document viewer */}
            <Card className="lg:col-span-8">
              <CardHeader className="border-b border-border/80 pb-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-[11px]">
                        {activeDoc.category}
                      </Badge>
                      {activeDocChecklistStats && (
                        <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                          {activeDocChecklistStats.done} / {activeDocChecklistStats.total} tâches cochées
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="text-lg">{activeDoc.title}</CardTitle>
                    <CardDescription>{activeDoc.subtitle}</CardDescription>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="gap-1.5 rounded-xl text-xs"
                      onClick={() => void handleCopyText(activeDoc.content, "Document complet copié")}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Tout copier
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="gap-1.5 rounded-xl text-xs"
                      onClick={handleDownloadMarkdown}
                    >
                      <DownloadSimple className="h-3.5 w-3.5" />
                      .md
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5">
                <MarkdownDocView
                  docId={activeDoc.id}
                  markdown={activeDoc.content}
                  checkedMap={checkedMap}
                  onToggleCheck={handleToggleCheck}
                  onCopyText={(t, lbl) => void handleCopyText(t, lbl)}
                />
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default AdminMarketingHubPage;
