import { useEffect, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  ArrowBendUpLeft,
  FileText,
  Image as ImageIcon,
  Spinner as Loader2,
  Microphone,
  Paperclip,
  PaperPlaneTilt as Send,
  Smiley,
  Trash,
  UploadSimple,
  X,
} from "@phosphor-icons/react";
import { EMOJI_CATEGORIES } from "../chatEmojiData";
import { formatAudioTime, formatFileSize } from "../chatFormatters";
import type { Message } from "@/types";
import { LinkPreviewCard, extractFirstUrl } from "./LinkPreviewCard";

interface MiniChatComposerProps {
  sphereName: string;
  textareaRef: RefObject<HTMLTextAreaElement>;
  fileInputRef: RefObject<HTMLInputElement>;
  imageInputRef: RefObject<HTMLInputElement>;
  sphereResourceInputRef: RefObject<HTMLInputElement>;
  replyingTo: Message | null;
  attachedFile: File | null;
  previewUrl: string | null;
  isRecording: boolean;
  recordSeconds: number;
  inputContent: string;
  isSending: boolean;
  isExpanded: boolean;
  isEmojiPickerOpen: boolean;
  selectedEmojiCategory: number;
  onCancelReply: () => void;
  onRemoveAttachment: () => void;
  onCancelRecording: () => void;
  onStopAndSendRecording: () => void;
  onStartRecording: () => void;
  onChangeInputContent: Dispatch<SetStateAction<string>>;
  onSend: () => void;
  onEmojiPickerOpenChange: (open: boolean) => void;
  onSelectEmojiCategory: (idx: number) => void;
}

const EMOJI_CATEGORY_KEYS = ["smileys", "gestures", "hearts", "objects"] as const;

