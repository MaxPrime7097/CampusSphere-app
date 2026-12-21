import React, { useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowBendUpLeft,
  ArrowDown,
  Copy,
  Crown,
  DownloadSimple,
  FileText,
  GraduationCap,
  Hash,
  Spinner as Loader2,
  DotsThreeVertical as MoreVertical,
  PencilSimple,
  Prohibit,
  PushPin as Pin,
  ShieldCheck,
  Smiley,
  Sparkle,
  Trash,
} from "@phosphor-icons/react";
import {
  CachedImage,
  CustomVideoPlayer,
  SoundwavePlayer,
  StatusCheckmarks,
} from "../ChatMessageItem";
import { formatFileSize, formatMessageTime } from "../chatFormatters";
import { triggerDirectDownload } from "@/lib/mediaCache";
import { renderMentionText } from "@/lib/mentions";
import type { Message } from "@/types";
import { QUICK_REACTIONS, getDateSeparatorLabel } from "./miniChatHelpers";
import { LinkPreviewCard, extractFirstUrl } from "./LinkPreviewCard";

interface MiniChatMessageListProps {
  scrollContainerRef: RefObject<HTMLDivElement>;
  bottomRef: RefObject<HTMLDivElement>;
  isExpanded: boolean;
  isBootstrapping: boolean;
  loadError: string | null;
  onRetry?: () => void;
  sphereName: string;
  filteredMessages: Message[];
  membersMap: Map<string, any>;
  currentUserId: string;
  editingMessageId: string | null;
  editingText: string;
  showScrollBottom: boolean;
  onScroll: () => void;
  onScrollToBottom: (behavior?: ScrollBehavior) => void;
  onSendQuickReaction: (emoji: string) => void;
  onStartEdit: (msg: Message) => void;
  onChangeEditingText: (text: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDeleteMessage: (msgId: string) => void;
  onReply: (msg: Message) => void;
  onToggleReaction: (messageId: string, emoji: string) => void;
  onTogglePin?: (msg: Message) => void;
  onOpenLightbox: (media: { url: string; type?: string; fileName?: string }) => void;
  onCopyText: (content: string) => void;
}

export function MiniChatMessageList({
  scrollContainerRef,
  bottomRef,
  isExpanded,
  isBootstrapping,
  loadError,
  onRetry,
  sphereName,
  filteredMessages,
  membersMap,
  currentUserId,
  editingMessageId,
  editingText,
  showScrollBottom,
  onScroll,
  onScrollToBottom,
  onSendQuickReaction,
  onStartEdit,
  onChangeEditingText,
  onSaveEdit,
  onCancelEdit,
  onDeleteMessage,
  onReply,
  onToggleReaction,
  onTogglePin,
  onOpenLightbox,
  onCopyText,
}: MiniChatMessageListProps) {
  const { t, i18n } = useTranslation("messages");
  const [activeMobileMsgId, setActiveMobileMsgId] = useState<string | null>(null);
  const dateLocale = i18n.language === "en" ? "en-US" : "fr-FR";
  const dateSeparatorOpts = {
    today: t("miniChat.today"),
    yesterday: t("miniChat.yesterday"),
    locale: dateLocale,
  };

  const handleMobileRowTap = (e: React.MouseEvent, msgId: string, isDeleted?: boolean) => {
    if (isDeleted) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("a, button, input, textarea, img, video, audio, [role='menuitem']")) {
      return;
    }
    setActiveMobileMsgId((prev) => (prev === msgId ? null : msgId));
  };
  return (
    <>
      {/* Slack Continuous Message Stream */}
      <div
        ref={scrollContainerRef}
        onScroll={onScroll}
        onClick={(e) => {
          if (e.target === e.currentTarget && activeMobileMsgId) {
            setActiveMobileMsgId(null);
          }
        }}
        className="flex-1 overflow-y-auto p-3 md:p-4 relative bg-background select-text"
      >
        <div className={isExpanded ? "max-w-5xl mx-auto w-full space-y-1" : "space-y-1"}>
          {/* Loading State */}
          {isBootstrapping && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 z-20 gap-3">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              <p className="text-xs font-medium text-muted-foreground">
                {t("miniChat.connectingRoom")}
              </p>
            </div>
          )}

