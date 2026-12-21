import { useState, useEffect } from "react";
import { ArrowSquareOut, Link as LinkIcon, Spinner as Loader2, X } from "@phosphor-icons/react";
import { getLinkPreview, type LinkPreviewResponse } from "@/services/api/messages.api";

const FIRST_URL_RE = /https?:\/\/[^\s<>"'`\uD800-\uDFFF]+/i;

export function extractFirstUrl(text?: string | null): string | null {
  if (!text) return null;
  const match = FIRST_URL_RE.exec(text);
  if (!match) return null;
  let url = match[0].trim();
  while (/[.,;:!?'"\])>}]+$/.test(url)) {
    const last = url[url.length - 1];
    if (last === ")" && (url.match(/\(/g)?.length ?? 0) >= (url.match(/\)/g)?.length ?? 0)) {
      break;
    }
    url = url.slice(0, -1);
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

interface LinkPreviewCardProps {
  url: string;
  compact?: boolean;
  showAutoSaveHint?: boolean;
  onDismiss?: () => void;
}

export function LinkPreviewCard({
  url,
  compact = false,
  showAutoSaveHint = false,
  onDismiss,
}: LinkPreviewCardProps) {
  const [preview, setPreview] = useState<LinkPreviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setImgFailed(false);
    void getLinkPreview(url).then((data) => {
      if (!active) return;
      setPreview(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [url]);

  let fallbackHost = "";
  try {
    fallbackHost = new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    fallbackHost = url;
  }

  // For sent messages (not composer), skip rendering an empty card if there's no title and no image
  if (!showAutoSaveHint && !loading && (!preview || (!preview.title && !preview.image))) {
    return null;
  }

  if (!showAutoSaveHint && loading) {
    return null;
  }

  const title = preview?.title || fallbackHost;
  const siteName = preview?.site_name || fallbackHost;
  const hasImage = Boolean(preview?.image && !imgFailed);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`group/preview relative flex items-stretch gap-2.5 rounded-xl border border-border/70 bg-muted/30 hover:bg-muted/45 transition-colors overflow-hidden ${
        compact ? "max-w-md" : "mt-1.5 max-w-md"
      }`}
    >
      {/* WhatsApp-style thin left accent strip */}
      <div className="w-1 bg-primary/70 shrink-0" />

      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex-1 min-w-0 py-2 pr-2 flex items-center justify-between gap-2.5"
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            {loading ? (
              <Loader2 className="h-3 w-3 animate-spin text-primary shrink-0" />
            ) : (
              <LinkIcon className="h-3 w-3 text-primary shrink-0" />
            )}
            <span className="truncate font-medium">{siteName}</span>
            {showAutoSaveHint && (
              <span className="px-1.5 py-0 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-medium shrink-0">
                Auto-ajouté aux Liens
              </span>
            )}
          </div>
          <p className="text-xs font-semibold text-foreground line-clamp-1">
            {loading ? "Chargement de l'aperçu..." : title}
          </p>
          {!loading && preview?.description && (
            <p className="text-[11px] text-muted-foreground line-clamp-1 leading-snug">
              {preview.description}
            </p>
          )}
        </div>

        {hasImage ? (
          <img
            src={preview!.image!}
            alt=""
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-12 w-12 rounded-lg object-cover border border-border/50 shrink-0 bg-muted"
          />
        ) : (
          !loading && <ArrowSquareOut className="h-3.5 w-3.5 text-muted-foreground shrink-0 opacity-60 group-hover/preview:opacity-100" />
        )}
      </a>

      {onDismiss && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDismiss();
          }}
          className="self-start mt-1.5 mr-1.5 p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted"
          title="Fermer l'aperçu"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
