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
  Globe,
  Lock,
  Spinner,
  WarningCircle,
} from "@phosphor-icons/react";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { AuthLanguageToggle, AuthSidePanel } from "@/components/auth/AuthSidePanel";
import { SectorCombobox } from "@/components/forms/SectorCombobox";
import { PartnerCityCombobox } from "@/components/forms/PartnerCityCombobox";
import { registerPartner } from "@/services/api";
import { useAuth } from "@/contexts/AuthContext";
import type { PartnerOrganizationType } from "@/types";

const ORG_TYPE_OPTIONS: { value: PartnerOrganizationType; label: string }[] = [
  { value: "entreprise", label: "Entreprise" },
  { value: "club", label: "Club universitaire / étudiant" },
  { value: "association", label: "Association" },
  { value: "institution", label: "Institution / École" },
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function PartnerRegister() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user: activeUser, switchToPartnerSession } = useAuth();

  const [step, setStep] = useState<1 | 2>(1);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    organizationType: "entreprise" as PartnerOrganizationType,
    email: "",
    password: "",
    confirmPassword: "",
    sector: "",
    city: "",
    website: "",
    description: "",
  });

  const validateStep1 = (): boolean => {
    setErrorMsg("");
    if (!formData.name.trim()) {
      setErrorMsg("Le nom de l'organisation est obligatoire.");
      return false;
    }
    if (!formData.email.trim() || !EMAIL_REGEX.test(formData.email.trim())) {
      setErrorMsg("Veuillez renseigner une adresse email professionnelle valide.");
      return false;
    }
    if (formData.password.length < 8) {
      setErrorMsg("Le mot de passe doit contenir au moins 8 caractères.");
      return false;
    }
    if (formData.password !== formData.confirmPassword) {
      setErrorMsg("Les deux mots de passe ne correspondent pas.");
      return false;
    }
    return true;
  };

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep1()) return;
    setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep1()) {
      setStep(1);
      return;
    }

    setIsLoading(true);
    try {
      const result = await registerPartner({
        name: formData.name.trim(),
        organizationType: formData.organizationType,
        email: formData.email.trim(),
        password: formData.password,
        sector: formData.sector.trim() || undefined,
        city: formData.city.trim() || undefined,
        website: formData.website.trim() || undefined,
        description: formData.description.trim() || undefined,
      });
      await switchToPartnerSession(result.user, result.tokens);
      toast({
        title: "Page Impact Partner créée !",
        description: `Bienvenue ${result.partner.name}. Vous pouvez dès maintenant publier et personnaliser votre page.`,
      });
      navigate(`/partners/${result.partner.slug}`, { replace: true });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Impossible de créer votre page partenaire pour le moment.";
      setErrorMsg(msg);
      toast({
        variant: "destructive",
        title: "Erreur lors de la création",
        description: msg,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="cs-pub-font min-h-screen bg-white text-[#18181b] grid lg:grid-cols-2">
      <Helmet>
        <title>Créer une page Impact Partner — CampusSphere</title>
        <meta
          name="description"
          content="Créez votre page officielle Impact Partner sur CampusSphere et publiez vos opportunités, événements et Sphères auprès des étudiants."
        />
      </Helmet>

      {/* Colonne Formulaire */}
      <div className="flex flex-col justify-between px-4 sm:px-10 lg:px-14 py-6 sm:py-8 overflow-y-auto">
        <div className="flex items-center justify-between max-w-lg w-full mx-auto gap-2">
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

        <div className="w-full max-w-lg mx-auto my-8">
          <div className="mb-6">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ff9800]/10 text-[#e65100] font-manrope text-xs font-semibold mb-3">
              <Buildings size={14} weight="duotone" aria-hidden="true" />
              Impact Partner
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#18181b] tracking-tight">
              Créer une page organisation
            </h1>
            <p className="font-manrope text-sm sm:text-base text-zinc-500 mt-1.5">
              Lancez votre page publique immédiatement pour partager vos offres, événements et Sphères.
            </p>
          </div>

          {activeUser &&
            !activeUser.isPartner &&
            !activeUser.is_partner &&
            (activeUser.role || "").toLowerCase() !== "impact_partner" && (
              <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
                Session étudiante active (<strong>@{activeUser.username}</strong>). Cette page Impact Partner est indépendante : sa création basculera votre session vers cet espace organisation.
              </div>
            )}

          {/* Stepper Indicator */}
          <div className="mb-6 space-y-2">
            <div className="flex items-center justify-between text-xs font-manrope font-semibold">
              <span className={step === 1 ? "text-[#e65100]" : "text-zinc-500"}>
                Étape 1/2 · Compte & Organisation
              </span>
              <span className={step === 2 ? "text-[#e65100]" : "text-zinc-400"}>
                Étape 2/2 · Profil public
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
              <div
                className={`h-full rounded-full bg-[#ff9800] transition-all duration-300 ${
                  step === 1 ? "w-1/2" : "w-full"
                }`}
              />
            </div>
          </div>

          {errorMsg && (
            <Alert variant="destructive" className="mb-4">
              <WarningCircle size={16} weight="duotone" className="h-4 w-4" />
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          )}

          {step === 1 ? (
            <form onSubmit={handleNextStep} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="partner-name" className="font-manrope text-sm font-semibold text-[#18181b]">
                  Nom de l'organisation *
                </Label>
                <div className="relative">
                  <Buildings
                    size={17}
                    weight="duotone"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                    aria-hidden="true"
                  />
                  <Input
                    id="partner-name"
                    placeholder="Ex. Tech Solutions, Club Informatique, Association..."
                    value={formData.name}
                    onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                    required
                    className="pl-10 h-11 bg-white border-black/15 text-[#18181b] placeholder:text-zinc-400 focus-visible:ring-[#ff9800] focus-visible:border-[#ff9800]"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="partner-type" className="font-manrope text-sm font-semibold text-[#18181b]">
                    Type d'organisation *
                  </Label>
                  <Select
                    value={formData.organizationType}
                    onValueChange={(val) =>
                      setFormData((p) => ({ ...p, organizationType: val as PartnerOrganizationType }))
                    }
                  >
                    <SelectTrigger
                      id="partner-type"
                      className="h-11 bg-white border-black/15 text-[#18181b] focus:ring-[#ff9800] focus:border-[#ff9800]"
                    >
                      <SelectValue placeholder="Sélectionnez le type" />
                    </SelectTrigger>
                    <SelectContent>
                      {ORG_TYPE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="partner-email" className="font-manrope text-sm font-semibold text-[#18181b]">
                    Email professionnel *
                  </Label>
                  <div className="relative">
                    <Envelope
                      size={17}
                      weight="duotone"
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                      aria-hidden="true"
                    />
                    <Input
                      id="partner-email"
                      type="email"
                      placeholder="contact@organisation.com"
                      value={formData.email}
                      onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
                      required
                      className="pl-10 h-11 bg-white border-black/15 text-[#18181b] placeholder:text-zinc-400 focus-visible:ring-[#ff9800] focus-visible:border-[#ff9800]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="partner-password" className="font-manrope text-sm font-semibold text-[#18181b]">
                    Mot de passe *
                  </Label>
                  <div className="relative">
                    <Lock
                      size={17}
                      weight="duotone"
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                      aria-hidden="true"
                    />
                    <Input
                      id="partner-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Min. 8 caractères"
                      value={formData.password}
                      onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))}
                      required
                      minLength={8}
                      className="pl-10 pr-10 h-11 bg-white border-black/15 text-[#18181b] placeholder:text-zinc-400 focus-visible:ring-[#ff9800] focus-visible:border-[#ff9800]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Masquer" : "Afficher"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-[#18181b]"
                    >
                      {showPassword ? <EyeSlash size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="partner-confirm" className="font-manrope text-sm font-semibold text-[#18181b]">
                    Confirmer le mot de passe *
                  </Label>
                  <div className="relative">
                    <Lock
                      size={17}
                      weight="duotone"
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                      aria-hidden="true"
                    />
                    <Input
                      id="partner-confirm"
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="Répéter le mot de passe"
                      value={formData.confirmPassword}
                      onChange={(e) => setFormData((p) => ({ ...p, confirmPassword: e.target.value }))}
                      required
                      minLength={8}
                      className="pl-10 pr-10 h-11 bg-white border-black/15 text-[#18181b] placeholder:text-zinc-400 focus-visible:ring-[#ff9800] focus-visible:border-[#ff9800]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? "Masquer" : "Afficher"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-[#18181b]"
                    >
                      {showConfirmPassword ? <EyeSlash size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-11 rounded-full bg-[#ff9800] hover:bg-[#f57c00] text-white font-manrope text-sm font-semibold shadow-md shadow-[#ff9800]/25 inline-flex items-center justify-center gap-2 transition-all"
              >
                Continuer
                <ArrowRight size={16} weight="bold" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label className="font-manrope text-sm font-semibold text-[#18181b]">
                  Secteur d'activité
                </Label>
                <SectorCombobox
                  value={formData.sector}
                  onValueChange={(val) => setFormData((p) => ({ ...p, sector: val }))}
                  placeholder="Sélectionner ou saisir un secteur"
                  className="h-11 bg-white border-black/15 text-[#18181b] font-normal hover:bg-zinc-50 hover:text-[#18181b]"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="font-manrope text-sm font-semibold text-[#18181b]">
                  Ville / Implantation
                </Label>
                <PartnerCityCombobox
                  value={formData.city}
                  onValueChange={(val) => setFormData((p) => ({ ...p, city: val }))}
                  placeholder="Sélectionner ou saisir une ville"
                  className="h-11 bg-white border-black/15 text-[#18181b] font-normal hover:bg-zinc-50 hover:text-[#18181b]"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="partner-website" className="font-manrope text-sm font-semibold text-[#18181b]">
                  Site web officiel
                </Label>
                <div className="relative">
                  <Globe
                    size={17}
                    weight="duotone"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                    aria-hidden="true"
                  />
                  <Input
                    id="partner-website"
                    placeholder="https://votre-organisation.com"
                    value={formData.website}
                    onChange={(e) => setFormData((p) => ({ ...p, website: e.target.value }))}
                    className="pl-10 h-11 bg-white border-black/15 text-[#18181b] placeholder:text-zinc-400 focus-visible:ring-[#ff9800] focus-visible:border-[#ff9800]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="partner-description" className="font-manrope text-sm font-semibold text-[#18181b]">
                  Présentation de l'organisation
                </Label>
                <Textarea
                  id="partner-description"
                  rows={4}
                  placeholder="Décrivez brièvement votre organisation et ce que vous partagez avec les étudiants..."
                  value={formData.description}
                  onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                  className="bg-white border-black/15 text-[#18181b] placeholder:text-zinc-400 resize-y focus-visible:ring-[#ff9800] focus-visible:border-[#ff9800]"
                />
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg("");
                    setStep(1);
                  }}
                  disabled={isLoading}
                  className="h-11 px-5 rounded-full border border-black/15 bg-white hover:bg-zinc-50 text-[#18181b] font-manrope text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  <ArrowLeft size={16} weight="bold" aria-hidden="true" />
                  Retour
                </button>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex-1 h-11 rounded-full bg-[#ff9800] hover:bg-[#f57c00] text-white font-manrope text-sm font-semibold shadow-md shadow-[#ff9800]/25 inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60 disabled:pointer-events-none"
                >
                  {isLoading ? (
                    <>
                      <Spinner size={17} className="animate-spin" aria-hidden="true" />
                      Création en cours...
                    </>
                  ) : (
                    <>
                      Créer la page Impact Partner
                      <ArrowRight size={16} weight="bold" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          <div className="mt-5 text-center space-y-2">
            <p className="font-manrope text-sm text-zinc-500">
              Votre organisation a déjà une page ?{" "}
              <Link to="/partners/login" className="font-manrope font-semibold text-[#e65100] hover:underline">
                Se connecter
              </Link>
            </p>
            <p className="font-manrope text-xs text-zinc-400">
              Vous êtes étudiant ?{" "}
              <Link to="/register" className="text-zinc-600 hover:text-[#e65100] underline">
                Créer un compte étudiant
              </Link>
            </p>
          </div>
        </div>

        <p className="text-center font-manrope text-xs text-zinc-400 max-w-lg mx-auto leading-relaxed">
          En créant une page partenaire, vous acceptez nos{" "}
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

export default PartnerRegister;