          {/* Load Error State */}
          {loadError && (
            <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-center my-6">
              <p className="text-xs font-semibold">{loadError}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => (onRetry ? onRetry() : window.location.reload())}
                className="mt-2 text-xs"
              >
                {t("miniChat.retry")}
              </Button>
            </div>
          )}

          {/* Empty Conversation Welcome */}
          {!isBootstrapping && !loadError && filteredMessages.length === 0 && (
            <div className="flex flex-col items-center justify-center text-center p-8 my-auto h-full max-w-sm mx-auto">
              <div className="h-12 w-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary mb-3">
                <Hash className="h-6 w-6 font-bold" weight="bold" />
              </div>
              <h4 className="font-bold text-sm text-foreground">
                {t("miniChat.welcomeTitle", { name: sphereName })}
              </h4>
              <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                {t("miniChat.welcomeDesc")}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-4">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onSendQuickReaction(emoji)}
                    className="px-2.5 py-1 rounded-full bg-muted/60 hover:bg-muted text-sm border border-border/40 transition-transform hover:scale-110 active:scale-95"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Message List */}
          {!isBootstrapping &&
            filteredMessages.map((msg, index) => {
              const prevMsg = filteredMessages[index - 1];
              const showDate =
                !prevMsg ||
                new Date(prevMsg.timestamp || "").toDateString() !==
                  new Date(msg.timestamp || "").toDateString();

              // Resolve Member Info & Badges
              const member =
                membersMap.get(msg.senderId) ||
                (msg.senderUsername ? membersMap.get(msg.senderUsername.toLowerCase()) : null);
              const isCreator = Boolean(
                member?.isCreator || member?.role === "creator" || member?.role === "owner"
              );
              const isTeacher = Boolean(member?.role === "teacher" || member?.role === "professor");
              const isAdmin = Boolean(member?.role === "admin" || member?.role === "moderator");

              // 15-Minute Edit Rule
              const isWithin15Min =
                msg.timestamp && Date.now() - new Date(msg.timestamp).getTime() < 15 * 60 * 1000;
              const canEdit = msg.isCurrentUser && msg.type === "text" && !msg.isDeleted && isWithin15Min;
              const canDelete = !msg.isDeleted && (msg.isCurrentUser || isCreator || isAdmin);

              // System Message (Centered WhatsApp-style pill)
              if (msg.type === "system") {
                return (
                  <React.Fragment key={msg.id}>
                    {showDate && (
                      <div className="relative flex items-center justify-center my-4">
                        <div className="absolute inset-0 flex items-center">
                          <div className="w-full border-t border-border/40" />
                        </div>
                        <div className="relative bg-background px-3 py-0.5 rounded-full border border-border/50 text-[11px] font-semibold text-muted-foreground shadow-2xs">
                          {getDateSeparatorLabel(msg.timestamp, dateSeparatorOpts)}
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-center my-2.5">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-muted/60 dark:bg-zinc-800/80 border border-border/50 text-xs text-muted-foreground shadow-2xs">
                        <Sparkle className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="font-medium text-foreground">{msg.content}</span>
                        <span className="text-[10px] text-muted-foreground/70">
                          • {formatMessageTime(msg.timestamp)}
                        </span>
                      </div>
                    </div>
                  </React.Fragment>
                );
              }

              // Slack Continuous Message Row
              const reactionsMap = msg.reactionsSummary || {};
              const hasReactions = Object.keys(reactionsMap).length > 0;
              const isEditing = editingMessageId === msg.id;

              return (
                <React.Fragment key={msg.id}>
                  {showDate && (
                    <div className="relative flex items-center justify-center my-4">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-border/40" />
                      </div>
                      <div className="relative bg-background px-3 py-0.5 rounded-full border border-border/50 text-[11px] font-semibold text-muted-foreground shadow-2xs">
                        {getDateSeparatorLabel(msg.timestamp, dateSeparatorOpts)}
                      </div>
                    </div>
                  )}

                  <div
                    onClick={(e) => handleMobileRowTap(e, msg.id, msg.isDeleted)}
                    className={`group/msg relative flex gap-3 px-3 py-1.5 rounded-xl hover:bg-muted/40 dark:hover:bg-zinc-800/40 transition-colors ${
                      activeMobileMsgId === msg.id
                        ? "max-md:bg-muted/60 dark:max-md:bg-zinc-800/60"
                        : msg.isCurrentUser
                        ? "bg-muted/10 dark:bg-zinc-900/10"
                        : ""
                    }`}
                  >
                    {/* Sender Avatar */}
                    <Avatar className="h-9 w-9 rounded-lg shrink-0 mt-0.5 border border-border/40">
                      <AvatarImage src={msg.avatar} alt={msg.sender} />
                      <AvatarFallback className="rounded-lg text-xs font-semibold bg-primary/10 text-primary">
                        {msg.sender.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>

                    {/* Message Body */}
                    <div className="flex-1 min-w-0">
                      {/* Header Row: Name + Role Badges + Timestamp + Checkmarks */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs md:text-sm text-foreground hover:underline cursor-pointer">
                          {msg.sender}
                        </span>

                        {isCreator && (
                          <span
                            title={t("miniChat.roleCreator")}
                            aria-label={t("miniChat.roleCreator")}
                            className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          >
                            <Crown className="h-2.5 w-2.5" weight="fill" />
                          </span>
                        )}
                        {isTeacher && (
                          <span
                            title={t("miniChat.roleTeacher")}
                            aria-label={t("miniChat.roleTeacher")}
                            className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400"
                          >
                            <GraduationCap className="h-2.5 w-2.5" weight="bold" />
                          </span>
                        )}
                        {isAdmin && !isCreator && (
                          <span
                            title={t("miniChat.roleAdmin")}
                            aria-label={t("miniChat.roleAdmin")}
                            className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-primary/15 text-primary"
                          >
                            <ShieldCheck className="h-2.5 w-2.5" weight="bold" />
                          </span>
                        )}

                        <span
                          className="text-[11px] text-muted-foreground ml-1"
                          title={
                            msg.timestamp ? new Date(msg.timestamp).toLocaleString(dateLocale) : undefined
                          }
                        >
                          {formatMessageTime(msg.timestamp)}
                        </span>

                        {msg.isCurrentUser && (
                          <span className="text-muted-foreground">
                            <StatusCheckmarks status={msg.status} />
                          </span>
                        )}

                        {msg.isEdited && (
                          <span className="text-[10px] text-muted-foreground/75 italic">
                            {t("miniChat.editedBadge")}
                          </span>
                        )}
                        {msg.isPinned && (
                          <Badge
                            variant="outline"
                            className="text-[10px] py-0 px-1.5 h-4 gap-0.5 border-amber-500/40 text-amber-600 bg-amber-500/10"
                          >
                            <Pin className="h-2.5 w-2.5" weight="fill" />
                            <span>Épinglé</span>
                          </Badge>
                        )}
                        {msg.topicTag && (
                          <Badge
                            variant="secondary"
                            className="text-[10px] py-0 px-1.5 h-4 capitalize"
                          >
                            #{msg.topicTag}
                          </Badge>
                        )}
                      </div>

                      {/* Quoted Message / Reply Preview */}
                      {msg.replyTo && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1 mb-1 border-l-2 border-primary/60 pl-2.5 py-0.5 bg-muted/30 rounded-r">
                          <ArrowBendUpLeft className="h-3 w-3 shrink-0 text-primary" />
                          <span className="font-semibold text-foreground">
                            {msg.replyTo.author_info?.name || t("miniChat.replyFallbackSender")}
                          </span>
                          :
                          <span className="truncate max-w-sm text-foreground/80">
                            {msg.replyTo.content || t("miniChat.replyFallbackAttachment")}
                          </span>
                        </div>
                      )}

                      {/* Content Section */}
                      {msg.isDeleted ? (
                        <p className="text-xs italic text-muted-foreground flex items-center gap-1 mt-1">
                          <Prohibit className="h-3.5 w-3.5" /> {t("miniChat.deletedText")}
                        </p>
                      ) : isEditing ? (
                        /* Inline Message Editor */
                        <div className="mt-1.5 flex flex-col gap-2 max-w-md">
                          <textarea
                            value={editingText}
                            onChange={(e) => onChangeEditingText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                onSaveEdit();
                              }
                            }}
                            className="w-full text-xs md:text-sm rounded-lg p-2.5 bg-card border border-primary/50 focus:ring-1 focus:ring-primary outline-none"
                            rows={2}
                            autoFocus
                          />
                          <div className="flex items-center gap-2">
                            <Button size="xs" onClick={onSaveEdit} className="h-7 text-xs">
                              {t("miniChat.save")}
                            </Button>
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={onCancelEdit}
                              className="h-7 text-xs"
                            >
                              {t("miniChat.cancel")}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {msg.content && (
                            <>
                              <div className="text-xs md:text-sm text-foreground/90 whitespace-pre-wrap break-words leading-relaxed select-text mt-0.5">
                                {renderMentionText(msg.content)}
                              </div>
                              {(() => {
                                const firstUrl = extractFirstUrl(msg.content);
                                return firstUrl ? <LinkPreviewCard url={firstUrl} /> : null;
                              })()}
                            </>
                          )}

                          {msg.type === "image" && msg.mediaUrl && (
                            <div className="mt-2 max-w-sm rounded-xl overflow-hidden border border-border/50 cursor-pointer shadow-2xs hover:border-primary/40 transition-colors">
                              <CachedImage
                                src={msg.mediaUrl}
                                alt={msg.fileName || t("miniChat.photoAlt")}
                                className="max-h-72 w-auto object-cover rounded-xl hover:opacity-95 transition-opacity"
                                onClick={() =>
                                  onOpenLightbox({
                                    url: msg.mediaUrl!,
                                    type: "image",
                                    fileName: msg.fileName || undefined,
                                  })
                                }
                              />
                            </div>
                          )}

                          {msg.type === "video" && msg.mediaUrl && (
                            <div className="mt-2 max-w-sm">
                              <CustomVideoPlayer
                                src={msg.mediaUrl}
                                fileName={msg.fileName}
                                timestamp={msg.timestamp}
                                status={msg.status}
                                isCurrentUser={msg.isCurrentUser}
                                isAutoCaption={!msg.content}
                                onOpenMedia={(url, type, name) =>
                                  onOpenLightbox({ url, type: type || "video", fileName: name })
                                }
                              />
                            </div>
                          )}

                          {msg.type === "audio" && msg.mediaUrl && (
                            <div className="mt-2 max-w-sm p-2 rounded-xl bg-card border border-border/70 shadow-2xs">
                              <SoundwavePlayer
                                src={msg.mediaUrl}
                                duration={msg.duration}
                                isCurrentUser={msg.isCurrentUser}
                                timestamp={msg.timestamp}
                                status={msg.status}
                              />
                            </div>
                          )}

                          {msg.type === "file" && msg.mediaUrl && (
                            <div className="mt-2 flex items-center justify-between gap-3 p-2.5 max-w-sm rounded-xl bg-card border border-border/70 hover:border-primary/40 transition-colors shadow-2xs">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
                                  <FileText className="h-5 w-5" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-foreground truncate">
                                    {msg.fileName || t("miniChat.attachedFile")}
                                  </p>
                                  <p className="text-[10px] text-muted-foreground">
                                    {formatFileSize(msg.fileSize)}
                                  </p>
                                </div>
                              </div>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 rounded-full shrink-0 text-muted-foreground hover:text-foreground"
                                onClick={() =>
                                  triggerDirectDownload(
                                    msg.mediaUrl!,
                                    msg.fileName || t("miniChat.defaultFileName")
                                  )
                                }
                                title={t("miniChat.download")}
                              >
                                <DownloadSimple className="h-4 w-4" />
                              </Button>
                            </div>
                          )}
                        </>
                      )}

                      {/* Reactions Row (Slack style clickable pills) */}
                      {hasReactions && (
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {Object.entries(reactionsMap).map(([emoji, userIds]) => {
                            const hasReacted = userIds.includes(currentUserId);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => onToggleReaction(msg.id, emoji)}
                                className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border transition-colors ${
                                  hasReacted
                                    ? "bg-primary/15 border-primary/40 text-primary"
                                    : "bg-muted/40 hover:bg-muted border-border/50 text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                <span>{emoji}</span>
                                <span className="text-[11px] font-semibold">{userIds.length}</span>
                              </button>
                            );
                          })}

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="flex items-center justify-center h-6 w-6 rounded-full bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground border border-border/40 text-xs transition-colors"
                                title={t("miniChat.addReaction")}
                              >
                                <Smiley className="h-3.5 w-3.5" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="p-1.5 flex gap-1">
                              {QUICK_REACTIONS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => onToggleReaction(msg.id, emoji)}
                                  className="h-7 w-7 rounded-md hover:bg-muted flex items-center justify-center text-sm"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      )}

                      {/* Mobile Tap-to-Reveal Action Bar (hidden by default; shown below message on tap) */}
                      {!msg.isDeleted && activeMobileMsgId === msg.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="md:hidden flex items-center gap-0.5 mt-2 w-fit bg-card border border-border/80 rounded-lg shadow-sm px-1 py-0.5 animate-in fade-in duration-150"
                        >
                          {QUICK_REACTIONS.slice(0, 3).map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => {
                                onToggleReaction(msg.id, emoji);
                                setActiveMobileMsgId(null);
                              }}
                              className="h-7 w-7 rounded-md hover:bg-muted flex items-center justify-center text-sm transition-transform active:scale-90"
                              title={t("miniChat.react")}
                              aria-label={t("miniChat.reactWith", { emoji })}
                            >
                              {emoji}
                            </button>
                          ))}

                          <button
                            type="button"
                            onClick={() => {
                              onReply(msg);
                              setActiveMobileMsgId(null);
                            }}
                            className="h-7 w-7 rounded-md hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                            title={t("miniChat.reply")}
                            aria-label={t("miniChat.reply")}
                          >
                            <ArrowBendUpLeft className="h-3.5 w-3.5" />
                          </button>

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="h-7 w-7 rounded-md hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                                title={t("miniChat.moreActions")}
                                aria-label={t("miniChat.moreActions")}
                              >
                                <MoreVertical className="h-3.5 w-3.5" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-40 rounded-xl p-1 shadow-lg">
                              <DropdownMenuItem
                                onClick={() => {
                                  onCopyText(msg.content);
                                  setActiveMobileMsgId(null);
                                }}
                                className="gap-2 cursor-pointer text-xs"
                              >
                                <Copy className="h-3.5 w-3.5" />
                                <span>{t("miniChat.copyText")}</span>
                              </DropdownMenuItem>
                              {onTogglePin && (
                                <DropdownMenuItem
                                  onClick={() => {
                                    onTogglePin(msg);
                                    setActiveMobileMsgId(null);
                                  }}
                                  className="gap-2 cursor-pointer text-xs"
                                >
                                  <Pin className="h-3.5 w-3.5" weight={msg.isPinned ? "fill" : "regular"} />
                                  <span>{msg.isPinned ? "Désépingler" : "Épingler"}</span>
                                </DropdownMenuItem>
                              )}
                              {canEdit && (
                                <DropdownMenuItem
                                  onClick={() => {
                                    onStartEdit(msg);
                                    setActiveMobileMsgId(null);
                                  }}
                                  className="gap-2 cursor-pointer text-xs"
                                >
                                  <PencilSimple className="h-3.5 w-3.5" />
                                  <span>{t("miniChat.editTimeLimit")}</span>
                                </DropdownMenuItem>
                              )}
                              {canDelete && (
                                <DropdownMenuItem
                                  onClick={() => {
                                    onDeleteMessage(msg.id);
                                    setActiveMobileMsgId(null);
                                  }}
                                  className="gap-2 cursor-pointer text-xs text-destructive focus:text-destructive"
                                >
                                  <Trash className="h-3.5 w-3.5" />
                                  <span>{t("miniChat.delete")}</span>
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      )}
                    </div>

                    {/* Desktop Slack Floating Hover Action Bar */}
                    {!msg.isDeleted && (
                      <div className="hidden md:flex absolute right-3 -top-3 opacity-0 pointer-events-none group-hover/msg:opacity-100 group-hover/msg:pointer-events-auto group-focus-within/msg:opacity-100 group-focus-within/msg:pointer-events-auto transition-opacity items-center gap-0.5 bg-card border border-border/80 rounded-lg shadow-md px-1 py-0.5 z-10 backdrop-blur-xs">
                        {QUICK_REACTIONS.slice(0, 3).map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => onToggleReaction(msg.id, emoji)}
                            className="h-7 w-7 rounded-md hover:bg-muted flex items-center justify-center text-sm transition-transform active:scale-90"
                            title={t("miniChat.react")}
                            aria-label={t("miniChat.reactWith", { emoji })}
                          >
                            {emoji}
                          </button>
                        ))}

                        <button
                          type="button"
                          onClick={() => onReply(msg)}
                          className="h-7 w-7 rounded-md hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                          title={t("miniChat.reply")}
                          aria-label={t("miniChat.reply")}
                        >
                          <ArrowBendUpLeft className="h-3.5 w-3.5" />
                        </button>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="h-7 w-7 rounded-md hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                              title={t("miniChat.moreActions")}
                              aria-label={t("miniChat.moreActions")}
                            >
                              <MoreVertical className="h-3.5 w-3.5" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40 rounded-xl p-1 shadow-lg">
                            <DropdownMenuItem
                              onClick={() => onCopyText(msg.content)}
                              className="gap-2 cursor-pointer text-xs"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              <span>{t("miniChat.copyText")}</span>
                            </DropdownMenuItem>
                            {onTogglePin && (
                              <DropdownMenuItem
                                onClick={() => onTogglePin(msg)}
                                className="gap-2 cursor-pointer text-xs"
                              >
                                <Pin className="h-3.5 w-3.5" weight={msg.isPinned ? "fill" : "regular"} />
                                <span>{msg.isPinned ? "Désépingler" : "Épingler"}</span>
                              </DropdownMenuItem>
                            )}
                            {canEdit && (
                              <DropdownMenuItem
                                onClick={() => onStartEdit(msg)}
                                className="gap-2 cursor-pointer text-xs"
                              >
                                <PencilSimple className="h-3.5 w-3.5" />
                                <span>{t("miniChat.editTimeLimit")}</span>
                              </DropdownMenuItem>
                            )}
                            {canDelete && (
                              <DropdownMenuItem
                                onClick={() => onDeleteMessage(msg.id)}
                                className="gap-2 cursor-pointer text-xs text-destructive focus:text-destructive"
                              >
                                <Trash className="h-3.5 w-3.5" />
                                <span>{t("miniChat.delete")}</span>
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            })}

          <div ref={bottomRef} className="h-2" />
        </div>
      </div>

      {/* Floating Scroll to Bottom Button */}
      {showScrollBottom && (
        <button
          type="button"
          onClick={() => onScrollToBottom("smooth")}
          className="absolute right-4 bottom-28 z-20 h-9 w-9 rounded-full bg-card border border-border shadow-md flex items-center justify-center text-foreground hover:bg-muted transition-all active:scale-95"
          title={t("miniChat.scrollBottom")}
        >
          <ArrowDown className="h-4 w-4" />
        </button>
      )}
    </>
  );
}
