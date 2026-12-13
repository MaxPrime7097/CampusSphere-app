import { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { consumePendingSharedFile } from "@cs/mobile";
import {
  Upload,
  Spinner as Loader2,
  Check,
  CaretDown as ChevronDown,
  CaretUp as ChevronUp,
  SlidersHorizontal,
  FolderSimple as FolderIcon,
  Trash,
  Plus,
  BookOpen,
  GraduationCap,
  FolderSimple as FolderGit2,
  BookBookmark,
  Notepad,
  Question as QuestionMark,
  FileZip,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import {
  RESOURCE_TYPE_OPTIONS,
  RESOURCE_TYPE_DISPLAY,
  type CanonicalResourceType,
} from "@/constants/resourceTypes";
import {
  MAX_RESOURCE_FILE_SIZE,
  MAX_RESOURCE_FILE_SIZE_LABEL,
  MAX_RESOURCES_PER_FOLDER,
  BOOK_FILE_EXTENSIONS_REGEX,
  ACCEPTED_RESOURCE_FILE_EXTENSIONS,
} from "@/constants/resourceUpload";
import { listFolders, type ResourceFolder } from "@/services/api";
import { compressImageFile } from "@/lib/imageCompression";
import { compressFolderToZip } from "@/lib/folderCompression";
import { useUploadQueue } from "@/contexts/UploadQueueContext";
import { cn, formatFileSize } from "@/lib/utils";

const cleanFileNameToTitle = (filename: string): string => {
  const rawName = filename.substring(0, filename.lastIndexOf(".")) || filename;
  const cleaned = rawName.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return filename;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
};

function getCategoryIcon(type: CanonicalResourceType, className = "h-4 w-4") {
  switch (type) {
    case "course_notes":
      return <BookOpen className={className} />;
    case "td_tp":
      return <Notepad className={className} />;
    case "exams":
      return <GraduationCap className={className} />;
    case "project":
      return <FolderGit2 className={className} />;
    case "book":
      return <BookBookmark className={className} />;
    default:
      return <QuestionMark className={className} />;
  }
}

/** Recursively read all files from a dropped FileSystemDirectoryEntry (no browser confirm dialog!). */
async function readDirectoryEntryFiles(entry: any, prefix = ""): Promise<File[]> {
  if (!entry) return [];
  if (entry.isFile) {
    return new Promise((resolve) => {
      entry.file(
        (file: File) => {
          const relPath = prefix ? `${prefix}/${file.name}` : file.name;
          try {
            Object.defineProperty(file, "webkitRelativePath", {
              value: relPath,
              configurable: true,
            });
          } catch {
            // Ignore read-only property on some browsers
          }
          resolve([file]);
        },
        () => resolve([]),
      );
    });
  }
  if (entry.isDirectory) {
    const dirPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
    const reader = entry.createReader();
    const allEntries: any[] = [];
    const readBatch = (): Promise<any[]> =>
      new Promise((resolve) => {
        reader.readEntries(
          (entries: any[]) => resolve(entries || []),
          () => resolve([]),
        );
      });

    while (true) {
      const batch = await readBatch();
      if (batch.length === 0) break;
      allEntries.push(...batch);
    }

    const nestedFiles: File[] = [];
    for (const child of allEntries) {
      const childFiles = await readDirectoryEntryFiles(child, dirPrefix);
      nestedFiles.push(...childFiles);
    }
    return nestedFiles;
  }
  return [];
}

export interface StagedResourceFile {
  id: string;
  file: File;
  title: string;
  type: CanonicalResourceType;
  description: string;
  tagsInput: string;
  isExpanded?: boolean;
}

interface UploadResourceModalProps {
  children?: React.ReactNode;
  onResourceUploaded?: (resource?: unknown) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function UploadResourceModal({
  children,
  onResourceUploaded,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
}: UploadResourceModalProps) {
  const { t } = useTranslation("resources");
  const { toast } = useToast();
  const { enqueueItems } = useUploadQueue();

  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = setControlledOpen ?? setInternalOpen;

  // Staging list
  const [stagedFiles, setStagedFiles] = useState<StagedResourceFile[]>([]);

  // Batch defaults
  const [defaultType, setDefaultType] = useState<CanonicalResourceType>("course_notes");
  const [batchSubject, setBatchSubject] = useState("");
  const [batchVisibility, setBatchVisibility] = useState("public");
  const [batchAudience, setBatchAudience] = useState("all");
  const [selectedFolderId, setSelectedFolderId] = useState("");
  const [folders, setFolders] = useState<ResourceFolder[]>([]);
  const [showBatchOptions, setShowBatchOptions] = useState(false);

  // Native in-app confirmation dialogs (no browser window.confirm)
  const [showPublishConfirm, setShowPublishConfirm] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // Drag and compression state
  const [isDragOver, setIsDragOver] = useState(false);
  const [isCompressingFolder, setIsCompressingFolder] = useState(false);
  const [compressingFolderName, setCompressingFolderName] = useState("");
  const [compressionProgress, setCompressionProgress] = useState(0);

  // Hidden inputs & refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const batchOptionsRef = useRef<HTMLDivElement>(null);

  // Load user folders & auto-stage any file received via Android Share Target
  useEffect(() => {
    if (open) {
      listFolders().then(setFolders).catch((): void => {});
      const incomingShared = consumePendingSharedFile();
      if (incomingShared) {
        const inferredType: CanonicalResourceType = BOOK_FILE_EXTENSIONS_REGEX.test(incomingShared.name)
          ? "book"
          : defaultType;
        setStagedFiles((prev) => [
          ...prev,
          {
            id: `shared-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            file: incomingShared,
            title: cleanFileNameToTitle(incomingShared.name),
            type: inferredType,
            description: "",
            tagsInput: "",
            isExpanded: true,
          },
        ]);
      }
    }
  }, [open, defaultType]);

  // Smoothly scroll batch options into view when toggled open
  useEffect(() => {
    if (showBatchOptions) {
      window.setTimeout(() => {
        batchOptionsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 60);
    }
  }, [showBatchOptions]);

  const resetForm = () => {
    setStagedFiles([]);
    setDefaultType("course_notes");
    setBatchSubject("");
    setShowBatchOptions(false);
    setSelectedFolderId("");
    setBatchVisibility("public");
    setBatchAudience("all");
    setIsCompressingFolder(false);
    setShowPublishConfirm(false);
    setShowClearConfirm(false);
    setShowDiscardConfirm(false);
  };

  const handleModalOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && stagedFiles.length > 0 && !isCompressingFolder) {
      setShowDiscardConfirm(true);
      return;
    }
    if (!nextOpen) {
      resetForm();
    }
    setOpen(nextOpen);
  };

  const addFilesToStaging = async (filesToAdd: File[]) => {
    const newItems: StagedResourceFile[] = [];

    for (let f of filesToAdd) {
      if (f.size > MAX_RESOURCE_FILE_SIZE) {
        toast({
          variant: "destructive",
          title: t("uploadResource.fileTooLargeTitle"),
          description: `"${f.name}" dépasse la limite de ${MAX_RESOURCE_FILE_SIZE_LABEL}.`,
        });
        continue;
      }

      if (f.type.startsWith("image/")) {
        f = await compressImageFile(f);
      }

      const detectedType: CanonicalResourceType = BOOK_FILE_EXTENSIONS_REGEX.test(f.name)
        ? "book"
        : defaultType;

      newItems.push({
        id: `staged-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file: f,
        title: cleanFileNameToTitle(f.name),
        type: detectedType,
        description: "",
        tagsInput: "",
        isExpanded: false,
      });
    }

    if (newItems.length > 0) {
      setStagedFiles((prev) => [...prev, ...newItems]);
      toast({
        title: `${newItems.length} fichier(s) ajouté(s)`,
        description: "Vous pouvez personnaliser la catégorie et le titre de chaque fichier.",
      });
    }
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void addFilesToStaging(Array.from(e.target.files));
      e.target.value = "";
    }
  };

  const compressAndStageFolder = async (files: FileList | File[]) => {
    try {
      setIsCompressingFolder(true);
      setCompressionProgress(0);

      const result = await compressFolderToZip(files, (percent, curFile) => {
        setCompressionProgress(percent);
        if (curFile) setCompressingFolderName(curFile);
      });

      setIsCompressingFolder(false);

      const zipFile = result.zipFile;
      const stagedZip: StagedResourceFile = {
        id: `staged-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file: zipFile,
        title: cleanFileNameToTitle(result.folderName),
        type: "project",
        description: `Archive contenant ${result.totalFiles} fichier(s) du dossier "${result.folderName}".`,
        tagsInput: "archive, dossier",
        isExpanded: false,
      };

      setStagedFiles((prev) => [...prev, stagedZip]);

      toast({
        title: "Dossier compressé avec succès !",
        description: `"${zipFile.name}" (${formatFileSize(zipFile.size)}) est prêt à être téléversé.`,
      });
    } catch (err: any) {
      setIsCompressingFolder(false);
      toast({
        variant: "destructive",
        title: "Erreur de compression",
        description: err?.message || "Impossible de compresser le dossier sélectionné.",
      });
    }
  };

  const handleFolderSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await compressAndStageFolder(files);
    e.target.value = "";
  };

  // Drag & drop handlers (including real recursive folder drop without browser prompt!)
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    const items = e.dataTransfer.items;
    if (items && items.length > 0) {
      const normalFiles: File[] = [];
      const directoryEntries: any[] = [];

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === "file") {
          const entry = (item as any).webkitGetAsEntry?.();
          if (entry && entry.isDirectory) {
            directoryEntries.push(entry);
          } else {
            const file = item.getAsFile();
            if (file) normalFiles.push(file);
          }
        }
      }

      if (normalFiles.length > 0) {
        await addFilesToStaging(normalFiles);
      }

      for (const dirEntry of directoryEntries) {
        const folderFiles = await readDirectoryEntryFiles(dirEntry);
        if (folderFiles.length > 0) {
          await compressAndStageFolder(folderFiles);
        }
      }
    } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await addFilesToStaging(Array.from(e.dataTransfer.files));
    }
  };

  // Staged item updates
  const updateStagedItem = (id: string, updates: Partial<StagedResourceFile>) => {
    setStagedFiles((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updates } : item)),
    );
  };

  const removeStagedItem = (id: string) => {
    setStagedFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const applyCategoryToAll = () => {
    setStagedFiles((prev) => prev.map((item) => ({ ...item, type: defaultType })));
    toast({
      title: "Catégorie appliquée à tous",
      description: `Tous les fichiers sont maintenant catégorisés en : ${RESOURCE_TYPE_DISPLAY[defaultType]}.`,
    });
  };

  const selectedFolderObj = folders.find((f) => String(f.id) === selectedFolderId);
  const selectedFolderCount = Number(selectedFolderObj?.resource_count || 0);
  const folderWouldOverflow =
    Boolean(selectedFolderObj) && selectedFolderCount + stagedFiles.length > MAX_RESOURCES_PER_FOLDER;

  const validateBeforePublish = (): boolean => {
    if (stagedFiles.length === 0) {
      toast({ variant: "destructive", title: "Veuillez sélectionner au moins un fichier." });
      return false;
    }

    const invalidItem = stagedFiles.find((item) => !item.title.trim());
    if (invalidItem) {
      toast({
        variant: "destructive",
        title: "Titre requis",
        description: `Le fichier "${invalidItem.file.name}" doit avoir un titre.`,
      });
      return false;
    }

    if (folderWouldOverflow && selectedFolderObj) {
      const remaining = Math.max(0, MAX_RESOURCES_PER_FOLDER - selectedFolderCount);
      toast({
        variant: "destructive",
        title: "Dossier presque plein",
        description: `Le dossier "${selectedFolderObj.name}" ne peut accepter que ${remaining} fichier(s) supplémentaire(s) (limite : ${MAX_RESOURCES_PER_FOLDER}).`,
      });
      return false;
    }

    return true;
  };

  const requestPublish = () => {
    if (!validateBeforePublish()) return;
    setShowPublishConfirm(true);
  };

  // Soumission effective vers la file de téléversement en tâche de fond
  const confirmAndSubmit = () => {
    if (!validateBeforePublish()) {
      setShowPublishConfirm(false);
      return;
    }

    const cleanFolderId =
      selectedFolderId && selectedFolderId !== "none" ? selectedFolderId : undefined;
    const cleanSubject = batchSubject.trim() || undefined;

    const payload = stagedFiles.map((item) => ({
      file: item.file,
      title: item.title.trim(),
      type: item.type,
      description: item.description.trim(),
      tags: item.tagsInput
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      subject: cleanSubject,
      visibility: batchVisibility,
      audience: batchAudience,
      folderId: cleanFolderId,
    }));

    enqueueItems(payload);

    if (onResourceUploaded) {
      onResourceUploaded();
    }

    resetForm();
    setOpen(false);
  };

  const totalBatchSize = stagedFiles.reduce((acc, curr) => acc + curr.file.size, 0);

  const visibilities = [
    { value: "public", label: t("uploadResource.visibilities.public", { defaultValue: "Public" }) },
    { value: "university", label: t("uploadResource.visibilities.university", { defaultValue: "Université uniquement" }) },
    { value: "friends", label: t("uploadResource.visibilities.friends", { defaultValue: "Amis uniquement" }) },
  ];

  const audiences = [
    { value: "all", label: "Tous publics" },
    { value: "b1/h1", label: "BTS 1 / HND 1" },
    { value: "b2/h2", label: "BTS 2 / HND 2" },
    { value: "l1/h1", label: "Licence 1 / Bachelor 1" },
    { value: "l2/b2", label: "Licence 2 / Bachelor 2" },
    { value: "l3/b3", label: "Licence 3 / Bachelor 3" },
    { value: "m1", label: "Master 1" },
    { value: "m2", label: "Master 2" },
    { value: "doc", label: "Doctorat / Recherche" },
  ];

  const activeVisibilityLabel = visibilities.find((v) => v.value === batchVisibility)?.label || "Public";
  const activeAudienceLabel = audiences.find((a) => a.value === batchAudience)?.label || "Tous publics";
  const hasCustomBatchOptions =
    batchVisibility !== "public" ||
    batchAudience !== "all" ||
    Boolean(batchSubject.trim()) ||
    Boolean(selectedFolderId);

  return (
    <>
      <Dialog open={open} onOpenChange={handleModalOpenChange}>
        {children ? <DialogTrigger asChild>{children}</DialogTrigger> : null}
        <DialogContent className="max-w-2xl max-h-[92vh] overflow-hidden flex flex-col p-0 gap-0 rounded-2xl border-border/80">
          {/* Header */}
          <DialogHeader className="p-5 pb-3 border-b border-border/60">
            <div className="flex items-center justify-between pr-6">
              <DialogTitle className="flex items-center gap-2 text-base font-semibold">
                <Upload className="h-5 w-5 text-primary" />
                Téléverser des ressources
              </DialogTitle>
              {stagedFiles.length > 0 && (
                <Badge variant="secondary" className="text-xs px-2.5 py-0.5 rounded-full font-medium">
                  {stagedFiles.length} fichier(s) · {formatFileSize(totalBatchSize)}
                </Badge>
              )}
            </div>
            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
              Sélectionnez un ou plusieurs fichiers ou glissez un dossier complet. Le téléversement continue en arrière-plan.
            </DialogDescription>
          </DialogHeader>

          {/* Corps défilable */}
          <div className="p-5 overflow-y-auto flex-1 space-y-4">
            {/* Dropzone & Actions de sélection */}
            <div
              className={cn(
                "border-2 border-dashed rounded-2xl p-4 sm:p-5 text-center transition-all",
                isDragOver
                  ? "border-primary bg-primary/10 scale-[0.99]"
                  : "border-border/80 hover:border-primary/40 bg-muted/10",
              )}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              {isCompressingFolder ? (
                <div className="py-4 space-y-3">
                  <Loader2 className="h-8 w-8 text-primary animate-spin mx-auto" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Compression du dossier en cours... {compressionProgress}%
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                      {compressingFolderName || "Traitement des fichiers..."}
                    </p>
                  </div>
                  <Progress value={compressionProgress} className="h-1.5 w-64 max-w-full mx-auto" />
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <div className="h-10 w-10 rounded-xl bg-muted/80 flex items-center justify-center">
                      <Upload className="h-5 w-5 text-foreground/80" />
                    </div>
                    <div className="h-10 w-10 rounded-xl bg-muted/80 flex items-center justify-center">
                      <FolderIcon className="h-5 w-5 text-foreground/80" />
                    </div>
                  </div>

                  <div>
                    <p className="text-xs sm:text-sm font-medium text-foreground">
                      Glissez-déposez vos fichiers ou un dossier ici, ou choisissez une option :
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Formats acceptés : PDF, EPUB, MOBI, DJVU, Word, Excel, PPT, ZIP, Code, Images — max {MAX_RESOURCE_FILE_SIZE_LABEL}
                    </p>
                  </div>

                  <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-8 text-xs font-medium gap-1.5 cursor-pointer rounded-lg"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Parcourir des fichiers
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => folderInputRef.current?.click()}
                      className="h-8 text-xs font-medium gap-1.5 cursor-pointer rounded-lg border-primary/30 hover:border-primary text-primary"
                    >
                      <FileZip className="h-4 w-4" />
                      Importer un dossier (.zip auto)
                    </Button>
                  </div>

                  {/* Hidden input for files */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleFilesSelected}
                    accept={ACCEPTED_RESOURCE_FILE_EXTENSIONS}
                  />

                  {/* Hidden input for folder (webkitdirectory) */}
                  <input
                    ref={folderInputRef}
                    type="file"
                    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
                    // @ts-ignore
                    webkitdirectory=""
                    directory=""
                    multiple
                    className="hidden"
                    onChange={handleFolderSelected}
                  />
                </div>
              )}
            </div>

            {/* Staged Files List */}
            {stagedFiles.length > 0 && (
              <div className="space-y-3">
                {/* Batch category shortcut bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-muted/30 border border-border/60 text-xs">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="text-muted-foreground font-medium shrink-0">Catégorie :</span>
                    <Select
                      value={defaultType}
                      onValueChange={(val) => setDefaultType(val as CanonicalResourceType)}
                    >
                      <SelectTrigger className="h-7 text-xs w-[140px] sm:w-[155px] bg-background">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {RESOURCE_TYPE_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value} className="text-xs">
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {stagedFiles.length > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={applyCategoryToAll}
                        className="h-7 text-[11px] px-2.5 rounded-lg"
                      >
                        Appliquer à tous
                      </Button>
                    )}
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowClearConfirm(true)}
                    className="h-7 text-[11px] text-muted-foreground hover:text-destructive px-2"
                  >
                    Tout vider
                  </Button>
                </div>

                {/* Items List */}
                <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                  {stagedFiles.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-border/70 bg-card p-3 space-y-2.5 transition-all shadow-sm hover:border-border"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center shrink-0 mt-0.5 border border-border/40 text-primary">
                          {getCategoryIcon(item.type, "h-5 w-5")}
                        </div>

                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-muted-foreground truncate" title={item.file.name}>
                              {item.file.name}
                            </span>
                            <span className="text-[10px] font-mono text-muted-foreground/80 shrink-0">
                              {formatFileSize(item.file.size)}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <div className="sm:col-span-7">
                              <Input
                                value={item.title}
                                onChange={(e) => updateStagedItem(item.id, { title: e.target.value })}
                                placeholder="Titre de la ressource *"
                                className="h-8 text-xs font-medium"
                              />
                            </div>
                            <div className="sm:col-span-5">
                              <Select
                                value={item.type}
                                onValueChange={(val) =>
                                  updateStagedItem(item.id, { type: val as CanonicalResourceType })
                                }
                              >
                                <SelectTrigger className="h-8 text-xs bg-muted/40">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {RESOURCE_TYPE_OPTIONS.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeStagedItem(item.id)}
                          className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0 rounded-lg"
                          title="Retirer ce fichier"
                        >
                          <Trash className="h-4 w-4" />
                        </Button>
                      </div>

                      {/* Optional Expand for Description & Tags */}
                      <div className="pt-0.5">
                        <button
                          type="button"
                          onClick={() => updateStagedItem(item.id, { isExpanded: !item.isExpanded })}
                          className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer font-medium"
                        >
                          {item.isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                          {item.isExpanded ? "Moins de détails" : "Ajouter une description / tags"}
                        </button>

                        {item.isExpanded && (
                          <div className="mt-2 space-y-2 pt-2 border-t border-border/40 text-xs">
                            <Textarea
                              placeholder="Description spécifique à ce document (facultatif)..."
                              value={item.description}
                              onChange={(e) => updateStagedItem(item.id, { description: e.target.value })}
                              rows={2}
                              className="text-xs resize-none min-h-[50px]"
                            />
                            <Input
                              placeholder="Tags séparés par des virgules (ex: algebre, td1, thermo)..."
                              value={item.tagsInput}
                              onChange={(e) => updateStagedItem(item.id, { tagsInput: e.target.value })}
                              className="h-7 text-xs"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Batch Options (Matière, Dossier, Visibilité, Niveau) */}
            <div ref={batchOptionsRef} className="pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowBatchOptions((v) => !v)}
                  className={cn(
                    "text-xs font-semibold tracking-tight h-8 px-3 rounded-full gap-1.5 transition-all border",
                    showBatchOptions || hasCustomBatchOptions
                      ? "bg-muted text-foreground border-primary/40"
                      : "text-muted-foreground hover:text-foreground border-border/40",
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Paramètres du lot</span>
                  {showBatchOptions ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </Button>

                {/* Compact summary pills of active batch settings */}
                <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-muted-foreground">
                  <Badge variant="outline" className="text-[10px] font-normal py-0 h-5">
                    {activeVisibilityLabel}
                  </Badge>
                  {batchAudience !== "all" && (
                    <Badge variant="outline" className="text-[10px] font-normal py-0 h-5">
                      {activeAudienceLabel}
                    </Badge>
                  )}
                  {batchSubject.trim() && (
                    <Badge variant="outline" className="text-[10px] font-normal py-0 h-5 max-w-[140px] truncate">
                      {batchSubject.trim()}
                    </Badge>
                  )}
                  {selectedFolderObj && (
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] font-normal py-0 h-5 max-w-[150px] truncate",
                        folderWouldOverflow && "border-destructive text-destructive",
                      )}
                    >
                      📁 {selectedFolderObj.name}
                    </Badge>
                  )}
                </div>
              </div>

              {showBatchOptions && (
                <div className="space-y-3 p-3.5 mt-2.5 rounded-xl border border-border/60 bg-muted/15 animate-in fade-in duration-150">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="batch-subject" className="text-xs font-medium">
                        Matière / Discipline (optionnel)
                      </Label>
                      <Input
                        id="batch-subject"
                        value={batchSubject}
                        onChange={(e) => setBatchSubject(e.target.value)}
                        placeholder="Ex: Algèbre, Droit civil, Réseaux..."
                        className="mt-1 h-8 text-xs bg-background"
                      />
                    </div>

                    <div>
                      <Label className="text-xs font-medium">Niveau d'études</Label>
                      <Select value={batchAudience} onValueChange={setBatchAudience}>
                        <SelectTrigger className="mt-1 h-8 text-xs bg-background">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {audiences.map((aud) => (
                            <SelectItem key={aud.value} value={aud.value} className="text-xs">
                              {aud.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs font-medium">Visibilité</Label>
                      <Select value={batchVisibility} onValueChange={setBatchVisibility}>
                        <SelectTrigger className="mt-1 h-8 text-xs bg-background">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {visibilities.map((vis) => (
                            <SelectItem key={vis.value} value={vis.value} className="text-xs">
                              {vis.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label className="text-xs font-medium">Ajouter au dossier</Label>
                      <Select
                        value={selectedFolderId || "none"}
                        onValueChange={(val) => setSelectedFolderId(val === "none" ? "" : val)}
                      >
                        <SelectTrigger className="mt-1 h-8 text-xs bg-background">
                          <SelectValue placeholder="Aucun dossier" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none" className="text-xs">
                            Aucun dossier (bibliothèque générale)
                          </SelectItem>
                          {folders.map((f) => {
                            const count = Number(f.resource_count || 0);
                            return (
                              <SelectItem
                                key={f.id}
                                value={String(f.id)}
                                disabled={count >= MAX_RESOURCES_PER_FOLDER}
                                className="text-xs"
                              >
                                {f.name} ({count}/{MAX_RESOURCES_PER_FOLDER})
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {folderWouldOverflow && selectedFolderObj && (
                    <div className="flex items-center gap-2 p-2.5 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-[11px]">
                      <WarningCircle className="h-4 w-4 shrink-0" />
                      <span>
                        Ce dossier contient déjà {selectedFolderCount}/{MAX_RESOURCES_PER_FOLDER} fichiers. Retirez des fichiers ou choisissez un autre dossier.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="p-4 border-t border-border/60 bg-muted/20 flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              className="text-xs h-9 px-4"
              onClick={() => handleModalOpenChange(false)}
            >
              Annuler
            </Button>

            <Button
              type="button"
              className="bg-primary text-primary-foreground hover:bg-primary/90 text-xs sm:text-sm h-9 px-5 gap-2 font-medium"
              onClick={requestPublish}
              disabled={stagedFiles.length === 0 || isCompressingFolder || folderWouldOverflow}
            >
              <Check className="h-4 w-4" />
              {stagedFiles.length <= 1
                ? "Publier en arrière-plan"
                : `Publier (${stagedFiles.length} ressources)`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Native In-App Publish Confirmation Dialog */}
      <AlertDialog open={showPublishConfirm} onOpenChange={setShowPublishConfirm}>
        <AlertDialogContent className="rounded-2xl max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold">
              {stagedFiles.length === 1
                ? "Confirmer le téléversement"
                : `Confirmer le téléversement de ${stagedFiles.length} fichiers`}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2.5 text-xs text-muted-foreground pt-1">
                <p>
                  Le transfert se lancera immédiatement en arrière-plan : vous pourrez continuer à naviguer sur CampusSphere sans l'interrompre.
                </p>
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3 space-y-1.5 text-foreground">
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Fichiers</span>
                    <span className="font-semibold">
                      {stagedFiles.length} ({formatFileSize(totalBatchSize)})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Visibilité</span>
                    <span className="font-medium">{activeVisibilityLabel}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-muted-foreground">Niveau</span>
                    <span className="font-medium">{activeAudienceLabel}</span>
                  </div>
                  {batchSubject.trim() && (
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Matière</span>
                      <span className="font-medium truncate max-w-[180px]">{batchSubject.trim()}</span>
                    </div>
                  )}
                  {selectedFolderObj && (
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">Dossier</span>
                      <span className="font-medium truncate max-w-[180px]">{selectedFolderObj.name}</span>
                    </div>
                  )}
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl text-xs">Modifier</AlertDialogCancel>
            <AlertDialogAction onClick={confirmAndSubmit} className="rounded-xl text-xs font-semibold gap-1.5">
              <Upload className="h-3.5 w-3.5" />
              Lancer le téléversement
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Native In-App Clear All Confirmation Dialog */}
      <AlertDialog open={showClearConfirm} onOpenChange={setShowClearConfirm}>
        <AlertDialogContent className="rounded-2xl max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold">Vider la liste ?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Les {stagedFiles.length} fichier(s) préparés seront retirés de la liste d'envoi.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl text-xs">Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setStagedFiles([]);
                setShowClearConfirm(false);
              }}
              className="rounded-xl text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Tout vider
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Native In-App Discard on Close Confirmation Dialog */}
      <AlertDialog open={showDiscardConfirm} onOpenChange={setShowDiscardConfirm}>
        <AlertDialogContent className="rounded-2xl max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold">Fermer sans publier ?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Vous avez {stagedFiles.length} fichier(s) en attente de publication. Si vous fermez maintenant, votre sélection sera perdue.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl text-xs">Continuer l'édition</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                resetForm();
                setOpen(false);
              }}
              className="rounded-xl text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Fermer et abandonner
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
