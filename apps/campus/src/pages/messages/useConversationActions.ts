import type { Dispatch, SetStateAction } from "react";
import type { NavigateFunction } from "react-router-dom";
import type { QueryClient } from "@tanstack/react-query";
import {
  addParticipant,
  createPrivateConversation,
  deleteConversation,
  getConversationParticipants,
  leaveConversation,
  markConversationUnread,
  removeConversationAvatar,
  removeParticipant,
  renameConversation,
  uploadConversationAvatar,
} from "@/services/api";
import type { Conversation, ConversationParticipant } from "@/types";
import { mapConversation, unwrapApiData } from "./messageMappers";

export function extractConversationFromResult(result: any) {
  if (result?.data) return result.data;
  return result;
}

interface UseConversationActionsOptions {
  conversationId: string | undefined;
  selectedConv: Conversation | undefined;
  conversations: Conversation[];
  participants: ConversationParticipant[];
  renameValue: string;
  currentUserId?: string | number | null;
  queryClient: QueryClient;
  navigate: NavigateFunction;
  t: (key: string, options?: any) => string;
  toast: (props: any) => any;
  handleMarkAsRead: (targetConvId: string) => void;
  setConversations: Dispatch<SetStateAction<Conversation[]>>;
  setIsCreatingPrivate: Dispatch<SetStateAction<boolean>>;
  setShowNewConversationModal: Dispatch<SetStateAction<boolean>>;
  setConnectionSearch: Dispatch<SetStateAction<string>>;
  setParticipantsDialogOpen: Dispatch<SetStateAction<boolean>>;
  setLoadingParticipants: Dispatch<SetStateAction<boolean>>;
  setParticipants: Dispatch<SetStateAction<ConversationParticipant[]>>;
  setIsUpdatingConversation: Dispatch<SetStateAction<boolean>>;
  setRenameDialogOpen: Dispatch<SetStateAction<boolean>>;
  setPendingParticipantId: Dispatch<SetStateAction<string | null>>;
}

