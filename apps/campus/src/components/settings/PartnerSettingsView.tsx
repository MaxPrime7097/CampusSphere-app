import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Buildings,
  SealCheck,
  Clock,
  Lock,
  SignOut,
  ArrowSquareOut,
} from "@phosphor-icons/react";
import { useLanguage, useTranslation } from "@cs/i18n";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { changePartnerPassword, getMyPartnerProfile } from "@/services/api";
import { getFullUrl } from "@/services/api/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SettingsAppearanceCard } from "./SettingsAppearanceCard";
import { SettingsAboutCard } from "./SettingsAboutCard";
import { PasswordModal } from "./modals/PasswordModal";
import { APP_VERSION } from "@/lib/appVersion";

export function PartnerSettingsView() {
  const { currentLanguage, changeLanguage } = useLanguage();
  const { t } = useTranslation("settings");
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user: currentUser, logout } = useAuth();

  const [darkMode, setDarkMode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const appVersion = APP_VERSION;

  useEffect(() => {
    const storedTheme = localStorage.getItem("theme");
    if (storedTheme === "dark") {
      document.documentElement.classList.add("dark");
      setDarkMode(true);
    } else if (storedTheme === "light") {
      document.documentElement.classList.remove("dark");
      setDarkMode(false);
    } else {
      const prefersDark =
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches;
      document.documentElement.classList.toggle("dark", prefersDark);
      setDarkMode(prefersDark);
    }
  }, []);

  const partnerQuery = useQuery({
    queryKey: ["partner", "me", currentUser?.id ?? "current"],
    queryFn: () => getMyPartnerProfile(),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const partner = partnerQuery.data;
  const partnerName = partner?.name || currentUser?.name || "Impact Partner";
  const partnerEmail = partner?.email || currentUser?.email || "";
  const partnerSlug = partner?.slug || currentUser?.slug || currentUser?.username || "";
  const partnerAvatar = partner?.logo || currentUser?.avatar || null;
  const isVerifiedPartner = Boolean(partner?.isVerified ?? currentUser?.isVerified);
  const orgTypeLabel = partner?.organizationType || currentUser?.partnerProfile?.organizationType || "organisation";

  const toggleTheme = () => {
    const nextDarkMode = !darkMode;
    setDarkMode(nextDarkMode);
    document.documentElement.classList.toggle("dark", nextDarkMode);
    localStorage.setItem("theme", nextDarkMode ? "dark" : "light");
    toast({
      title: t("toast.themeUpdated"),
      description: t("toast.themeSwitchedDesc", {
        mode: nextDarkMode ? t("toast.themeDark") : t("toast.themeLight"),
      }),
      duration: 2000,
    });
  };

  const handleLanguageChange = (value: string) => {
    changeLanguage(value as "fr" | "en");
    toast({
      title: t("toast.languageUpdated"),
      description: `${t("toast.languageChanged")} (${value === "fr" ? "Français" : "English"})`,
      duration: 2000,
    });
  };

  const handleChangePassword = async () => {
    if (!passwordForm.currentPassword || !passwordForm.newPassword) {
      toast({
        variant: "destructive",
        title: t("toast.error"),
        description: "Veuillez remplir tous les champs requis.",
        duration: 3000,
      });
      return;
    }
    if (passwordForm.newPassword.length < 8) {
      toast({
        variant: "destructive",
        title: t("toast.error"),
        description: "Le nouveau mot de passe doit contenir au moins 8 caractères.",
        duration: 3000,
      });
      return;
    }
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
      await changePartnerPassword(passwordForm.currentPassword, passwordForm.newPassword);
      toast({
        title: t("toast.passwordUpdated"),
        description: t("toast.passwordUpdatedDesc"),
        duration: 2500,
      });
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setShowPasswordModal(false);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : t("toast.passwordUpdateError");
      toast({
        variant: "destructive",
        title: t("toast.error"),
        description: message,
        duration: 3000,
      });
    } finally {
      setIsLoading(false);
    }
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
      navigate("/partners/login", { replace: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : t("toast.logoutError");
      toast({
        variant: "destructive",
        title: t("toast.error"),
        description: message,
        duration: 3000,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container max-w-4xl mx-auto py-6 md:py-8 px-4 sm:px-6 space-y-6 animate-in fade-in duration-300">
        {/* Header */}
        <div className="mb-4 campus-animate-fade-in pb-4 border-b border-border/40">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
              {t("title")}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Gérez les paramètres de votre espace Impact Partner.
            </p>
          </div>
        </div>

        <div className="flex flex-col">
          {/* Organisation & Certification */}
          <div className="py-5 border-b border-border/40 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
                <Buildings className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-semibold tracking-tight text-foreground">
                  Page Impact Partner & Certification
                </h2>
                <p className="text-xs text-muted-foreground">
                  Identité publique et statut de validation de votre organisation.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar className="h-12 w-12 rounded-xl border border-border/50 shrink-0">
                  <AvatarImage src={partnerAvatar ? getFullUrl(partnerAvatar) : undefined} alt={partnerName} />
                  <AvatarFallback className="rounded-xl bg-primary/10 text-primary font-semibold">
                    {partnerName.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-foreground truncate">{partnerName}</span>
                    {isVerifiedPartner ? (
                      <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 text-[11px] gap-1">
                        <SealCheck className="h-3.5 w-3.5" weight="fill" />
                        Partenaire certifié
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-amber-700 dark:text-amber-300 border-amber-500/30 bg-amber-500/5 text-[11px] gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        En attente de validation admin
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {orgTypeLabel} {partnerEmail ? `· ${partnerEmail}` : ""}
                  </p>
                </div>
              </div>

              {partnerSlug && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate(`/partners/${partnerSlug}`)}
                  className="shrink-0 gap-1.5"
                >
                  Gérer ma page
                  <ArrowSquareOut className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>

          {/* Apparence & Langue */}
          <SettingsAppearanceCard
            darkMode={darkMode}
            onToggleTheme={toggleTheme}
            language={currentLanguage}
            onLanguageChange={handleLanguageChange}
          />

          {/* Sécurité du compte partenaire */}
          <div className="py-5 border-b border-border/40 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-secondary/60 flex items-center justify-center text-muted-foreground shrink-0">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold tracking-tight text-foreground">
                  Sécurité & Accès
                </h2>
                <p className="text-xs text-muted-foreground">
                  Modifiez le mot de passe d&apos;accès à votre espace Impact Partner.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div>
                <p className="text-sm font-medium text-foreground">Mot de passe</p>
                <p className="text-xs text-muted-foreground">
                  Au moins 8 caractères requis. La session est renouvelée automatiquement après modification.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPasswordModal(true)}
                className="w-full sm:w-auto"
              >
                <Lock className="h-3.5 w-3.5 mr-2" />
                Changer le mot de passe
              </Button>
            </div>
          </div>

          {/* Session */}
          <div className="py-5 border-b border-border/40 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-foreground">
                  Session
                </h2>
                <p className="text-xs text-muted-foreground">
                  Se déconnecter de ce compte Impact Partner sur cet appareil.
                </p>
              </div>
              <Button
                variant="destructive"
                size="sm"
                onClick={handleLogout}
                disabled={isLoading}
                className="w-full sm:w-auto gap-2"
              >
                <SignOut className="h-4 w-4" />
                {t("dangerZone.logout")}
              </Button>
            </div>
          </div>

          {/* À propos */}
          <SettingsAboutCard appVersion={appVersion} />
        </div>

        <PasswordModal
          open={showPasswordModal}
          onOpenChange={setShowPasswordModal}
          passwordForm={passwordForm}
          onFormChange={(field, value) =>
            setPasswordForm((prev) => ({ ...prev, [field]: value }))
          }
          onSubmit={handleChangePassword}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
}
