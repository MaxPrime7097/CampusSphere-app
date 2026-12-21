import React, { createContext, useContext, useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useToast } from "@/hooks/use-toast";
import {
  downloadResource,
  downloadFolderZip,
  NATIVE_DOWNLOAD_THRESHOLD_BYTES,
} from "@/services/api/resources.api";

export interface DownloadQueueItem {
  id: string;
  kind: "resource" | "folder";
  targetId: string;
  title: string;
  knownSize?: number | null;
  loadedBytes: number;
  totalBytes: number | null;
  progress: number | null; // 0 - 100, or null when indeterminate (e.g. streamed ZIP)
  retrying?: { attempt: number; maxAttempts: number } | null;
  mode?: "stream" | "native";
  status: "queued" | "downloading" | "completed" | "error";
  error?: string;
  createdAt: number;
}

export interface EnqueueResourceDownloadInput {
  resourceId: string | number;
  title: string;
  fileSize?: number | string | null;
  forceNative?: boolean;
}

export interface EnqueueFolderDownloadInput {
  folderId: string | number;
  name: string;
  totalSize?: number | null;
  forceNative?: boolean;
}

interface DownloadQueueContextValue {
  items: DownloadQueueItem[];
  isDockOpen: boolean;
  setIsDockOpen: (open: boolean) => void;
  toggleDock: () => void;
  enqueueResourceDownload: (input: EnqueueResourceDownloadInput) => void;
  enqueueFolderDownload: (input: EnqueueFolderDownloadInput) => void;
  cancelItem: (id: string) => void;
  retryItem: (id: string, options?: { forceNative?: boolean }) => void;
  removeItem: (id: string) => void;
  clearCompleted: () => void;
  isDownloadingResource: (resourceId: string | number) => boolean;
  isDownloadingFolder: (folderId: string | number) => boolean;
  isProcessing: boolean;
  activeCount: number;
  completedCount: number;
  errorCount: number;
  overallProgress: number;
}

const DownloadQueueContext = createContext<DownloadQueueContextValue | null>(null);

const MAX_CONCURRENT_DOWNLOADS = 3;

function parseByteSize(raw?: number | string | null): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) {
      const n = Number(trimmed);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
    const match = trimmed.match(/^([\d.,]+)\s*(o|b|ko|kb|mo|mb|go|gb)$/i);
    if (match) {
      const val = parseFloat(match[1].replace(",", "."));
      const unit = match[2].toLowerCase();
      if (!Number.isFinite(val)) return null;
      if (unit === "ko" || unit === "kb") return Math.round(val * 1024);
      if (unit === "mo" || unit === "mb") return Math.round(val * 1024 * 1024);
      if (unit === "go" || unit === "gb") return Math.round(val * 1024 * 1024 * 1024);
      return Math.round(val);
    }
  }
  return null;
}

