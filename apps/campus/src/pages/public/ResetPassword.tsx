import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle,
  Eye,
  EyeSlash,
  Lock,
  Spinner,
  WarningCircle,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";
import { clearTokens } from "@/services/api/client";
import { AuthLanguageToggle, AuthSidePanel } from "@/components/auth/AuthSidePanel";

type RecoveryStage = "checking" | "ready" | "invalid" | "success";

let inFlightRecoveryVerification: {
  key: string;
  promise: Promise<unknown>;
} | null = null;

function runDedupedRecovery(key: string, fn: () => Promise<unknown>): Promise<unknown> {
  if (inFlightRecoveryVerification?.key === key) {
    return inFlightRecoveryVerification.promise;
  }
  const promise = fn().finally((): void => {
    if (inFlightRecoveryVerification?.key === key) {
      inFlightRecoveryVerification = null;
    }
  });
  inFlightRecoveryVerification = { key, promise };
  return promise;
}

export function ResetPassword() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const { toast } = useToast();

  const [stage, setStage] = useState<RecoveryStage>("checking");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    let fallbackTimer: number | null = null;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session)) {
        if (fallbackTimer) window.clearTimeout(fallbackTimer);
        setStage((prev) => (prev === "success" ? prev : "ready"));
      }
    });

    const verifyRecoverySession = async (): Promise<void> => {
      try {
        const { data: { session: initialSession } } = await supabase.auth.getSession();
        const searchParams = new URLSearchParams(window.location.search);
        const code = searchParams.get("code");
        const tokenHash = searchParams.get("token_hash");
        const type = searchParams.get("type");

        if (!initialSession) {
          if (code) {
            await runDedupedRecovery(`code:${code}`, () =>
              supabase.auth.exchangeCodeForSession(code).catch((): null => null)
            );
          } else if (tokenHash && (!type || type === "recovery")) {
            await runDedupedRecovery(`hash:${tokenHash}`, () =>
              supabase.auth
                .verifyOtp({ token_hash: tokenHash, type: "recovery" })
                .catch((): null => null)
            );
          }
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (!active) return;

        if (session) {
          if (code || tokenHash) {
            window.history.replaceState({}, document.title, window.location.pathname);
          }
          setStage((prev) => (prev === "success" ? prev : "ready"));
          return;
        }

        // Wait briefly for hash-fragment recovery session processing if applicable
        fallbackTimer = window.setTimeout(() => {
          if (!active) return;
          setStage((prev) => (prev === "checking" ? "invalid" : prev));
        }, 1500);
      } catch {
        if (active) setStage("invalid");
      }
    };

    void verifyRecoverySession();

    return () => {
      active = false;
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      subscription.unsubscribe();
    };
  }, []);

  const resetSchema = z
    .object({
      password: z
        .string()
        .min(8, t("validation.passwordMinChars", { count: 8, defaultValue: "Le mot de passe doit contenir au moins 8 caractères" })),
      confirmPassword: z.string(),
    })
    .refine((val) => val.password === val.confirmPassword, {
      message: t("validation.passwordsMismatch", { defaultValue: "Les mots de passe ne correspondent pas" }),
      path: ["confirmPassword"],
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const validation = resetSchema.safeParse({ password, confirmPassword });
    if (!validation.success) {
      const nextErrors: Record<string, string> = {};
      validation.error.errors.forEach((err) => {
        const field = err.path[0];
        if (field) nextErrors[String(field)] = err.message;
      });
      setErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        throw new Error(error.message);
      }
      await supabase.auth.signOut().catch((): void => {});
      clearTokens();
      setStage("success");
    } catch (err: any) {
      toast({
        title: t("login.errorTitle", { defaultValue: "Erreur" }),
        description: err?.message || t("resetPassword.defaultError", { defaultValue: "Impossible de réinitialiser le mot de passe." }),
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="cs-pub-font min-h-screen bg-white text-[#18181b] grid lg:grid-cols-2">
      <Helmet>
        <title>
          {t("resetPassword.title", { defaultValue: "Nouveau mot de passe" })} — CampusSphere
        </title>
        <meta
          name="description"
          content={t("resetPassword.subtitle", {
            defaultValue: "Définis un nouveau mot de passe pour accéder à ton compte CampusSphere.",
          })}
        />
      </Helmet>

      <div className="flex flex-col justify-between px-4 sm:px-10 lg:px-14 py-6 sm:py-8 overflow-y-auto">
        <div className="flex items-center justify-between max-w-md w-full mx-auto gap-2">
          <Link to="/cs" className="inline-flex items-center gap-2.5">
            <img src="/CS.svg" alt="CampusSphere" className="w-8 h-8" />
            <span className="font-automata text-lg font-bold campus-gradient bg-clip-text text-transparent">
              CampusSphere
            </span>
          </Link>
          <div className="flex items-center gap-2.5">
            <AuthLanguageToggle tone="light" className="lg:hidden" />
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 font-manrope text-xs font-semibold text-zinc-500 hover:text-[#18181b] transition-colors"
            >
              <ArrowLeft size={14} weight="bold" aria-hidden="true" />
              {t("forgotPassword.back", { defaultValue: "Connexion" })}
            </Link>
          </div>
        </div>

        <div className="w-full max-w-md mx-auto my-10">
          {stage === "checking" && (
            <div className="text-center space-y-4 rounded-3xl bg-[#faf8f5] border border-black/8 p-8">
              <Spinner size={28} className="animate-spin text-[#ff9800] mx-auto" aria-hidden="true" />
              <p className="font-manrope text-sm text-zinc-600">
                {t("resetPassword.checkingSession", { defaultValue: "Vérification du lien de réinitialisation…" })}
              </p>
            </div>
          )}

          {stage === "invalid" && (
            <div className="text-center space-y-5 rounded-3xl bg-[#faf8f5] border border-black/8 p-6 sm:p-8">
              <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                <WarningCircle size={32} weight="duotone" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold text-[#18181b] mb-2">
                  {t("resetPassword.invalidLinkTitle", { defaultValue: "Lien expiré ou invalide" })}
                </h1>
                <p className="font-manrope text-sm text-zinc-600 leading-relaxed">
                  {t("resetPassword.invalidLinkDesc", {
                    defaultValue: "Ce lien de réinitialisation n’est plus valide ou a déjà été utilisé.",
                  })}
                </p>
              </div>
              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => navigate("/forgot-password")}
                  className="w-full h-11 rounded-full bg-[#ff9800] hover:bg-[#f57c00] text-white font-manrope text-sm font-semibold shadow-md shadow-[#ff9800]/25 transition-all"
                >
                  {t("resetPassword.requestNewLink", { defaultValue: "Demander un nouveau lien" })}
                </button>
                <Link
                  to="/login"
                  className="font-manrope text-xs font-semibold text-zinc-500 hover:text-[#18181b] py-2 transition-colors"
                >
                  {t("forgotPassword.backToLogin", { defaultValue: "Retour à la connexion" })}
                </Link>
              </div>
            </div>
          )}

          {stage === "ready" && (
            <>
              <div className="mb-7">
                <div className="w-12 h-12 rounded-2xl bg-[#fff7ed] text-[#ff9800] flex items-center justify-center mb-4">
                  <Lock size={24} weight="duotone" aria-hidden="true" />
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#18181b] tracking-tight">
                  {t("resetPassword.title", { defaultValue: "Nouveau mot de passe" })}
                </h1>
                <p className="font-manrope text-sm sm:text-base text-zinc-500 mt-1.5 leading-relaxed">
                  {t("resetPassword.subtitle", {
                    defaultValue: "Choisis un mot de passe robuste d’au moins 8 caractères.",
                  })}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {Object.keys(errors).length > 0 && (
                  <Alert variant="destructive">
                    <WarningCircle size={16} weight="duotone" className="h-4 w-4" />
                    <AlertDescription>
                      {t("login.validationError", {
                        defaultValue: "Veuillez corriger les erreurs ci-dessous",
                      })}
                    </AlertDescription>
                  </Alert>
                )}

                <div className="space-y-1.5">
                  <Label
                    htmlFor="reset-password"
                    className="font-manrope text-sm font-semibold text-[#18181b]"
                  >
                    {t("resetPassword.newPasswordLabel", { defaultValue: "Nouveau mot de passe" })}
                  </Label>
                  <div className="relative">
                    <Lock
                      size={17}
                      weight="duotone"
                      aria-hidden="true"
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
                    />
                    <Input
                      id="reset-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder={t("resetPassword.newPasswordPlaceholder", { defaultValue: "••••••••" })}
                      className={`h-11 pl-10 pr-11 bg-white border-black/15 text-[#18181b] placeholder:text-zinc-400 focus-visible:ring-[#ff9800] focus-visible:border-[#ff9800] ${
                        errors.password ? "border-destructive" : ""
                      }`}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      aria-label={
                        showPassword
                          ? t("sidePanel.hidePassword", { defaultValue: "Masquer le mot de passe" })
                          : t("sidePanel.showPassword", { defaultValue: "Afficher le mot de passe" })
                      }
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-[#18181b] transition-colors"
                    >
                      {showPassword ? (
                        <EyeSlash size={18} weight="duotone" aria-hidden="true" />
                      ) : (
                        <Eye size={18} weight="duotone" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="reset-confirm-password"
                    className="font-manrope text-sm font-semibold text-[#18181b]"
                  >
                    {t("resetPassword.confirmPasswordLabel", { defaultValue: "Confirmer le mot de passe" })}
                  </Label>
                  <div className="relative">
                    <Lock
                      size={17}
                      weight="duotone"
                      aria-hidden="true"
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
                    />
                    <Input
                      id="reset-confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder={t("resetPassword.confirmPasswordPlaceholder", { defaultValue: "••••••••" })}
                      className={`h-11 pl-10 pr-11 bg-white border-black/15 text-[#18181b] placeholder:text-zinc-400 focus-visible:ring-[#ff9800] focus-visible:border-[#ff9800] ${
                        errors.confirmPassword ? "border-destructive" : ""
                      }`}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      aria-label={
                        showConfirmPassword
                          ? t("sidePanel.hidePassword", { defaultValue: "Masquer le mot de passe" })
                          : t("sidePanel.showPassword", { defaultValue: "Afficher le mot de passe" })
                      }
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-[#18181b] transition-colors"
                    >
                      {showConfirmPassword ? (
                        <EyeSlash size={18} weight="duotone" aria-hidden="true" />
                      ) : (
                        <Eye size={18} weight="duotone" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="text-xs text-destructive">{errors.confirmPassword}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-11 rounded-full bg-[#ff9800] hover:bg-[#f57c00] text-white font-manrope text-sm font-semibold shadow-md shadow-[#ff9800]/25 inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60 disabled:pointer-events-none"
                >
                  {isSubmitting ? (
                    <>
                      <Spinner size={17} className="animate-spin" aria-hidden="true" />
                      {t("resetPassword.submittingButton", { defaultValue: "Mise à jour..." })}
                    </>
                  ) : (
                    t("resetPassword.submitButton", { defaultValue: "Mettre à jour le mot de passe" })
                  )}
                </button>
              </form>
            </>
          )}

          {stage === "success" && (
            <div className="text-center space-y-5 rounded-3xl bg-[#faf8f5] border border-black/8 p-6 sm:p-8">
              <div className="w-16 h-16 rounded-2xl bg-[#fff7ed] text-[#ff9800] flex items-center justify-center mx-auto">
                <CheckCircle size={32} weight="duotone" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold text-[#18181b] mb-2">
                  {t("resetPassword.successTitle", { defaultValue: "Mot de passe mis à jour !" })}
                </h1>
                <p className="font-manrope text-sm text-zinc-600 leading-relaxed">
                  {t("resetPassword.successDesc", {
                    defaultValue: "Ton mot de passe a été réinitialisé avec succès.",
                  })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/login", { replace: true })}
                className="w-full h-11 rounded-full bg-[#09090b] hover:bg-zinc-800 text-white font-manrope text-sm font-semibold transition-colors"
              >
                {t("resetPassword.backToLogin", { defaultValue: "Se connecter" })}
              </button>
            </div>
          )}
        </div>

        <p className="text-center font-manrope text-xs text-zinc-400 max-w-md mx-auto">
          {t("sidePanel.needHelp", { defaultValue: "Besoin d’aide ?" })}{" "}
          <Link to="/cs/contact" className="text-zinc-600 hover:text-[#e65100] underline">
            {t("sidePanel.contactSupport", { defaultValue: "Contacter le support" })}
          </Link>
        </p>
      </div>

      <AuthSidePanel />
    </div>
  );
}
export default ResetPassword;
