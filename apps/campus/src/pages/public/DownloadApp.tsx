import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import QRCode from "qrcode";
import {
  AndroidLogo,
  AppleLogo,
  ArrowDown,
  ArrowsLeftRight,
  ArrowUpRight,
  BellRinging,
  CheckCircle,
  Desktop,
  DeviceMobile,
  DownloadSimple,
  Export,
  FilePdf,
  Minus,
  PlusSquare,
  ShareNetwork,
  ShieldCheck,
  WhatsappLogo,
} from "@phosphor-icons/react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import {
  PUBLIC_EASE,
  PublicMotionProvider,
  Reveal,
  StaggerGrid,
  StaggerItem,
} from "@/components/public/PublicMotion";
import { APP_VERSION } from "@/lib/appVersion";
import "@/styles/public-pages.css";

interface AndroidReleaseManifest {
  version: string;
  apkUrl: string;
  releaseNotes?: string;
  releasedAt?: string;
}

type PlatformTab = "android" | "ios" | "web";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const FALLBACK_APK_URL =
  (import.meta.env.VITE_CAMPUS_ANDROID_APK_URL as string | undefined)?.trim() || "";

const HERO_PILLARS = [
  {
    num: "01",
    title: "Android (APK officiel)",
    desc: "Application native signée, alertes FCM temps réel et partage direct depuis WhatsApp.",
  },
  {
    num: "02",
    title: "iPhone & iPad (Safari)",
    desc: "Installation en 2 clics sur l'écran d'accueil avec mode plein écran et notifications Push iOS 16.4+.",
  },
  {
    num: "03",
    title: "Écosystème connecté",
    desc: "Bascule en 1 clic vers Sphera IA sans ressaisir tes identifiants, sur mobile comme sur ordinateur.",
  },
] as const;

const CAPABILITIES = [
  {
    icon: BellRinging,
    num: "01",
    title: "Alertes Push temps réel",
    desc: "Messages, commentaires, invitations et nouvelles activités : tu es prévenu immédiatement sur Android, iPhone et ordinateur.",
  },
  {
    icon: ShareNetwork,
    num: "02",
    title: "WhatsApp → Ressources",
    desc: "Sur Android, appuie sur Partager → CampusSphere sur un PDF ou une photo reçue dans un groupe de promo pour la publier directement.",
  },
  {
    icon: ArrowsLeftRight,
    num: "03",
    title: "SSO natif avec Sphera",
    desc: "Passe de CampusSphere à Sphera IA en un geste sans te reconnecter, que tu utilises l'APK Android, Safari iPhone ou Chrome.",
  },
  {
    icon: FilePdf,
    num: "04",
    title: "Téléchargements & hors-ligne",
    desc: "Enregistre ou transfère les fiches, annales et dossiers ZIP sur ton téléphone avec détection hors-ligne intégrée.",
  },
] as const;

const COMPATIBILITY_ROWS = [
  { label: "Notifications Push (messages, sphères, commentaires, activités)", android: true, ios: true, web: true },
  { label: "Icône sur l'écran d'accueil & mode plein écran", android: true, ios: true, web: true },
  { label: "SSO 1-clic CampusSphere ⇄ Sphera", android: true, ios: true, web: true },
  { label: "Partage natif (posts, ressources, événements)", android: true, ios: true, web: true },
  { label: "Téléchargement PDF / ZIP & bannière hors-ligne", android: true, ios: true, web: true },
  { label: "Partager un PDF depuis WhatsApp → CampusSphere", android: true, ios: false, web: false },
] as const;

