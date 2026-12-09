import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Buildings,
  Envelope,
  Eye,
  EyeSlash,
  Lock,
  Spinner,
  WarningCircle,
} from "@phosphor-icons/react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { AuthLanguageToggle, AuthSidePanel } from "@/components/auth/AuthSidePanel";
import { loginPartner } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";

export function PartnerLogin() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user: activeUser, switchToPartnerSession } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!email.trim() || !password) {
      setErrorMsg("Veuillez renseigner votre email professionnel et votre mot de passe.");
      return;
    }

    setIsLoading(true);
    try {
      const result = await loginPartner({ email: email.trim(), password });
      await switchToPartnerSession(result.user, result.tokens);
      toast({
        title: "Connexion réussie !",
        description: `Vous gérez maintenant la page ${result.partner.name}.`,
      });
      navigate(`/partners/${result.partner.slug}`, { replace: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Email ou mot de passe partenaire incorrect.";
      setErrorMsg(msg);
      toast({
        variant: "destructive",
        title: "Erreur de connexion",
        description: msg,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="cs-pub-font min-h-screen bg-white text-[#18181b] grid lg:grid-cols-2">
      <Helmet>
        <title>Connexion Impact Partner — CampusSphere</title>
        <meta
          name="description"
          content="Connectez-vous à votre espace organisation Impact Partner sur CampusSphere."
        />
      </Helmet>

      {/* Colonne Formulaire */}
      <div className="flex flex-col justify-between px-4 sm:px-10 lg:px-14 py-6 sm:py-8 overflow-y-auto">
        <div className="flex items-center justify-between max-w-md w-full mx-auto gap-2">
          <Link
            to="/cs"
            className="inline-flex items-center gap-2.5 group hover:opacity-90 transition-opacity"
          >
            <img src="/CS.svg" alt="CampusSphere" className="w-8 h-8" />
            <span className="font-automata text-lg font-bold campus-gradient bg-clip-text text-transparent">
              CampusSphere
            </span>
          </Link>
          <div className="flex items-center gap-2.5">
            <AuthLanguageToggle tone="light" className="lg:hidden" />
            <Link
              to="/cs/become-partner"
              className="hidden lg:inline-flex items-center gap-1.5 font-manrope text-xs font-semibold text-zinc-500 hover:text-[#18181b] transition-colors"
            >
              <ArrowLeft size={14} weight="bold" aria-hidden="true" />
              Espace Partenaires
            </Link>
          </div>
        </div>

        <div className="w-full max-w-md mx-auto my-10">
          <div className="mb-7">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ff9800]/10 text-[#e65100] font-manrope text-xs font-semibold mb-3">
              <Buildings size={14} weight="duotone" aria-hidden="true" />
              Impact Partner
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#18181b] tracking-tight">
              Connexion organisation
            </h1>
            <p className="font-manrope text-sm sm:text-base text-zinc-500 mt-1.5">
              Accédez à votre page partenaire, vos publications, événements et messages.
            </p>
          </div>

          {activeUser &&
            !activeUser.isPartner &&
            !activeUser.is_partner &&
            (activeUser.role || "").toLowerCase() !== "impact_partner" && (
              <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
                Session étudiante active (<strong>@{activeUser.username}</strong>). La connexion à une page Impact Partner basculera votre session vers cet espace organisation indépendant.
              </div>
            )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <Alert variant="destructive">
                <WarningCircle size={16} weight="duotone" className="h-4 w-4" />
                <AlertDescription>{errorMsg}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="partner-login-email" className="font-manrope text-sm font-semibold text-[#18181b]">
                Email professionnel
              </Label>
              <div className="relative">
                <Envelope
                  size={17}
                  weight="duotone"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                  aria-hidden="true"
                />
                <Input
                  id="partner-login-email"
                  type="email"
                  placeholder="contact@organisation.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="pl-10 h-11 bg-white border-black/15 text-[#18181b] placeholder:text-zinc-400 focus-visible:ring-[#ff9800] focus-visible:border-[#ff9800]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="partner-login-password" className="font-manrope text-sm font-semibold text-[#18181b]">
                Mot de passe
              </Label>
              <div className="relative">
                <Lock
                  size={17}
                  weight="duotone"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                  aria-hidden="true"
                />
                <Input
                  id="partner-login-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="pl-10 pr-10 h-11 bg-white border-black/15 text-[#18181b] placeholder:text-zinc-400 focus-visible:ring-[#ff9800] focus-visible:border-[#ff9800]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-[#18181b] transition-colors"
                >
                  {showPassword ? <EyeSlash size={18} weight="duotone" /> : <Eye size={18} weight="duotone" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 rounded-full bg-[#ff9800] hover:bg-[#f57c00] text-white font-manrope text-sm font-semibold shadow-md shadow-[#ff9800]/25 inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60 disabled:pointer-events-none"
            >
              {isLoading ? (
                <>
                  <Spinner size={17} className="animate-spin" aria-hidden="true" />
                  Connexion...
                </>
              ) : (
                <>
                  Accéder à ma page
                  <ArrowRight size={16} weight="bold" aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 space-y-3 text-center">
            <p className="font-manrope text-sm text-zinc-500">
              Pas encore de page organisation ?{" "}
              <Link to="/partners/register" className="font-manrope font-semibold text-[#e65100] hover:underline">
                Créer une page Impact Partner
              </Link>
            </p>
            <div className="pt-3 border-t border-black/10">
              <p className="font-manrope text-xs text-zinc-500">
                Vous êtes étudiant ?{" "}
                <Link to="/login" className="font-manrope font-semibold text-[#18181b] hover:text-[#e65100] underline">
                  Connexion étudiante
                </Link>
              </p>
            </div>
          </div>
        </div>

        <p className="text-center font-manrope text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
          En continuant, vous acceptez nos{" "}
          <Link to="/cs/policies/terms" className="text-zinc-600 hover:text-[#e65100] underline">
            Conditions d’utilisation
          </Link>{" "}
          et notre{" "}
          <Link to="/cs/policies/privacy" className="text-zinc-600 hover:text-[#e65100] underline">
            Politique de confidentialité
          </Link>
          .
        </p>
      </div>

      <AuthSidePanel />
    </div>
  );
}

export default PartnerLogin;
