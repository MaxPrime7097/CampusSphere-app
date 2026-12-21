import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { APP_VERSION } from "@/lib/appVersion";
import {
  blockUser,
  changeUserEmail,
  changeUserPassword,
  deleteUserAccount,
  getBlockedUsers,
  getPrivacySettings,
  requestUserDataExport,
  searchUsers,
  unblockUser,
  updatePrivacySettings,
  updateUserProfile,
} from "@/services/api";
import {
  SettingsAppearanceCard,
  SettingsNotificationsCard,
  SettingsAccountCard,
  SettingsPrivacyCard,
  SettingsDangerZoneCard,
  SettingsAboutCard,
  PartnerSettingsView,
  PasswordModal,
  EmailModal,
  ProfileVisibilityModal,
  PostVisibilityModal,
  DataExportModal,
  BlockListModal,
  DeleteAccountModal,
} from "@/components/settings";
import { useAccountCapabilities } from "@/hooks/useAccountCapabilities";
import { useLanguage, useTranslation } from "@cs/i18n";

export function Settings() {
  const capabilities = useAccountCapabilities();
  if (capabilities.settingsProfile === "partner") {
    return <PartnerSettingsView />;
  }
  return <StudentSettingsView />;
}

function StudentSettingsView() {
  const { currentLanguage, changeLanguage } = useLanguage();
  const { t } = useTranslation('settings');
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user: currentUser, refreshUser, logout } = useAuth();
  const [darkMode, setDarkMode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const language = currentLanguage;

  useEffect(() => {
    const storedTheme = localStorage.getItem("theme");
    if (storedTheme === "dark") {
      document.documentElement.classList.add("dark");
      setDarkMode(true);
    } else if (storedTheme === "light") {
      document.documentElement.classList.remove("dark");
      setDarkMode(false);
    } else {
      const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      document.documentElement.classList.toggle("dark", prefersDark);
      setDarkMode(prefersDark);
    }
  }, [setDarkMode]);

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [showProfileVisibilityModal, setShowProfileVisibilityModal] = useState(false);
  const [showPostVisibilityModal, setShowPostVisibilityModal] = useState(false);
  const [showDataExportModal, setShowDataExportModal] = useState(false);
  const [showBlockListModal, setShowBlockListModal] = useState(false);
  const [isEditAccountOpen, setIsEditAccountOpen] = useState(false);
  
  // États pour les formulaires
  const [personalInfo, setPersonalInfo] = useState({
    firstName: "",
    lastName: "",
    username: "",
    bio: "",
  });
  
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: ""
  });
  
  const [emailForm, setEmailForm] = useState({
    currentEmail: "",
    newEmail: "",
    confirmEmail: "",
    phoneNumber: ""
  });
  const [deleteConfirmationText, setDeleteConfirmationText] = useState("");
  const [privacySettings, setPrivacySettings] = useState({
    profile_visibility: "public",
    post_visibility: "public",
  });
  const [dataExportOptions, setDataExportOptions] = useState({
    include_connections: true,
    include_posts: true,
  });
  const [blockedUsers, setBlockedUsers] = useState<any[]>([]);
  const [blockSearch, setBlockSearch] = useState("");
  const [isPrivacyLoading, setIsPrivacyLoading] = useState(false);
  const appVersion = APP_VERSION;

  const blockSearchKey = blockSearch.trim().toLowerCase();
  const blockSearchQuery = useQuery({
    queryKey: ["settings", "block-search", blockSearchKey],
    queryFn: () => searchUsers(blockSearch.trim()),
    enabled: false,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });

  useEffect(() => {
    if (currentUser) {
      setPersonalInfo({
        firstName: currentUser.firstName || "",
        lastName: currentUser.lastName || "",
        username: currentUser.username || "",
        bio: currentUser.bio || "",
      });
      setEmailForm((prev) => ({
        ...prev,
        currentEmail: currentUser.email || "",
        phoneNumber: currentUser.phoneNumber || "",
      }));
    }
  }, [currentUser]);

  const privacyQuery = useQuery({
    queryKey: ["privacy-settings"],
    queryFn: () => getPrivacySettings(),
    staleTime: 60 * 1000,
  });

  const blockedUsersQuery = useQuery({
    queryKey: ["blocked-users"],
    queryFn: () => getBlockedUsers(),
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (privacyQuery.data) {
      setPrivacySettings({
        profile_visibility: privacyQuery.data.profile_visibility || "public",
        post_visibility: privacyQuery.data.post_visibility || "public",
      });
    }
    if (blockedUsersQuery.data) {
      setBlockedUsers(blockedUsersQuery.data || []);
    }
    
    const error = privacyQuery.error || blockedUsersQuery.error;
    if (error) {
      toast({
        variant: "destructive",
        title: t("toast.error"),
        description: (error as any)?.message || t("toast.loadSettingsError"),
        duration: 3000,
      });
    }
  }, [privacyQuery.data, privacyQuery.error, blockedUsersQuery.data, blockedUsersQuery.error, toast, t]);

  const toggleTheme = () => {
    const nextDarkMode = !darkMode;
    setDarkMode(nextDarkMode);
    document.documentElement.classList.toggle('dark', nextDarkMode);
    localStorage.setItem('theme', nextDarkMode ? 'dark' : 'light');
    toast({
      title: t("toast.themeUpdated"),
      description: t("toast.themeSwitchedDesc", {
        mode: nextDarkMode ? t("toast.themeDark") : t("toast.themeLight"),
      }),
      duration: 2000,
    });
  };

  const handleLanguageChange = (value: string) => {
    changeLanguage(value as 'fr' | 'en');
    toast({
      title: t('toast.languageUpdated'),
      description: `${t('toast.languageChanged')} (${value === 'fr' ? 'Français' : 'English'})`,
      duration: 2000,
    });
  };

  const handleLogout = async () => {
    setIsLoading(true);
    try {
      await logout();
      toast({
        title: t("toast.logoutSuccess"),
        description: t("toast.logoutSuccessDesc"),
        duration: 2000,
      });
      navigate("/login", { replace: true });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: t("toast.error"),
        description: error?.message || t("toast.logoutError"),
        duration: 3000,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmationText.trim().toUpperCase() !== "SUPPRIMER") {
      toast({
        variant: "destructive",
        title: t("toast.error"),
        description: t("toast.deleteConfirmRequired"),
        duration: 3000,
      });
      return;
    }

    setIsLoading(true);
    try {
      await deleteUserAccount(deleteConfirmationText);
      await logout();
      toast({
        variant: "destructive",
        title: t("toast.accountDeleted"),
        description: t("toast.accountDeletedDesc"),
        duration: 3000,
      });
      setShowDeleteConfirmModal(false);
      navigate("/login", { replace: true });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: t("toast.error"),
        description: error?.message || t("toast.deleteAccountError"),
        duration: 3000,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangePassword = async () => {
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast({
        variant: "destructive",
        title: t("toast.error"),
        description: t("toast.passwordMismatch"),
        duration: 3000,
      });
      return;
    }
    
    setIsLoading(true);
    try {
      await changeUserPassword({
        current_password: passwordForm.currentPassword,
        new_password: passwordForm.newPassword,
      });
      toast({
        title: t("toast.passwordUpdated"),
        description: t("toast.passwordUpdatedDesc"),
        duration: 2000,
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setShowPasswordModal(false);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: t("toast.error"),
        description: error?.message || t("toast.passwordUpdateError"),
        duration: 3000,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangeEmail = async () => {
    setIsLoading(true);
    try {
      // Email update
      if (emailForm.newEmail) {
        if (emailForm.newEmail !== emailForm.confirmEmail) {
          toast({
            variant: "destructive",
            title: t("toast.error"),
            description: t("toast.emailMismatch"),
            duration: 3000,
          });
          setIsLoading(false);
          return;
        }
        
        await changeUserEmail({
          current_email: emailForm.currentEmail,
          new_email: emailForm.newEmail,
        });
      }

      // Phone update
      await updateUserProfile({
        phone_number: emailForm.phoneNumber,
      });

      toast({
        title: t("toast.infoUpdated"),
        description: t("toast.infoUpdatedDesc"),
        duration: 2000,
      });
      
      setEmailForm((prev) => ({
        ...prev,
        currentEmail: emailForm.newEmail || prev.currentEmail,
        newEmail: "",
        confirmEmail: "",
      }));
      setShowEmailModal(false);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: t("toast.error"),
        description: error?.message || t("toast.infoUpdateError"),
        duration: 3000,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveProfileVisibility = async () => {
    setIsPrivacyLoading(true);
    try {
      await updatePrivacySettings({ profile_visibility: privacySettings.profile_visibility });
      toast({ title: t("toast.privacyUpdated"), description: t("toast.profileVisibilitySaved"), duration: 2000 });
      setShowProfileVisibilityModal(false);
    } catch (error: any) {
      toast({ variant: "destructive", title: t("toast.error"), description: error?.message || t("toast.profileVisibilityError"), duration: 3000 });
    } finally {
      setIsPrivacyLoading(false);
    }
  };

  const handleSavePostVisibility = async () => {
    setIsPrivacyLoading(true);
    try {
      await updatePrivacySettings({ post_visibility: privacySettings.post_visibility });
      toast({ title: t("toast.privacyUpdated"), description: t("toast.postVisibilitySaved"), duration: 2000 });
      setShowPostVisibilityModal(false);
    } catch (error: any) {
      toast({ variant: "destructive", title: t("toast.error"), description: error?.message || t("toast.postVisibilityError"), duration: 3000 });
    } finally {
      setIsPrivacyLoading(false);
    }
  };

  const handleDataExport = async () => {
    setIsPrivacyLoading(true);
    try {
      const data = await requestUserDataExport(dataExportOptions);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `campussphere-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      window.URL.revokeObjectURL(url);
      toast({ title: t("toast.exportGenerated"), description: t("toast.exportGeneratedDesc"), duration: 2500 });
      setShowDataExportModal(false);
    } catch (error: any) {
      toast({ variant: "destructive", title: t("toast.error"), description: error?.message || t("toast.exportError"), duration: 3000 });
    } finally {
      setIsPrivacyLoading(false);
    }
  };

  const refreshBlockList = async () => {
    const blocks = await getBlockedUsers();
    setBlockedUsers(blocks || []);
  };

  const handleBlockUser = async () => {
    if (!blockSearch.trim()) return;
    setIsPrivacyLoading(true);
    try {
      const result = await blockSearchQuery.refetch();
      const users = result.data || [];
      const target = users?.[0];
      if (!target?.id) {
        toast({ variant: "destructive", title: t("toast.userNotFound"), description: t("toast.userNotFoundDesc"), duration: 2500 });
        return;
      }
      await blockUser(Number(target.id));
      await refreshBlockList();
      setBlockSearch("");
      toast({ title: t("toast.userBlocked"), description: t("toast.userBlockedDesc", { username: target.username }), duration: 2500 });
    } catch (error: any) {
      toast({ variant: "destructive", title: t("toast.error"), description: error?.message || t("toast.blockError"), duration: 3000 });
    } finally {
      setIsPrivacyLoading(false);
    }
  };

  const handleUnblockUser = async (blockId: number) => {
    setIsPrivacyLoading(true);
    try {
      await unblockUser(blockId);
      await refreshBlockList();
      toast({ title: t("toast.userUnblocked"), description: t("toast.userUnblockedDesc"), duration: 2000 });
    } catch (error: any) {
      toast({ variant: "destructive", title: t("toast.error"), description: error?.message || t("toast.unblockError"), duration: 3000 });
    } finally {
      setIsPrivacyLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container max-w-4xl mx-auto py-6 md:py-8 px-4 sm:px-6 space-y-6 animate-in fade-in duration-300">
        {/* Header */}
        <div className="mb-4 campus-animate-fade-in pb-4 border-b border-border/40">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
              {t('title')}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {t('subtitle')}
            </p>
          </div>
        </div>

        <div className="flex flex-col">
          {/* Notifications */}
          <SettingsNotificationsCard />

          {/* Apparence */}
          <SettingsAppearanceCard
            darkMode={darkMode}
            onToggleTheme={toggleTheme}
            language={language}
            onLanguageChange={handleLanguageChange}
          />

          {/* Confidentialité */}
          <SettingsPrivacyCard
            onOpenProfileVisibility={() => setShowProfileVisibilityModal(true)}
            onOpenPostVisibility={() => setShowPostVisibilityModal(true)}
            onOpenDataExport={() => setShowDataExportModal(true)}
            onOpenBlockList={() => setShowBlockListModal(true)}
          />

          {/* Compte */}
          <SettingsAccountCard
            personalInfo={personalInfo}
            isEditAccountOpen={isEditAccountOpen}
            onOpenEditAccount={setIsEditAccountOpen}
            onRefreshUser={refreshUser}
            onOpenPasswordModal={() => setShowPasswordModal(true)}
            onOpenEmailModal={() => setShowEmailModal(true)}
            onToast={toast}
          />

          {/* Danger Zone */}
          <SettingsDangerZoneCard
            isLoading={isLoading}
            onLogout={handleLogout}
            onOpenDeleteModal={() => setShowDeleteConfirmModal(true)}
          />

          {/* À propos */}
          <SettingsAboutCard appVersion={appVersion} />
        </div>

        {/* Modales */}
        <PasswordModal
          open={showPasswordModal}
          onOpenChange={setShowPasswordModal}
          passwordForm={passwordForm}
          onFormChange={(field, value) => setPasswordForm((prev) => ({ ...prev, [field]: value }))}
          onSubmit={handleChangePassword}
          isLoading={isLoading}
        />

        <EmailModal
          open={showEmailModal}
          onOpenChange={setShowEmailModal}
          emailForm={emailForm}
          onFormChange={(field, value) => setEmailForm((prev) => ({ ...prev, [field]: value }))}
          onSubmit={handleChangeEmail}
          isLoading={isLoading}
        />

        <ProfileVisibilityModal
          open={showProfileVisibilityModal}
          onOpenChange={setShowProfileVisibilityModal}
          visibility={privacySettings.profile_visibility}
          onVisibilityChange={(value) => setPrivacySettings((prev) => ({ ...prev, profile_visibility: value }))}
          onSave={handleSaveProfileVisibility}
          isLoading={isPrivacyLoading}
        />

        <PostVisibilityModal
          open={showPostVisibilityModal}
          onOpenChange={setShowPostVisibilityModal}
          visibility={privacySettings.post_visibility}
          onVisibilityChange={(value) => setPrivacySettings((prev) => ({ ...prev, post_visibility: value }))}
          onSave={handleSavePostVisibility}
          isLoading={isPrivacyLoading}
        />

        <DataExportModal
          open={showDataExportModal}
          onOpenChange={setShowDataExportModal}
          options={dataExportOptions}
          onOptionsChange={(field, value) => setDataExportOptions((prev) => ({ ...prev, [field]: value }))}
          onExport={handleDataExport}
          isLoading={isPrivacyLoading}
        />

        <BlockListModal
          open={showBlockListModal}
          onOpenChange={setShowBlockListModal}
          blockSearch={blockSearch}
          onBlockSearchChange={setBlockSearch}
          blockedUsers={blockedUsers}
          onBlockUser={handleBlockUser}
          onUnblockUser={handleUnblockUser}
          isLoading={isPrivacyLoading}
        />

        <DeleteAccountModal
          open={showDeleteConfirmModal}
          onOpenChange={setShowDeleteConfirmModal}
          confirmText={deleteConfirmationText}
          onConfirmTextChange={setDeleteConfirmationText}
          onDelete={handleDeleteAccount}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
}