export function DownloadApp(): JSX.Element {
  const [activeTab, setActiveTab] = useState<PlatformTab>(() => {
    if (typeof navigator === "undefined") return "android";
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
    if (/Android/i.test(ua)) return "android";
    return "android";
  });
  const [release, setRelease] = useState<AndroidReleaseManifest | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [pwaInstalled, setPwaInstalled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/android-release.json?t=${Date.now()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AndroidReleaseManifest | null) => {
        if (!cancelled && data?.version) {
          setRelease(data);
        }
      })
      .catch(() => {});

    void QRCode.toDataURL("https://campussphere.app/download", {
      width: 220,
      margin: 1,
      color: { dark: "#09090B", light: "#FFFFFF" },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setPwaInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      cancelled = true;
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const apkUrl = release?.apkUrl?.trim() || FALLBACK_APK_URL;
  const displayVersion = release?.version || APP_VERSION;

  const handleInstallPwa = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setPwaInstalled(true);
    }
    setDeferredPrompt(null);
  };

  return (
    <PublicMotionProvider>
      <Helmet>
        <title>Télécharger CampusSphere Mobile (Android &amp; iPhone) — CampusSphere</title>
        <meta
          name="description"
          content="Installe CampusSphere sur Android (APK officiel), iPhone Safari ou navigateur Web : notifications push temps réel, partage WhatsApp vers Ressources et connexion 1-clic avec Sphera."
        />
        <link rel="canonical" href="https://campussphere.app/download" />
        <meta property="og:type" content="website" />
        <meta property="og:title" content="Télécharger CampusSphere Mobile (Android & iPhone)" />
        <meta
          property="og:description"
          content="Notifications push temps réel pour tes DM, sphères et annales + SSO natif avec Sphera."
        />
        <meta property="og:url" content="https://campussphere.app/download" />
        <meta property="og:image" content="https://campussphere.app/landing/hero-campus.webp" />
        <meta property="og:site_name" content="CampusSphere" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content="https://campussphere.app/landing/hero-campus.webp" />
      </Helmet>

      <Header />

      <main className="cs-public">
        {/* ── 01. Hero éditorial centré (même ADN que About / FAQ / Impact Score) ── */}
        <section className="pub-hero" aria-labelledby="download-title">
          <div className="pub-hero-grid-bg" aria-hidden="true" />
          <div className="pub-hero-glow" aria-hidden="true" />
          <div className="pub-container">
            <div className="pub-hero-center">
              <motion.h1
                id="download-title"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.54, ease: PUBLIC_EASE }}
              >
                Tout ton campus,<br />
                <em>dans ta poche.</em>
              </motion.h1>
              <motion.p
                className="pub-hero-lede"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.08, ease: PUBLIC_EASE }}
              >
                Installe CampusSphere v{displayVersion} sur Android, iPhone (Safari) ou ordinateur
                pour rester connecté à ton campus et recevoir tes messages et notifications en temps
                réel.
              </motion.p>
              <motion.div
                className="pub-hero-actions"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.48, delay: 0.16, ease: PUBLIC_EASE }}
              >
                {apkUrl ? (
                  <a href={apkUrl} download className="pub-btn pub-btn-orange">
                    <DownloadSimple size={17} weight="bold" className="pub-icon-static" aria-hidden="true" />
                    <span>Télécharger l&apos;APK Android (v{displayVersion})</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    className="pub-btn pub-btn-orange"
                    onClick={() => {
                      setActiveTab("android");
                      document.getElementById("installer")?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    <DownloadSimple size={17} weight="bold" className="pub-icon-static" aria-hidden="true" />
                    <span>Installer CampusSphere</span>
                  </button>
                )}
                <button
                  type="button"
                  className="pub-btn pub-btn-ghost-light"
                  onClick={() => {
                    setActiveTab("ios");
                    document.getElementById("installer")?.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  <span>Guide iPhone / Safari</span>
                  <ArrowDown size={16} weight="duotone" className="pub-icon-down" aria-hidden="true" />
                </button>
              </motion.div>
            </div>

            <StaggerGrid className="pub-hero-pillars" mount delayChildren={0.2} stagger={0.07}>
              {HERO_PILLARS.map((pillar) => (
                <StaggerItem key={pillar.num} className="pub-hero-pillar" y={14}>
                  <span className="pub-hero-pillar-num">{pillar.num}</span>
                  <b>{pillar.title}</b>
                  <p>{pillar.desc}</p>
                </StaggerItem>
              ))}
            </StaggerGrid>
          </div>
        </section>

        {/* ── 02. Installation guidée (Surface claire #ffffff) ── */}
        <section className="pub-section pub-light" id="installer" aria-labelledby="install-heading">
          <div className="pub-container">
            <Reveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
              <div className="max-w-2xl">
                <h2 className="pub-h2" id="install-heading">
                  Choisis ton appareil,<br />
                  <em>prêt en 30 secondes.</em>
                </h2>
                <p className="pub-lede">
                  Une expérience fluide et des notifications push natives, que tu sois sur Android,
                  iPhone ou navigateur Web.
                </p>
              </div>

              {/* Switcher pilule cohérent avec pub-btn */}
              <div
                role="tablist"
                aria-label="Plateforme d'installation"
                className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-[#f6f4ee] border border-black/10 p-1.5 self-start lg:self-end"
              >
                {(
                  [
                    { id: "android", label: "Android (APK)", icon: AndroidLogo },
                    { id: "ios", label: "iPhone Safari", icon: AppleLogo },
                    { id: "web", label: "Web & PC", icon: Desktop },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all cursor-pointer ${
                        active
                          ? "bg-[#09090b] text-white shadow-sm"
                          : "text-[#52525b] hover:text-[#18181b]"
                      }`}
                    >
                      <Icon size={16} weight={active ? "fill" : "duotone"} aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </Reveal>

            {/* Panneau actif dans la grammaire .pub-contact-card (papier chaud + blanc) */}
            <div className="rounded-[26px] bg-[#f6f4ee] border border-black/[0.08] p-6 sm:p-10">
              {activeTab === "android" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <div className="lg:col-span-8 space-y-6">
                    <div className="flex items-center gap-4">
                      <img
                        src="/cs-app-icon.png"
                        alt="Icône CampusSphere"
                        className="w-16 h-16 rounded-2xl shadow-md bg-[#ff9800] shrink-0"
                      />
                      <div>
                        <span className="inline-block text-xs font-bold uppercase tracking-[0.12em] text-[#f57c00]">
                          Application Android officielle
                        </span>
                        <h3 className="text-2xl sm:text-3xl font-bold text-[#18181b] mt-0.5">
                          CampusSphere v{displayVersion}
                        </h3>
                        <p className="text-sm text-[#52525b]">
                          APK signé · Android 8.0 et supérieur · Mises à jour notifiées dans l&apos;app
                        </p>
                      </div>
                    </div>

                    {release?.releaseNotes && (
                      <p className="text-sm sm:text-base text-[#3f3f46] leading-relaxed">
                        {release.releaseNotes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      {apkUrl ? (
                        <a href={apkUrl} download className="pub-btn pub-btn-orange">
                          <DownloadSimple size={18} weight="bold" className="pub-icon-static" />
                          <span>Télécharger l&apos;APK Android</span>
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-2 rounded-full border border-[#ff9800]/40 bg-[#fff7ed] text-[#c2410c] font-semibold text-sm px-5 py-3">
                          <DownloadSimple size={17} weight="bold" />
                          <span>Build APK v{displayVersion} prêt à être publié</span>
                        </span>
                      )}

                      {deferredPrompt && !pwaInstalled && (
                        <button
                          type="button"
                          onClick={() => void handleInstallPwa()}
                          className="pub-btn pub-btn-dark"
                        >
                          <DeviceMobile size={17} className="pub-icon-static" />
                          <span>Installer en PWA Chrome</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                      {[
                        {
                          num: "01",
                          title: "Télécharge l'APK",
                          desc: "Clique sur le bouton orange pour récupérer campussphere-release.apk.",
                        },
                        {
                          num: "02",
                          title: "Autorise l'installation",
                          desc: "Active une seule fois « Autoriser depuis cette source » si Android le demande.",
                        },
                        {
                          num: "03",
                          title: "Active les notifications",
                          desc: "Connecte-toi et accepte les notifications pour recevoir tes messages et activités en direct.",
                        },
                      ].map((step) => (
                        <div
                          key={step.num}
                          className="rounded-2xl bg-white border border-black/[0.07] p-4 space-y-1.5"
                        >
                          <span className="text-xs font-bold tracking-[0.1em] text-[#ff9800]">
                            {step.num}
                          </span>
                          <h4 className="text-sm font-bold text-[#18181b]">{step.title}</h4>
                          <p className="text-xs text-[#52525b] leading-relaxed">{step.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-4 flex flex-col items-center justify-center rounded-2xl bg-white border border-black/[0.08] p-6 text-center shadow-sm">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt="QR code CampusSphere Mobile"
                        className="w-40 h-40 rounded-xl border border-black/5 p-2 bg-white"
                      />
                    ) : (
                      <div className="w-40 h-40 rounded-xl bg-zinc-100 animate-pulse" />
                    )}
                    <h4 className="mt-4 text-sm font-bold text-[#18181b]">
                      Scanne avec ton téléphone
                    </h4>
                    <p className="mt-1 text-xs text-[#52525b] max-w-[220px]">
                      Ouvre directement cette page sur Android ou iPhone pour installer l&apos;app.
                    </p>
                  </div>
                </div>
              )}

              {activeTab === "ios" && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <img
                        src="/cs-app-icon.png"
                        alt="Icône CampusSphere"
                        className="w-16 h-16 rounded-2xl shadow-md bg-[#ff9800] shrink-0"
                      />
                      <div>
                        <span className="inline-block text-xs font-bold uppercase tracking-[0.12em] text-[#f57c00]">
                          iPhone &amp; iPad · Sans App Store
                        </span>
                        <h3 className="text-2xl sm:text-3xl font-bold text-[#18181b] mt-0.5">
                          Installation Safari + Push iOS 16.4+
                        </h3>
                        <p className="text-sm text-[#52525b]">
                          Icône dédiée, plein écran natif et notifications push directement depuis Safari.
                        </p>
                      </div>
                    </div>
                    <Link to="/login" className="pub-btn pub-btn-dark self-start sm:self-center">
                      <span>Ouvrir CampusSphere</span>
                      <ArrowUpRight size={16} />
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="rounded-2xl bg-white border border-black/[0.07] p-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold tracking-[0.1em] text-[#ff9800]">01</span>
                        <AppleLogo size={18} className="text-[#18181b]" weight="fill" />
                      </div>
                      <h4 className="text-base font-bold text-[#18181b]">Ouvre dans Safari</h4>
                      <p className="text-sm text-[#52525b] leading-relaxed">
                        Rends-toi sur <strong className="text-[#18181b]">campussphere.app</strong> dans
                        Safari (l&apos;ajout écran d&apos;accueil avec Push passe par Safari sur iOS).
                      </p>
                    </div>

                    <div className="rounded-2xl bg-white border border-black/[0.07] p-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold tracking-[0.1em] text-[#ff9800]">02</span>
                        <Export size={18} className="text-[#ff9800]" weight="bold" />
                      </div>
                      <h4 className="text-base font-bold text-[#18181b]">Appuie sur Partager</h4>
                      <p className="text-sm text-[#52525b] leading-relaxed">
                        Touche le bouton <strong className="text-[#18181b]">Partager</strong> (carré
                        avec flèche vers le haut) dans la barre inférieure de Safari.
                      </p>
                    </div>

                    <div className="rounded-2xl bg-white border border-black/[0.07] p-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold tracking-[0.1em] text-[#ff9800]">03</span>
                        <PlusSquare size={18} className="text-[#ff9800]" weight="bold" />
                      </div>
                      <h4 className="text-base font-bold text-[#18181b]">
                        Sur l&apos;écran d&apos;accueil + Push
                      </h4>
                      <p className="text-sm text-[#52525b] leading-relaxed">
                        Choisis <strong className="text-[#18181b]">« Sur l&apos;écran d&apos;accueil »</strong>,
                        ouvre l&apos;icône CampusSphere puis active les alertes push dans{" "}
                        <strong className="text-[#18181b]">Paramètres → Notifications</strong>.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "web" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <div className="lg:col-span-8 space-y-4">
                    <span className="inline-block text-xs font-bold uppercase tracking-[0.12em] text-[#f57c00]">
                      Chrome · Edge · Safari Mac · Firefox
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-bold text-[#18181b]">
                      Version Web &amp; Notifications Desktop
                    </h3>
                    <p className="text-sm sm:text-base text-[#52525b] leading-relaxed">
                      Pas besoin d&apos;installer quoi que ce soit pour recevoir tes alertes sur
                      ordinateur : connecte-toi sur CampusSphere et active les alertes push en 1
                      clic depuis la bannière ou dans <strong className="text-[#18181b]">Paramètres → Notifications</strong>.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <Link to="/login" className="pub-btn pub-btn-orange">
                        <span>Ouvrir la version Web</span>
                        <ArrowUpRight size={16} />
                      </Link>
                      {deferredPrompt && !pwaInstalled && (
                        <button
                          type="button"
                          onClick={() => void handleInstallPwa()}
                          className="pub-btn pub-btn-dark"
                        >
                          <DownloadSimple size={17} className="pub-icon-static" />
                          <span>Installer l&apos;app sur cet ordinateur</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="lg:col-span-4 rounded-2xl bg-white border border-black/[0.08] p-5 space-y-2.5">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#18181b]">
                      <BellRinging size={18} className="text-[#ff9800]" weight="duotone" />
                      <span>Alertes configurables</span>
                    </div>
                    <p className="text-xs text-[#52525b] leading-relaxed">
                      Choisis exactement ce que tu veux recevoir : messages privés, réponses aux
                      posts, likes, invitations Sphères et tâches d&apos;équipe.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ── 03. Fonctionnalités & Compatibilité (Surface Papier #f6f4ee) ── */}
        <section className="pub-section pub-paper" aria-labelledby="features-heading">
          <div className="pub-container">
            <Reveal className="max-w-2xl mb-12">
              <h2 className="pub-h2" id="features-heading">
                Pensé pour la vraie<br />
                <em>vie de campus.</em>
              </h2>
              <p className="pub-lede">
                Même avec une connexion instable ou entre deux amphis, tu gardes le fil de ta promo
                et de tes révisions.
              </p>
            </Reveal>

            <StaggerGrid
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-14"
              stagger={0.07}
            >
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <StaggerItem
                    key={cap.num}
                    as="article"
                    className="rounded-[22px] bg-white border border-black/[0.07] p-6 flex flex-col gap-3 shadow-[0_8px_24px_-16px_rgba(0,0,0,0.08)]"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-11 h-11 rounded-2xl bg-[#fff7ed] text-[#ff9800] flex items-center justify-center">
                        <Icon size={22} weight="duotone" aria-hidden="true" />
                      </div>
                      <span className="text-xs font-bold tracking-[0.1em] text-[#a1a1aa]">
                        {cap.num}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-[#18181b] mt-1">{cap.title}</h3>
                    <p className="text-sm text-[#52525b] leading-relaxed">{cap.desc}</p>
                  </StaggerItem>
                );
              })}
            </StaggerGrid>

            {/* Tableau de compatibilité transparent Android / iPhone Safari / Web */}
            <Reveal>
              <div className="rounded-[24px] bg-white border border-black/[0.08] overflow-hidden shadow-sm">
                <div className="px-6 py-5 border-b border-black/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-[#18181b]">
                      Compatibilité par appareil
                    </h3>
                    <p className="text-xs sm:text-sm text-[#52525b]">
                      Transparence complète sur les fonctionnalités disponibles sur Android, iPhone Safari et Web.
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[560px]">
                    <thead>
                      <tr className="border-b border-black/[0.07] bg-[#faf8f5] text-xs font-bold uppercase tracking-[0.08em] text-[#52525b]">
                        <th className="py-3.5 px-6">Fonctionnalité</th>
                        <th className="py-3.5 px-4 text-center">Android APK</th>
                        <th className="py-3.5 px-4 text-center">iPhone Safari (PWA)</th>
                        <th className="py-3.5 px-4 text-center">Web Desktop</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] text-sm">
                      {COMPATIBILITY_ROWS.map((row) => (
                        <tr key={row.label} className="hover:bg-[#faf8f5]/60 transition-colors">
                          <td className="py-3.5 px-6 font-medium text-[#18181b]">{row.label}</td>
                          {(["android", "ios", "web"] as const).map((col) => (
                            <td key={col} className="py-3.5 px-4 text-center">
                              {row[col] ? (
                                <CheckCircle
                                  size={20}
                                  weight="fill"
                                  className="inline-block text-[#ff9800]"
                                  aria-label="Disponible"
                                />
                              ) : (
                                <Minus
                                  size={18}
                                  weight="bold"
                                  className="inline-block text-zinc-300"
                                  aria-label="Non supporté par l'OS"
                                />
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ── 04. Bandeau Écosystème Sphera Mobile (Surface sombre #09090b) ── */}
        <section className="pub-section pub-dark" aria-labelledby="ecosystem-heading">
          <div className="pub-container">
            <Reveal className="rounded-[28px] border border-white/10 bg-[#111114] p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="flex items-start sm:items-center gap-5 max-w-2xl">
                <div className="w-14 h-14 rounded-2xl bg-[#101913] border border-emerald-500/40 flex items-center justify-center shrink-0 shadow-[0_12px_30px_-10px_rgba(34,197,94,0.45)]">
                  <img src="/sphera_logo.svg" alt="Sphera" className="w-8 h-8 object-contain" />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-emerald-400 mb-1.5">
                    <ShieldCheck size={15} weight="fill" />
                    <span>Écosystème CampusSphere × Sphera</span>
                  </div>
                  <h2 id="ecosystem-heading" className="text-2xl sm:text-3xl font-bold text-white leading-tight">
                    Installe aussi Sphera Mobile pour réviser tes cours
                  </h2>
                  <p className="mt-2 text-sm sm:text-base text-zinc-400 leading-relaxed">
                    Fiches structurées, quiz, flashcards et podcasts audio sur écran verrouillé —
                    synchronisés en 1 clic avec ton compte CampusSphere.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <a
                  href="https://sphera.campussphere.app/download"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pub-btn pub-btn-orange"
                >
                  <span>Télécharger Sphera</span>
                  <ArrowUpRight size={16} weight="bold" />
                </a>
                <Link to="/register" className="pub-btn pub-btn-ghost-light">
                  <span>Créer un compte</span>
                </Link>
              </div>
            </Reveal>

            <Reveal delay={0.08} className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-4">
              <div className="flex items-center gap-3 text-center sm:text-left">
                <WhatsappLogo size={22} weight="duotone" className="text-[#25D366] shrink-0" aria-hidden="true" />
                <p className="text-sm text-zinc-300">
                  Suis les nouvelles versions APK, défis en direct et annonces campus sur notre{" "}
                  <strong className="text-white">Chaîne WhatsApp officielle</strong>.
                </p>
              </div>
              <a
                href="https://whatsapp.com/channel/0029Vb9I6hzDp2QIHVJYpM44"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#25D366]/40 bg-[#25D366]/10 hover:bg-[#25D366]/20 px-4 py-2 text-xs font-bold text-[#25D366] transition-colors shrink-0"
              >
                <span>Rejoindre la chaîne</span>
                <ArrowUpRight size={14} weight="bold" />
              </a>
            </Reveal>
          </div>
        </section>
      </main>

      <Footer />
    </PublicMotionProvider>
  );
}