export function useConversationActions({
  conversationId,
  selectedConv,
  conversations,
  participants,
  renameValue,
  currentUserId,
  queryClient,
  navigate,
  t,
  toast,
  handleMarkAsRead,
  setConversations,
  setIsCreatingPrivate,
  setShowNewConversationModal,
  setConnectionSearch,
  setParticipantsDialogOpen,
  setLoadingParticipants,
  setParticipants,
  setIsUpdatingConversation,
  setRenameDialogOpen,
  setPendingParticipantId,
}: UseConversationActionsOptions) {
  const handleCreatePrivateConversation = async (targetUserId: string) => {
    if (!targetUserId) return;

    setIsCreatingPrivate(true);
    try {
      const result = await createPrivateConversation(targetUserId);
      const rawConversation = extractConversationFromResult(result);
      const mappedConversation = mapConversation(rawConversation, String(currentUserId || ""));

      setConversations((prev) => [
        mappedConversation,
        ...prev.filter((conversation) => conversation.id !== mappedConversation.id),
      ]);
      void queryClient.invalidateQueries({ queryKey: ["messages", "conversations"] });
      setShowNewConversationModal(false);
      setConnectionSearch("");
      navigate(`/messages/${mappedConversation.id}`);
      handleMarkAsRead(mappedConversation.id);

      const isExistingConversation = String(result?.message || "").toLowerCase().includes("existing");
      toast({
        title: isExistingConversation
          ? t("toasts.existingConversation")
          : t("toasts.privateConversationCreated"),
        description: isExistingConversation
          ? t("toasts.existingConversationDesc")
          : t("toasts.privateConversationCreatedDesc"),
        duration: 2000,
      });
    } catch (error: any) {
      const existingConversation = conversations.find(
        (conversation) =>
          conversation.type === "private" &&
          (conversation.participants || []).some(
            (participant: any) => String(participant.id) === String(targetUserId)
          )
      );
      if (existingConversation) {
        navigate(`/messages/${existingConversation.id}`);
        setShowNewConversationModal(false);
        setConnectionSearch("");
        toast({
          title: t("toasts.existingConversation"),
          description: t("toasts.existingConversationDesc"),
          duration: 2000,
        });
        return;
      }

      toast({
        variant: "destructive",
        title: t("toasts.error"),
        description: error?.message || t("toasts.createPrivateFailed"),
      });
    } finally {
      setIsCreatingPrivate(false);
    }
  };

  const openParticipantsDialog = async () => {
    if (!conversationId) return;
    setParticipantsDialogOpen(true);
    setLoadingParticipants(true);
    try {
      const data = await getConversationParticipants(conversationId);
      setParticipants(unwrapApiData(data) || []);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: t("toasts.participantsUnavailable"),
        description: error?.message || t("toasts.participantsUnavailableDesc"),
      });
    } finally {
      setLoadingParticipants(false);
    }
  };

  const handleRenameConfirm = async () => {
    if (!conversationId || !renameValue.trim()) return;
    setIsUpdatingConversation(true);
    try {
      await renameConversation(conversationId, renameValue.trim());
      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === conversationId ? { ...conv, name: renameValue.trim() } : conv
        )
      );
      setRenameDialogOpen(false);
      toast({
        title: t("toasts.groupRenamed"),
        description: t("toasts.groupRenamedDesc", { name: renameValue.trim() }),
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: t("toasts.renameRejected"),
        description: error?.message || t("toasts.renameRejectedDesc"),
      });
    } finally {
      setIsUpdatingConversation(false);
    }
  };

  const handleAddMember = async (userId: string) => {
    if (!conversationId) return;
    setPendingParticipantId(userId);
    try {
      await addParticipant(conversationId, userId);
      const data = await getConversationParticipants(conversationId);
      const updatedParticipants = unwrapApiData(data) || [];
      setParticipants(updatedParticipants);
      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === conversationId ? { ...conv, participants: updatedParticipants } : conv
        )
      );
      toast({ title: t("toasts.memberAdded"), description: t("toasts.memberAddedDesc") });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: t("toasts.addMemberFailed"),
        description: error?.message || t("toasts.addMemberFailedDesc"),
      });
    } finally {
      setPendingParticipantId(null);
    }
  };

  const handleRemoveMember = async (userId: string, displayName: string) => {
    if (!conversationId) return;
    setPendingParticipantId(userId);
    try {
      await removeParticipant(conversationId, userId);
      const updatedParticipants = participants.filter(
        (participant: any) => String(participant.id) !== String(userId)
      );
      setParticipants(updatedParticipants);
      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === conversationId ? { ...conv, participants: updatedParticipants } : conv
        )
      );
      toast({
        title: t("toasts.memberRemoved"),
        description: t("toasts.memberRemovedDesc", { name: displayName }),
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: t("toasts.removeMemberFailed"),
        description: error?.message || t("toasts.removeMemberFailedDesc", { name: displayName }),
      });
    } finally {
      setPendingParticipantId(null);
    }
  };

  const handleMarkUnread = async () => {
    if (!conversationId || !selectedConv) return;
    try {
      await markConversationUnread(conversationId);
      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === conversationId ? { ...conv, unread: Math.max(1, conv.unread || 0) } : conv
        )
      );
      toast({
        title: t("toasts.markedUnread"),
        description: t("toasts.markedUnreadDesc", { name: selectedConv.name }),
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: t("toasts.markUnreadFailed"),
        description: error?.message || t("toasts.markUnreadFailedDesc"),
      });
    }
  };

  const handleLeaveSelectedConversation = async () => {
    if (!conversationId || !selectedConv) return;
    if (!window.confirm(t("confirmLeave", { name: selectedConv.name }))) return;
    setIsUpdatingConversation(true);
    try {
      await leaveConversation(conversationId);
      setConversations((prev) => prev.filter((conv) => conv.id !== conversationId));
      void queryClient.invalidateQueries({ queryKey: ["messages", "conversations"] });
      navigate("/messages");
      toast({
        title: t("toasts.leftConversation"),
        description: t("toasts.leftConversationDesc", { name: selectedConv.name }),
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: t("toasts.leaveFailed"),
        description: error?.message || t("toasts.leaveFailedDesc"),
      });
    } finally {
      setIsUpdatingConversation(false);
    }
  };

  const handleDeleteSelectedConversation = async () => {
    if (!conversationId || !selectedConv) return;
    if (!window.confirm(t("confirmDelete", { name: selectedConv.name }))) return;
    setIsUpdatingConversation(true);
    try {
      await deleteConversation(conversationId);
      setConversations((prev) => prev.filter((conv) => conv.id !== conversationId));
      void queryClient.invalidateQueries({ queryKey: ["messages", "conversations"] });
      navigate("/messages");
      toast({
        title: t("toasts.deletedConversation"),
        description: t("toasts.deletedConversationDesc", { name: selectedConv.name }),
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: t("toasts.deleteConversationRejected"),
        description: error?.message || t("toasts.deleteConversationRejectedDesc"),
      });
    } finally {
      setIsUpdatingConversation(false);
    }
  };

  const handleAvatarUpload = async (file: File) => {
    if (!conversationId) return;
    try {
      const res: any = await uploadConversationAvatar(conversationId, file);
      const newAvatarUrl =
        res?.avatar_url || res?.data?.avatar_url || (typeof res === "string" ? res : null);
      if (newAvatarUrl) {
        setConversations((prev) =>
          prev.map((conv) => (conv.id === conversationId ? { ...conv, avatar: newAvatarUrl } : conv))
        );
      }
      void queryClient.invalidateQueries({ queryKey: ["messages", "conversations"] });
      void queryClient.invalidateQueries({ queryKey: ["messages", "conversation", conversationId] });
      toast({ title: t("toasts.groupPhotoUpdated") });
    } catch (err: any) {
      toast({
        title: t("toasts.error"),
        description: err?.message || t("toasts.updatePhotoFailed"),
        variant: "destructive",
      });
    }
  };

  const handleRemoveAvatar = async () => {
    if (!conversationId) return;
    try {
      await removeConversationAvatar(conversationId);
      setConversations((prev) =>
        prev.map((conv) => (conv.id === conversationId ? { ...conv, avatar: null } : conv))
      );
      toast({ title: t("toasts.avatarDeleted") });
    } catch (err: any) {
      toast({ title: t("toasts.error"), description: err?.message, variant: "destructive" });
    }
  };

  return {
    handleCreatePrivateConversation,
    openParticipantsDialog,
    handleRenameConfirm,
    handleAddMember,
    handleRemoveMember,
    handleMarkUnread,
    handleLeaveSelectedConversation,
    handleDeleteSelectedConversation,
    handleAvatarUpload,
    handleRemoveAvatar,
  };
}