export function DownloadQueueProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<DownloadQueueItem[]>([]);
  const [isDockOpen, setIsDockOpen] = useState(false);
  const { toast } = useToast();

  const activeControllersRef = useRef<Map<string, AbortController>>(new Map());
  const processingIdsRef = useRef<Set<string>>(new Set());
  const forceNativeIdsRef = useRef<Set<string>>(new Set());
  const itemsRef = useRef<DownloadQueueItem[]>(items);
  itemsRef.current = items;

  const toggleDock = useCallback(() => {
    setIsDockOpen((prev) => !prev);
  }, []);

  const enqueueResourceDownload = useCallback(
    (input: EnqueueResourceDownloadInput) => {
      const targetId = String(input.resourceId);
      const knownSize = parseByteSize(input.fileSize);
      const existingActive = itemsRef.current.find(
        (it) =>
          it.kind === "resource" &&
          it.targetId === targetId &&
          (it.status === "queued" || it.status === "downloading"),
      );

      setIsDockOpen(true);
      if (existingActive) return;

      const id = `download-res-${targetId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (input.forceNative) {
        forceNativeIdsRef.current.add(id);
      }

      const item: DownloadQueueItem = {
        id,
        kind: "resource",
        targetId,
        title: input.title || `Ressource #${targetId}`,
        knownSize,
        loadedBytes: 0,
        totalBytes: knownSize,
        progress: knownSize ? 0 : null,
        mode:
          input.forceNative || (knownSize && knownSize >= NATIVE_DOWNLOAD_THRESHOLD_BYTES)
            ? "native"
            : "stream",
        status: "queued",
        createdAt: Date.now(),
      };

      setItems((prev) => {
        const alreadyActive = prev.some(
          (it) =>
            it.kind === "resource" &&
            it.targetId === targetId &&
            (it.status === "queued" || it.status === "downloading"),
        );
        return alreadyActive ? prev : [...prev, item];
      });

      toast({
        title: "Téléchargement lancé",
        description:
          knownSize && knownSize >= NATIVE_DOWNLOAD_THRESHOLD_BYTES
            ? `"${input.title}" est pris en charge directement par le navigateur (gros fichier).`
            : `"${input.title}" continue en arrière-plan. Vous pouvez naviguer librement.`,
        duration: 2500,
      });
    },
    [toast],
  );

  const enqueueFolderDownload = useCallback(
    (input: EnqueueFolderDownloadInput) => {
      const targetId = String(input.folderId);
      const knownSize = parseByteSize(input.totalSize);
      const existingActive = itemsRef.current.find(
        (it) =>
          it.kind === "folder" &&
          it.targetId === targetId &&
          (it.status === "queued" || it.status === "downloading"),
      );

      setIsDockOpen(true);
      if (existingActive) return;

      const id = `download-fld-${targetId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      if (input.forceNative) {
        forceNativeIdsRef.current.add(id);
      }

      const item: DownloadQueueItem = {
        id,
        kind: "folder",
        targetId,
        title: `${input.name}.zip`,
        knownSize,
        loadedBytes: 0,
        totalBytes: knownSize,
        progress: null,
        mode:
          input.forceNative || (knownSize && knownSize >= NATIVE_DOWNLOAD_THRESHOLD_BYTES)
            ? "native"
            : "stream",
        status: "queued",
        createdAt: Date.now(),
      };

      setItems((prev) => {
        const alreadyActive = prev.some(
          (it) =>
            it.kind === "folder" &&
            it.targetId === targetId &&
            (it.status === "queued" || it.status === "downloading"),
        );
        return alreadyActive ? prev : [...prev, item];
      });

      toast({
        title: "Téléchargement du dossier lancé",
        description: `"${input.name}.zip" continue en arrière-plan.`,
        duration: 2500,
      });
    },
    [toast],
  );

  const cancelItem = useCallback((id: string) => {
    const controller = activeControllersRef.current.get(id);
    if (controller) {
      controller.abort();
      activeControllersRef.current.delete(id);
    }
    processingIdsRef.current.delete(id);
    forceNativeIdsRef.current.delete(id);
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const removeItem = useCallback(
    (id: string) => {
      cancelItem(id);
    },
    [cancelItem],
  );

  const retryItem = useCallback((id: string, options?: { forceNative?: boolean }) => {
    if (options?.forceNative) {
      forceNativeIdsRef.current.add(id);
    }
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: "queued",
              loadedBytes: 0,
              progress: item.totalBytes ? 0 : null,
              retrying: null,
              error: undefined,
            }
          : item,
      ),
    );
  }, []);

  const clearCompleted = useCallback(() => {
    setItems((prev) => prev.filter((item) => item.status !== "completed"));
  }, []);

  // Background download worker
  useEffect(() => {
    const activeNow = processingIdsRef.current.size;
    const availableSlots = MAX_CONCURRENT_DOWNLOADS - activeNow;
    if (availableSlots <= 0) return;

    const nextQueued = items
      .filter((item) => item.status === "queued" && !processingIdsRef.current.has(item.id))
      .slice(0, availableSlots);

    if (nextQueued.length === 0) return;

    for (const item of nextQueued) {
      const itemId = item.id;
      processingIdsRef.current.add(itemId);

      const controller = new AbortController();
      activeControllersRef.current.set(itemId, controller);

      setItems((prev) =>
        prev.map((it) =>
          it.id === itemId
            ? { ...it, status: "downloading", loadedBytes: 0, progress: it.totalBytes ? 0 : null, error: undefined }
            : it,
        ),
      );

      const onProgress = (info: {
        loaded: number;
        total: number | null;
        percent: number | null;
        retrying?: { attempt: number; maxAttempts: number } | null;
      }) => {
        setItems((prev) =>
          prev.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  loadedBytes: info.loaded,
                  totalBytes: info.total ?? it.totalBytes,
                  progress: info.percent,
                  retrying: info.retrying ?? null,
                }
              : it,
          ),
        );
      };

      const forceNative = forceNativeIdsRef.current.has(itemId);

      const runner =
        item.kind === "folder"
          ? downloadFolderZip(item.targetId, item.title.replace(/\.zip$/i, ""), undefined, {
              triggerDownload: true,
              signal: controller.signal,
              onProgress,
              knownSize: item.knownSize,
              forceNative,
            })
          : downloadResource(item.targetId, undefined, {
              triggerDownload: true,
              signal: controller.signal,
              onProgress,
              knownSize: item.knownSize,
              forceNative,
            });

      runner
        .then((res) => {
          activeControllersRef.current.delete(itemId);
          processingIdsRef.current.delete(itemId);
          forceNativeIdsRef.current.delete(itemId);

          setItems((prev) =>
            prev.map((it): DownloadQueueItem =>
              it.id === itemId
                ? {
                    ...it,
                    status: "completed",
                    mode: res.mode,
                    progress: 100,
                    retrying: null,
                    title: it.title || res.filename,
                  }
                : it,
            ),
          );
        })
        .catch((err: any) => {
          activeControllersRef.current.delete(itemId);
          processingIdsRef.current.delete(itemId);
          forceNativeIdsRef.current.delete(itemId);

          if (err?.name === "AbortError") {
            return;
          }

          const errorMessage = err?.message || "Erreur de téléchargement";
          setItems((prev) =>
            prev.map((it): DownloadQueueItem =>
              it.id === itemId ? { ...it, status: "error", retrying: null, error: errorMessage } : it,
            ),
          );

          toast({
            title: "Échec du téléchargement",
            description: `Impossible de télécharger "${item.title}": ${errorMessage}`,
            variant: "destructive",
            duration: 4000,
          });
        });
    }
  }, [items, toast]);

  const isDownloadingResource = useCallback(
    (resourceId: string | number) => {
      const target = String(resourceId);
      return items.some(
        (it) =>
          it.kind === "resource" &&
          it.targetId === target &&
          (it.status === "queued" || it.status === "downloading"),
      );
    },
    [items],
  );

  const isDownloadingFolder = useCallback(
    (folderId: string | number) => {
      const target = String(folderId);
      return items.some(
        (it) =>
          it.kind === "folder" &&
          it.targetId === target &&
          (it.status === "queued" || it.status === "downloading"),
      );
    },
    [items],
  );

  const activeCount = items.filter((i) => i.status === "downloading" || i.status === "queued").length;
  const completedCount = items.filter((i) => i.status === "completed").length;
  const errorCount = items.filter((i) => i.status === "error").length;
  const isProcessing = activeCount > 0;

  const overallProgress =
    items.length > 0
      ? Math.round(
          items.reduce((acc, curr) => {
            if (curr.status === "completed") return acc + 100;
            return acc + (curr.progress ?? 15);
          }, 0) / items.length,
        )
      : 0;

  const value = useMemo<DownloadQueueContextValue>(
    () => ({
      items,
      isDockOpen,
      setIsDockOpen,
      toggleDock,
      enqueueResourceDownload,
      enqueueFolderDownload,
      cancelItem,
      retryItem,
      removeItem,
      clearCompleted,
      isDownloadingResource,
      isDownloadingFolder,
      isProcessing,
      activeCount,
      completedCount,
      errorCount,
      overallProgress,
    }),
    [
      items,
      isDockOpen,
      toggleDock,
      enqueueResourceDownload,
      enqueueFolderDownload,
      cancelItem,
      retryItem,
      removeItem,
      clearCompleted,
      isDownloadingResource,
      isDownloadingFolder,
      isProcessing,
      activeCount,
      completedCount,
      errorCount,
      overallProgress,
    ],
  );

  return <DownloadQueueContext.Provider value={value}>{children}</DownloadQueueContext.Provider>;
}

export function useDownloadQueue(): DownloadQueueContextValue {
  const context = useContext(DownloadQueueContext);
  if (!context) {
    throw new Error("useDownloadQueue must be used within a DownloadQueueProvider");
  }
  return context;
}