export function MiniChatComposer({
  sphereName,
  textareaRef,
  fileInputRef,
  imageInputRef,
  sphereResourceInputRef,
  replyingTo,
  attachedFile,
  previewUrl,
  isRecording,
  recordSeconds,
  inputContent,
  isSending,
  isExpanded,
  isEmojiPickerOpen,
  selectedEmojiCategory,
  onCancelReply,
  onRemoveAttachment,
  onCancelRecording,
  onStopAndSendRecording,
  onStartRecording,
  onChangeInputContent,
  onSend,
  onEmojiPickerOpenChange,
  onSelectEmojiCategory,
}: MiniChatComposerProps) {
  const { t } = useTranslation("messages");
  const [detectedUrl, setDetectedUrl] = useState<string | null>(null);
  const [dismissedUrl, setDismissedUrl] = useState<string | null>(null);

  useEffect(() => {
    const found = extractFirstUrl(inputContent);
    if (!found) {
      setDetectedUrl(null);
      setDismissedUrl(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setDetectedUrl(found);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [inputContent]);

  return (
    <div className="p-3 border-t bg-card flex flex-col gap-2 flex-shrink-0">
      <div className={isExpanded ? "max-w-5xl mx-auto w-full flex flex-col gap-2" : "flex flex-col gap-2"}>
        {/* Live WhatsApp-style Link Preview before sending */}
        {detectedUrl && dismissedUrl !== detectedUrl && (
          <LinkPreviewCard
            url={detectedUrl}
            compact
            showAutoSaveHint
            onDismiss={() => setDismissedUrl(detectedUrl)}
          />
        )}

        {/* Replying To Banner */}
        {replyingTo && (
          <div className="flex items-center justify-between px-3 py-1.5 bg-muted/40 rounded-lg border border-border/50 text-xs text-muted-foreground animate-in fade-in">
            <div className="flex items-center gap-1.5 truncate">
              <ArrowBendUpLeft className="h-3 w-3 text-primary shrink-0" />
              <span>
                {t("miniChat.replyingTo")} <strong className="text-foreground">{replyingTo.sender}</strong> :
              </span>
              <span className="italic truncate max-w-xs">{replyingTo.content || t("miniChat.fileFallback")}</span>
            </div>
            <button type="button" onClick={onCancelReply} className="hover:text-foreground p-0.5 rounded">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Attached File Preview */}
        {attachedFile && (
          <div className="flex items-center gap-3 p-2 rounded-xl bg-muted/30 border border-border/60 max-w-sm">
            {previewUrl ? (
              attachedFile.type.startsWith("video/") ? (
                <video src={previewUrl} className="h-10 w-10 object-cover rounded-lg border border-border/40" />
              ) : (
                <img
                  src={previewUrl}
                  alt={t("miniChat.previewAlt")}
                  className="h-10 w-10 object-cover rounded-lg border border-border/40"
                />
              )
            ) : (
              <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <FileText className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground truncate">{attachedFile.name}</p>
              <p className="text-[10px] text-muted-foreground">{formatFileSize(attachedFile.size)}</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 rounded-full text-muted-foreground hover:text-destructive"
              onClick={onRemoveAttachment}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Audio Recording State Bar */}
        {isRecording ? (
          <div className="flex items-center justify-between gap-3 bg-destructive/10 border border-destructive/20 rounded-xl px-3.5 py-2 shadow-2xs animate-in fade-in">
            <button
              type="button"
              onClick={onCancelRecording}
              className="h-8 w-8 rounded-full flex items-center justify-center text-destructive hover:bg-destructive/10 transition-colors shrink-0"
              title={t("miniChat.cancelRecording")}
            >
              <Trash className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 flex-1 justify-center">
              <span className="w-2.5 h-2.5 rounded-full bg-destructive animate-ping shrink-0" />
              <span className="text-xs font-mono font-bold text-destructive tabular-nums">
                {formatAudioTime(recordSeconds)}
              </span>
              <span className="text-[11px] text-muted-foreground hidden sm:inline">
                {t("miniChat.recordingVoice")}
              </span>
            </div>

            <button
              type="button"
              onClick={onStopAndSendRecording}
              className="h-8 w-8 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground flex items-center justify-center shadow-2xs transition-transform active:scale-95 shrink-0"
              title={t("miniChat.sendVoice")}
            >
              <Send className="h-3.5 w-3.5" weight="fill" />
            </button>
          </div>
        ) : (
          /* Slack Composer Container */
          <div className="flex flex-col rounded-xl border border-border/80 bg-background focus-within:border-primary/50 focus-within:ring-1 focus-within:ring-primary/20 shadow-2xs transition-all overflow-hidden">
            {/* Textarea */}
            <textarea
              ref={textareaRef}
              value={inputContent}
              onChange={(e) => onChangeInputContent(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  onSend();
                }
              }}
              placeholder={t("miniChat.composerPlaceholder", { name: sphereName })}
              rows={1}
              maxLength={2000}
              className="w-full resize-none bg-transparent px-3.5 py-2 text-xs md:text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none min-h-[38px] max-h-32 scrollbar-thin leading-relaxed"
            />

            {/* Bottom Toolbar Inside Composer */}
            <div className="flex items-center justify-between px-2.5 py-1.5 bg-muted/20 border-t border-border/40">
              {/* Left Attachment Actions */}
              <div className="flex items-center gap-1">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      title={t("miniChat.addFile")}
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" side="top" className="mb-2 rounded-xl p-1.5 shadow-lg">
                    <DropdownMenuItem
                      onClick={() => imageInputRef.current?.click()}
                      className="gap-2.5 cursor-pointer rounded-lg py-2 px-3 text-xs"
                    >
                      <ImageIcon className="h-4 w-4 text-emerald-500" />
                      <span>{t("miniChat.photoOrVideo")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2.5 cursor-pointer rounded-lg py-2 px-3 text-xs"
                    >
                      <FileText className="h-4 w-4 text-blue-500" />
                      <span>{t("miniChat.documentOrFile")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => sphereResourceInputRef.current?.click()}
                      className="gap-2.5 cursor-pointer rounded-lg py-2 px-3 text-xs text-primary font-medium"
                    >
                      <UploadSimple className="h-4 w-4 text-primary" />
                      <span>{t("miniChat.uploadToSphereResources")}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <button
                  type="button"
                  onClick={onStartRecording}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                  title={t("miniChat.recordVoice")}
                >
                  <Microphone className="h-4 w-4" />
                </button>

                <Popover open={isEmojiPickerOpen} onOpenChange={onEmojiPickerOpenChange}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      title={t("miniChat.emojis")}
                    >
                      <Smiley className="h-4 w-4" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    side="top"
                    align="start"
                    className="w-72 sm:w-80 p-2 rounded-2xl shadow-xl border bg-card text-card-foreground mb-2"
                  >
                    <div className="flex items-center justify-between border-b pb-1.5 mb-2 gap-1">
                      {EMOJI_CATEGORIES.map((cat, i) => {
                        const catKey = EMOJI_CATEGORY_KEYS[i];
                        const catTitle = catKey ? t(`input.categories.${catKey}`) : cat.name;
                        return (
                          <button
                            key={cat.name}
                            type="button"
                            onClick={() => onSelectEmojiCategory(i)}
                            className={`text-base h-8 flex-1 rounded-lg flex items-center justify-center transition-colors ${
                              selectedEmojiCategory === i
                                ? "bg-primary/10 text-primary"
                                : "hover:bg-muted text-muted-foreground"
                            }`}
                            title={catTitle}
                          >
                            {cat.icon}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-7 sm:grid-cols-8 gap-1 max-h-48 overflow-y-auto scrollbar-thin p-1">
                      {EMOJI_CATEGORIES[selectedEmojiCategory].emojis.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          className="text-lg h-8 w-8 flex items-center justify-center rounded-lg hover:bg-muted transition-transform hover:scale-115 active:scale-95"
                          onClick={() => {
                            onChangeInputContent((prev) => prev + emoji);
                            if (textareaRef.current) textareaRef.current.focus();
                          }}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              {/* Right Send Action Button */}
              <button
                type="button"
                onClick={onSend}
                disabled={(!inputContent.trim() && !attachedFile) || isSending}
                className="h-8 w-8 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground flex items-center justify-center transition-transform active:scale-95 shadow-2xs disabled:opacity-40 disabled:pointer-events-none"
                title={t("miniChat.sendEnter")}
              >
                {isSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5 ml-0.5" weight="fill" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
