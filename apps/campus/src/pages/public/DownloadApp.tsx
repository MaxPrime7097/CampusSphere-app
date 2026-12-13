import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import QRCode from "qrcode";
import {
  AndroidLogo,
  AppleLogo,
  ArrowsLeftRight,
  ArrowUpRight,
  BellRinging,
  CheckCircle,
  DeviceMobile,
  DownloadSimple,
  Export,
  FilePdf,
  PlusSquare,
  ShareNetwork,
  ShieldCheck,
} from "@phosphor-icons/react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { PublicMotionProvider, Reveal } from "@/components/public/PublicMotion";
import { APP_VERSION } from "@/lib/appVersion";

interface AndroidReleaseManifest {
  version: string;
  apkUrl: string;
  releaseNotes?: string;
  releasedAt?: string;
}

type PlatformTab = "android" | "ios";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const FALLBACK_APK_URL =
  (import.meta.env.VITE_CAMPUS_ANDROID_APK_URL as string | undefined)?.trim() || "";

export function DownloadApp() {
  const [activeTab, setActiveTab] = useState<PlatformTab>(() => {
    if (typeof navigator === "undefined") return "android";
    return /iPhone|iPad|iPod/i.test(navigator.userAgent) ? "ios" : "android";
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
      width: 200,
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
          content="Installe CampusSphere sur Android (APK officiel) ou iPhone (Safari) : notifications push temps réel, partage WhatsApp vers Ressources et connexion 1-clic avec Sphera."
        />
        <link rel="canonical" href="https://campussphere.app/download" />
        <meta property="og:title" content="Télécharger CampusSphere Mobile (Android & iPhone)" />
        <meta
          property="og:description"
          content="Notifications push temps réel pour tes DM, sphères et annales + SSO natif avec Sphera."
        />
        <meta property="og:url" content="https://campussphere.app/download" />
        <meta property="og:image" content="https://campussphere.app/landing/hero-campus.webp" />
      </Helmet>

      <div className="cs-pub-font min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
        <Header />

        <main className="flex-1">
          {/* Hero */}
          <section className="relative overflow-hidden border-b border-white/10 pt-16 pb-20 sm:pt-24 sm:pb-24">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[760px] h-[360px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,152,0,0.22)_0%,transparent_70%)] blur-3xl"
            />

            <div className="relative z-10 w-full max-w-[1120px] mx-auto px-4 sm:px-6">
              <Reveal>
                <div className="flex flex-col items-center text-center max-w-2xl mx-auto">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#ff9800]/30 bg-[#ff9800]/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#ff9800] mb-6">
                    <DeviceMobile size={15} weight="duotone" />
                    <span>CampusSphere Mobile · v{displayVersion}</span>
                  </div>

                  <h1 className="font-manrope text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-white leading-[1.06]">
                    Tout ton campus, dans ta poche.
                  </h1>

                  <p className="mt-5 text-base sm:text-lg text-zinc-400 leading-relaxed max-w-xl">
                    Reçois instantanément tes messages privés, les nouvelles annales de ta promo et
                    les invitations de tes sphères — sur Android et iPhone.
                  </p>

                  {/* Platform Switcher */}
                  <div className="mt-8 inline-flex rounded-full border border-white/10 bg-white/[0.04] p-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab("android")}
                      className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                        activeTab === "android"
                          ? "bg-[#ff9800] text-white shadow-[0_6px_20px_rgba(255,152,0,0.35)]"
                          : "text-zinc-300 hover:text-white"
                      }`}
                    >
                      <AndroidLogo size={18} weight="fill" />
                      <span>Android (APK)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("ios")}
                      className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                        activeTab === "ios"
                          ? "bg-white text-[#09090b] shadow-lg"
                          : "text-zinc-300 hover:text-white"
                      }`}
                    >
                      <AppleLogo size={18} weight="fill" />
                      <span>iPhone / iPad</span>
                    </button>
                  </div>
                </div>
              </Reveal>

              {/* Active Download / Install Card */}
              <Reveal delay={0.1}>
                <div className="mt-10 max-w-4xl mx-auto rounded-3xl border border-white/10 bg-[#111114] p-6 sm:p-10 shadow-2xl">
                  {activeTab === "android" ? (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
                      <div className="md:col-span-8 space-y-5">
                        <div className="flex items-center gap-3">
                          <img
                            src="/cs-app-icon.png"
                            alt="Icône CampusSphere"
                            className="w-14 h-14 rounded-2xl shadow-lg bg-[#ff9800]"
                          />
                          <div>
                            <h2 className="text-xl sm:text-2xl font-bold text-white">
                              Application Android officielle
                            </h2>
                            <p className="text-xs sm:text-sm text-zinc-400">
                              Version {displayVersion} · Signée officiellement · Android 8.0+
                            </p>
                          </div>
                        </div>

                        {release?.releaseNotes && (
                          <p className="text-sm text-zinc-300 leading-relaxed">
                            {release.releaseNotes}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          {apkUrl ? (
                            <a
                              href={apkUrl}
                              download
                              className="inline-flex items-center gap-2 rounded-xl bg-[#ff9800] hover:bg-[#f57c00] text-white font-bold text-sm px-6 py-3.5 shadow-[0_12px_30px_-8px_rgba(255,152,0,0.45)] transition-all"
                            >
                              <DownloadSimple size={18} weight="bold" />
                              <span>Télécharger l&apos;APK Android (v{displayVersion})</span>
                            </a>
                          ) : (
                            <div className="inline-flex items-center gap-2 rounded-xl border border-[#ff9800]/35 bg-[#ff9800]/10 text-[#ff9800] font-semibold text-sm px-5 py-3">
                              <DownloadSimple size={18} weight="bold" />
                              <span>Build APK v{displayVersion} en cours de publication</span>
                            </div>
                          )}

                          {deferredPrompt && !pwaInstalled && (
                            <button
                              type="button"
                              onClick={() => void handleInstallPwa()}
                              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white font-semibold text-sm px-5 py-3.5 transition-colors cursor-pointer"
                            >
                              <DeviceMobile size={17} />
                              <span>Installer via Chrome</span>
                            </button>
                          )}
                        </div>

                        <ol className="pt-2 space-y-2 text-xs sm:text-sm text-zinc-400">
                          <li className="flex items-start gap-2">
                            <CheckCircle size={16} weight="fill" className="text-[#ff9800] shrink-0 mt-0.5" />
                            <span>Télécharge le fichier <strong className="text-zinc-200">campussphere-release.apk</strong>.</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <CheckCircle size={16} weight="fill" className="text-[#ff9800] shrink-0 mt-0.5" />
                            <span>Si Android demande l&apos;autorisation, active <strong className="text-zinc-200">« Autoriser depuis cette source »</strong> une seule fois.</span>
                          </li>
                          <li className="flex items-start gap-2">
                            <CheckCircle size={16} weight="fill" className="text-[#ff9800] shrink-0 mt-0.5" />
                            <span>Connecte-toi et accepte les notifications pour ne rater aucun DM ni annale.</span>
                          </li>
                        </ol>
                      </div>

                      <div className="md:col-span-4 flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-center">
                        {qrDataUrl ? (
                          <img
                            src={qrDataUrl}
                            alt="QR code télécharger CampusSphere"
                            className="w-36 h-36 rounded-xl bg-white p-2 shadow-md"
                          />
                        ) : (
                          <div className="w-36 h-36 rounded-xl bg-white/10 animate-pulse" />
                        )}
                        <p className="mt-3 text-xs font-semibold text-zinc-200">
                          Scanne sur ton téléphone
                        </p>
                        <p className="mt-1 text-[11px] text-zinc-400">
                          Ouvre directement cette page sur Android ou iPhone.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      <div className="flex items-center gap-3">
                        <img
                          src="/cs-app-icon.png"
                          alt="Icône CampusSphere"
                          className="w-14 h-14 rounded-2xl shadow-lg bg-[#ff9800]"
                        />
                        <div>
                          <h2 className="text-xl sm:text-2xl font-bold text-white">
                            Installer CampusSphere sur iPhone / iPad
                          </h2>
                          <p className="text-xs sm:text-sm text-zinc-400">
                            Mode plein écran + Notifications Push natives (iOS 16.4+) sans App Store
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-2">
                          <div className="w-9 h-9 rounded-xl bg-[#ff9800]/15 text-[#ff9800] flex items-center justify-center font-bold text-sm">
                            1
                          </div>
                          <p className="font-semibold text-sm text-white">Ouvre dans Safari</p>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            Va sur <strong className="text-zinc-200">campussphere.app</strong> dans Safari sur ton iPhone.
                          </p>
                        </div>

                        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-2">
                          <div className="w-9 h-9 rounded-xl bg-[#ff9800]/15 text-[#ff9800] flex items-center justify-center">
                            <Export size={18} weight="bold" />
                          </div>
                          <p className="font-semibold text-sm text-white">Appuie sur Partager</p>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            Clique sur le bouton <strong className="text-zinc-200">Partager</strong> en bas au centre de Safari.
                          </p>
                        </div>

                        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-2">
                          <div className="w-9 h-9 rounded-xl bg-[#ff9800]/15 text-[#ff9800] flex items-center justify-center">
                            <PlusSquare size={18} weight="bold" />
                          </div>
                          <p className="font-semibold text-sm text-white">Sur l&apos;écran d&apos;accueil</p>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            Choisis <strong className="text-zinc-200">« Sur l&apos;écran d&apos;accueil »</strong> puis active les alertes push dans l&apos;app.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </Reveal>
            </div>
          </section>

          {/* 4 Native Superpowers */}
          <section className="py-16 sm:py-20 border-b border-white/10">
            <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {[
                  {
                    icon: BellRinging,
                    title: "Alertes Push temps réel",
                    desc: "Un DM, un commentaire, une nouvelle annale ou une invitation Sphère : tu es prévenu instantanément.",
                  },
                  {
                    icon: ShareNetwork,
                    title: "WhatsApp → Ressources",
                    desc: "Sur Android, fais Partager → CampusSphere sur un PDF reçu dans un groupe pour le publier en 1 geste.",
                  },
                  {
                    icon: ArrowsLeftRight,
                    title: "SSO natif avec Sphera",
                    desc: "Passe de CampusSphere à l'app Sphera en un tap sans jamais ressaisir tes identifiants.",
                  },
                  {
                    icon: FilePdf,
                    title: "Téléchargements natifs",
                    desc: "Enregistre ou transfère les fiches, annales et dossiers ZIP directement depuis ton téléphone.",
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-white/10 bg-[#111114] p-6 space-y-3"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#ff9800]/15 text-[#ff9800] flex items-center justify-center">
                      <item.icon size={20} weight="duotone" />
                    </div>
                    <h3 className="text-base font-bold text-white">{item.title}</h3>
                    <p className="text-sm text-zinc-400 leading-relaxed">{item.desc}</p>
                  </div>
                ))}
              </div>

              {/* Ecosystem cross-link to Sphera Mobile */}
              <div className="mt-10 rounded-3xl border border-emerald-500/25 bg-gradient-to-r from-emerald-950/40 via-[#111114] to-[#111114] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#101913] border border-emerald-500/40 flex items-center justify-center shrink-0">
                    <img src="/sphera_logo.svg" alt="Sphera" className="w-7 h-7 object-contain" />
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 mb-1">
                      <ShieldCheck size={14} weight="fill" />
                      <span>Écosystème connecté</span>
                    </div>
                    <h3 className="text-lg font-bold text-white">
                      Installe aussi Sphera Mobile pour réviser tes cours
                    </h3>
                    <p className="text-sm text-zinc-400">
                      Fiches, quiz, flashcards et podcasts audio sur écran verrouillé, synchronisés avec ton compte CampusSphere.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <a
                    href="https://sphera.campussphere.app/download"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#09090b] font-bold text-sm px-5 py-3 transition-colors"
                  >
                    <span>App Sphera</span>
                    <ArrowUpRight size={16} weight="bold" />
                  </a>
                  <Link
                    to="/register"
                    className="inline-flex items-center rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-zinc-200 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    Créer un compte
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </main>

        <Footer />
      </div>
    </PublicMotionProvider>
  );
}
