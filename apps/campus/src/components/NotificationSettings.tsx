import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Gear as Settings, Spinner as Loader2, Bell, CheckCircle } from "@phosphor-icons/react";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
import { getNotificationSettings, updateNotificationSettings } from "@/services/api";
import { useCampusPushNotifications } from "@/hooks/useCampusPushNotifications";

interface NotificationSettingsProps {
  children?: React.ReactNode;
  className?: string;
  variant?: "button" | "inline";
}

export function NotificationSettings({ 
  children, 
  className = "",
  variant = "button" 
}: NotificationSettingsProps) {
  const { t } = useTranslation("notifications");
  const { toast } = useToast();
  const [showSettings, setShowSettings] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const isLoadingRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const pushDevice = useCampusPushNotifications(showSettings || variant === "inline");
  const [notificationSettings, setNotificationSettings] = useState({
    // Email notifications
    email_post_likes: true,
    email_post_comments: true,
    email_sphere_invitations: true,
    email_task_assignments: true,
    email_messages: true,
    // Push notifications
    push_post_likes: false,
    push_post_comments: true,
    push_sphere_invitations: true,
    push_task_assignments: true,
    push_messages: true,
    // In-app notifications
    in_app_post_likes: true,
    in_app_post_comments: true,
    in_app_sphere_invitations: true,
    in_app_task_assignments: true,
    in_app_messages: true,
    // System notifications
    system_updates: true,
    marketing_emails: false
  });

  const loadNotificationSettings = useCallback(async () => {
    isLoadingRef.current = true;
    setIsLoading(true);
    try {
      const settings = await getNotificationSettings();
      setNotificationSettings(prev => ({
        ...prev,
        ...settings
      }));
    } catch (error) {
      console.error('Failed to load notification settings:', error);
      toast({
        title: t("toasts.error"),
        description: t("settings.toasts.loadFailed"),
        variant: "destructive",
      });
    } finally {
      isLoadingRef.current = false;
      setIsLoading(false);
    }
  }, [t, toast]);

  // Load notification settings when dialog opens
  useEffect(() => {
    if (showSettings && !isLoadingRef.current) {
      void loadNotificationSettings();
    }
  }, [showSettings, loadNotificationSettings]);

  const handleSettingsChange = async (key: string, value: boolean) => {
    // Update local state immediately for UI responsiveness
    setNotificationSettings(prev => ({ ...prev, [key]: value }));

    // Save to API
    setIsSaving(true);
    try {
      await updateNotificationSettings({ [key]: value });
      toast({
        title: t("settings.toasts.updated"),
        description: t("settings.toasts.updatedDesc"),
        duration: 2000,
      });
    } catch (error) {
      console.error('Failed to update notification settings:', error);
      // Revert local state on error
      setNotificationSettings(prev => ({ ...prev, [key]: !value }));
      toast({
        title: t("toasts.error"),
        description: t("settings.toasts.saveFailed"),
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const settingsContent = (
    <div className="space-y-6">
      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="ml-2">{t("settings.loading")}</span>
        </div>
      ) : (
        <>
          {/* Email Notifications */}
          <div>
            <h4 className="font-medium mb-3 text-sm text-muted-foreground uppercase tracking-wide">
              {t("settings.emailSection")}
            </h4>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="email_post_likes" className="text-sm">{t("settings.postLikes")}</Label>
                <Switch
                  id="email_post_likes"
                  checked={notificationSettings.email_post_likes}
                  onCheckedChange={(value) => handleSettingsChange("email_post_likes", value)}
                  disabled={isSaving}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="email_post_comments" className="text-sm">{t("settings.postComments")}</Label>
                <Switch
                  id="email_post_comments"
                  checked={notificationSettings.email_post_comments}
                  onCheckedChange={(value) => handleSettingsChange("email_post_comments", value)}
                  disabled={isSaving}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="email_sphere_invitations" className="text-sm">{t("settings.sphereInvitations")}</Label>
                <Switch
                  id="email_sphere_invitations"
                  checked={notificationSettings.email_sphere_invitations}
                  onCheckedChange={(value) => handleSettingsChange("email_sphere_invitations", value)}
                  disabled={isSaving}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="email_task_assignments" className="text-sm">{t("settings.taskAssignments")}</Label>
                <Switch
                  id="email_task_assignments"
                  checked={notificationSettings.email_task_assignments}
                  onCheckedChange={(value) => handleSettingsChange("email_task_assignments", value)}
                  disabled={isSaving}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="email_messages" className="text-sm">{t("settings.messages")}</Label>
                <Switch
                  id="email_messages"
                  checked={notificationSettings.email_messages}
                  onCheckedChange={(value) => handleSettingsChange("email_messages", value)}
                  disabled={isSaving}
                />
              </div>
            </div>
          </div>

          {/* Push Notifications */}
          <div>
            <h4 className="font-medium mb-3 text-sm text-muted-foreground uppercase tracking-wide">
              {t("settings.pushSection")}
            </h4>
            <div className="mb-3 rounded-xl border border-border/60 bg-secondary/40 p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {pushDevice.state === "subscribed" || pushDevice.state === "native" ? (
                  <CheckCircle className="h-4 w-4 text-emerald-500 shrink-0" weight="fill" />
                ) : (
                  <Bell className="h-4 w-4 text-[#FF9800] shrink-0" weight="fill" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground">
                    {pushDevice.state === "native"
                      ? "Alertes natives Android actives"
                      : pushDevice.state === "subscribed"
                        ? "Alertes push activées sur cet appareil"
                        : pushDevice.state === "ios_safari_needs_pwa"
                          ? "Installe CampusSphere sur l'écran d'accueil"
                          : pushDevice.state === "denied"
                            ? "Notifications bloquées dans le navigateur"
                            : "Alertes push sur cet appareil"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {pushDevice.state === "ios_safari_needs_pwa"
                      ? "Sur iPhone : Partager → Sur l'écran d'accueil pour activer les notifications."
                      : pushDevice.state === "native"
                        ? "Gérées automatiquement par l'application CampusSphere."
                        : "Reçois tes messages et notifications même quand l'app est fermée."}
                  </p>
                </div>
              </div>
              {pushDevice.state === "prompt" && (
                <Button
                  type="button"
                  size="sm"
                  disabled={pushDevice.isBusy}
                  onClick={() => void pushDevice.enable()}
                  className="bg-[#FF9800] hover:bg-[#e68900] text-white shrink-0 h-8 text-xs"
                >
                  {pushDevice.isBusy ? "..." : "Activer"}
                </Button>
              )}
              {pushDevice.state === "subscribed" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pushDevice.isBusy}
                  onClick={() => void pushDevice.disable()}
                  className="shrink-0 h-8 text-xs"
                >
                  Désactiver
                </Button>
              )}
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="push_post_likes" className="text-sm">{t("settings.postLikes")}</Label>
                <Switch
                  id="push_post_likes"
                  checked={notificationSettings.push_post_likes}
                  onCheckedChange={(value) => handleSettingsChange("push_post_likes", value)}
                  disabled={isSaving}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="push_post_comments" className="text-sm">{t("settings.postComments")}</Label>
                <Switch
                  id="push_post_comments"
                  checked={notificationSettings.push_post_comments}
                  onCheckedChange={(value) => handleSettingsChange("push_post_comments", value)}
                  disabled={isSaving}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="push_sphere_invitations" className="text-sm">{t("settings.sphereInvitations")}</Label>
                <Switch
                  id="push_sphere_invitations"
                  checked={notificationSettings.push_sphere_invitations}
                  onCheckedChange={(value) => handleSettingsChange("push_sphere_invitations", value)}
                  disabled={isSaving}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="push_task_assignments" className="text-sm">{t("settings.taskAssignments")}</Label>
                <Switch
                  id="push_task_assignments"
                  checked={notificationSettings.push_task_assignments}
                  onCheckedChange={(value) => handleSettingsChange("push_task_assignments", value)}
                  disabled={isSaving}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="push_messages" className="text-sm">{t("settings.messages")}</Label>
                <Switch
                  id="push_messages"
                  checked={notificationSettings.push_messages}
                  onCheckedChange={(value) => handleSettingsChange("push_messages", value)}
                  disabled={isSaving}
                />
              </div>
            </div>
          </div>

          {/* In-App Notifications */}
          <div>
            <h4 className="font-medium mb-3 text-sm text-muted-foreground uppercase tracking-wide">
              {t("settings.inAppSection")}
            </h4>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="in_app_post_likes" className="text-sm">{t("settings.postLikes")}</Label>
                <Switch
                  id="in_app_post_likes"
                  checked={notificationSettings.in_app_post_likes}
                  onCheckedChange={(value) => handleSettingsChange("in_app_post_likes", value)}
                  disabled={isSaving}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="in_app_post_comments" className="text-sm">{t("settings.postComments")}</Label>
                <Switch
                  id="in_app_post_comments"
                  checked={notificationSettings.in_app_post_comments}
                  onCheckedChange={(value) => handleSettingsChange("in_app_post_comments", value)}
                  disabled={isSaving}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="in_app_messages" className="text-sm">{t("settings.messages")}</Label>
                <Switch
                  id="in_app_messages"
                  checked={notificationSettings.in_app_messages}
                  onCheckedChange={(value) => handleSettingsChange("in_app_messages", value)}
                  disabled={isSaving}
                />
              </div>
            </div>
          </div>

          {/* System Notifications */}
          <div>
            <h4 className="font-medium mb-3 text-sm text-muted-foreground uppercase tracking-wide">
              {t("settings.systemSection")}
            </h4>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="system_updates" className="text-sm">{t("settings.systemUpdates")}</Label>
                <Switch
                  id="system_updates"
                  checked={notificationSettings.system_updates}
                  onCheckedChange={(value) => handleSettingsChange("system_updates", value)}
                  disabled={isSaving}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="marketing_emails" className="text-sm">{t("settings.marketingEmails")}</Label>
                <Switch
                  id="marketing_emails"
                  checked={notificationSettings.marketing_emails}
                  onCheckedChange={(value) => handleSettingsChange("marketing_emails", value)}
                  disabled={isSaving}
                />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );

  if (variant === "inline") {
    return settingsContent;
  }

  return (
    <Dialog open={showSettings} onOpenChange={setShowSettings}>
      <DialogTrigger asChild>
        {children || (
          <Button variant="outline" size="sm" className={className}>
            <Settings className="h-4 w-4 mr-2" />
            {t("settings.trigger")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings.dialogTitle")}</DialogTitle>
        </DialogHeader>
        {settingsContent}
      </DialogContent>
    </Dialog>
  );
}
