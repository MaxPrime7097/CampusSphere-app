import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Hash,
  MagnifyingGlass,
  ArrowsOut as Maximize2,
  ArrowsIn as Minimize2,
  Users,
  X,
} from "@phosphor-icons/react";

interface MiniChatHeaderProps {
  sphereName: string;
  transportMode: "ws" | "polling" | "idle";
  memberCount: number;
  showSearchBar: boolean;
  searchQuery: string;
  isExpanded: boolean;
  onToggleSearchBar: () => void;
  onSearchQueryChange: (q: string) => void;
  onToggleExpanded: () => void;
}

export function MiniChatHeader({
  sphereName,
  transportMode,
  memberCount,
  showSearchBar,
  searchQuery,
  isExpanded,
  onToggleSearchBar,
  onSearchQueryChange,
  onToggleExpanded,
}: MiniChatHeaderProps) {
  const { t } = useTranslation("messages");
  return (
    <>
      {/* Slack Header */}
      <div className="px-4 py-3 border-b bg-card flex items-center justify-between gap-3 flex-shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary flex-shrink-0">
            <Hash className="h-5 w-5 font-bold" weight="bold" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-sm md:text-base leading-tight truncate text-foreground">
                {sphereName}
              </h3>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
              <span className="flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    transportMode === "ws"
                      ? "bg-emerald-500 animate-pulse"
                      : transportMode === "polling"
                      ? "bg-amber-500"
                      : "bg-muted-foreground"
                  }`}
                />
                <span className="text-[11px]">
                  {transportMode === "ws"
                    ? t("miniChat.statusLive")
                    : transportMode === "polling"
                    ? t("miniChat.statusSync")
                    : t("miniChat.statusOffline")}
                </span>
              </span>
              <span>•</span>
              <span className="truncate flex items-center gap-1 text-[11px]">
                <Users className="h-3 w-3" />
                {memberCount > 0
                  ? t("miniChat.memberCount", { count: memberCount })
                  : t("miniChat.privateSanctuary")}
              </span>
            </div>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleSearchBar}
            className={`h-8 w-8 rounded-lg ${showSearchBar ? "bg-muted text-foreground" : "text-muted-foreground"}`}
            title={t("miniChat.searchInRoom")}
          >
            <MagnifyingGlass className="h-4 w-4" />
          </Button>

          {isExpanded ? (
            <Button
              variant="outline"
              size="sm"
              onClick={onToggleExpanded}
              className="gap-1.5 text-xs font-semibold shadow-xs h-8 bg-background hover:bg-muted"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>{t("miniChat.exitFullscreen")}</span>
              <kbd className="hidden sm:inline-block ml-1 text-[10px] px-1.5 py-0.5 rounded bg-muted font-mono text-muted-foreground border">
                {t("miniChat.escKey")}
              </kbd>
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              onClick={onToggleExpanded}
              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
              title={t("miniChat.expandFullscreen")}
            >
              <Maximize2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Inline Search Bar */}
      {showSearchBar && (
        <div className="px-4 py-2 bg-muted/40 border-b flex items-center gap-2">
          <MagnifyingGlass className="h-4 w-4 text-muted-foreground shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder={t("miniChat.searchPlaceholder")}
            className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
            autoFocus
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange("")}
              className="text-muted-foreground hover:text-foreground p-1"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </>
  );
}
