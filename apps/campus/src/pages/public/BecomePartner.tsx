import { Helmet } from "react-helmet-async";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  Buildings,
  CalendarCheck,
  CheckCircle,
  Compass,
  Envelope,
  ShieldCheck,
  SignIn,
  UsersThree,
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
import "@/styles/public-pages.css";

const PARTNER_BENEFIT_SPECS = [
  { key: "b1", icon: UsersThree },
  { key: "b2", icon: CalendarCheck },
  { key: "b3", icon: ShieldCheck },
] as const;

export function BecomePartner(): JSX.Element {
  const navigate = useNavigate();
  const { t } = useTranslation("public");

  return (
    <PublicMotionProvider>
      <Helmet>
        <title>{t("becomePartner.meta.title")}</title>
        <meta name="description" content={t("becomePartner.meta.description")} />
        <link rel="canonical" href="https://campussphere.app/cs/become-partner" />
        <meta property="og:type" content="website" />
        <meta property="og:title" content={t("becomePartner.meta.ogTitle")} />
        <meta property="og:description" content={t("becomePartner.meta.ogDescription")} />
        <meta property="og:image" content="https://campussphere.app/landing/hero-campus.webp" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={t("becomePartner.meta.ogTitle")} />
        <meta name="twitter:description" content={t("becomePartner.meta.ogDescription")} />
        <meta name="twitter:image" content="https://campussphere.app/landing/hero-campus.webp" />
        <meta property="og:site_name" content="CampusSphere" />
      </Helmet>

      <Header />

      <main className="cs-public">
        {/* ── 01. Hero éditorial centré ─────────────────────────────── */}
        <section className="pub-hero" aria-labelledby="partner-title">
          <div className="pub-hero-grid-bg" aria-hidden="true" />
          <div className="pub-hero-glow" aria-hidden="true" />
          <div className="pub-container">
            <div className="pub-hero-center">
              <motion.h1
                id="partner-title"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.54, ease: PUBLIC_EASE }}
              >
                {t("becomePartner.hero.titleLine1")}
                <br />
                <em>{t("becomePartner.hero.titleLine2")}</em>
              </motion.h1>
              <motion.p
                className="pub-hero-lede"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.08, ease: PUBLIC_EASE }}
              >
                {t("becomePartner.hero.lede")}
              </motion.p>
              <motion.div
                className="pub-hero-actions"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.48, delay: 0.16, ease: PUBLIC_EASE }}
              >
                <button
                  type="button"
                  className="pub-btn pub-btn-orange"
                  onClick={() => navigate("/partners/register")}
                >
                  {t("becomePartner.hero.ctaPrimary")}{" "}
                  <ArrowRight size={16} weight="duotone" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="pub-btn pub-btn-ghost-light"
                  onClick={() => navigate("/partners")}
                >
                  {t("becomePartner.hero.ctaSecondary")}{" "}
                  <ArrowUpRight size={16} weight="duotone" aria-hidden="true" />
                </button>
              </motion.div>
            </div>

            <StaggerGrid className="pub-hero-pillars" mount delayChildren={0.2} stagger={0.07}>
              {(["p1", "p2", "p3"] as const).map((key) => (
                <StaggerItem key={key} className="pub-hero-pillar" y={14}>
                  <span className="pub-hero-pillar-num">
                    {t(`becomePartner.hero.pillars.${key}.num`)}
                  </span>
                  <b>{t(`becomePartner.hero.pillars.${key}.title`)}</b>
                  <p>{t(`becomePartner.hero.pillars.${key}.desc`)}</p>
                </StaggerItem>
              ))}
            </StaggerGrid>
          </div>
        </section>

        {/* ── 02. Avantages & Lancement de page partenaire ──────────── */}
        <section
          className="pub-section pub-light"
          id="launch"
          aria-label={t("becomePartner.launch.sectionAria")}
        >
          <div className="pub-container">
            <div className="pub-contact-grid">
              {/* Colonne gauche : avantages détaillés */}
              <StaggerGrid className="pub-contact-aside" stagger={0.08}>
                {PARTNER_BENEFIT_SPECS.map(({ key, icon: Icon }) => (
                  <StaggerItem key={key} className="pub-contact-card">
                    <div className="pub-contact-card-head">
                      <div className="pub-contact-card-icon" aria-hidden="true">
                        <Icon size={20} weight="duotone" />
                      </div>
                      <h3>{t(`becomePartner.benefits.${key}.title`)}</h3>
                    </div>
                    <p>{t(`becomePartner.benefits.${key}.desc`)}</p>
                  </StaggerItem>
                ))}
              </StaggerGrid>

              {/* Colonne droite : carte de lancement immédiat */}
              <Reveal delay={0.08} className="pub-contact-form-card flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="pub-contact-card-icon" aria-hidden="true">
                      <Buildings size={20} weight="duotone" />
                    </div>
                    <h2 style={{ margin: 0 }}>
                      {t("becomePartner.launch.titleStart")}{" "}
                      <em>{t("becomePartner.launch.titleHighlight")}</em>
                    </h2>
                  </div>
                  <p className="pub-contact-form-sub">{t("becomePartner.launch.subtitle")}</p>

                  <ul className="space-y-3 my-6 text-sm text-[#3f3f46]">
                    {(["f1", "f2", "f3", "f4"] as const).map((fkey) => (
                      <li key={fkey} className="flex items-start gap-2.5">
                        <CheckCircle
                          size={18}
                          weight="duotone"
                          className="text-[#ff9800] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{t(`becomePartner.launch.features.${fkey}`)}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-3 pt-4 border-t border-black/10">
                  <button
                    type="button"
                    onClick={() => navigate("/partners/register")}
                    className="pub-btn pub-btn-orange w-full justify-center"
                  >
                    <Buildings size={18} weight="duotone" aria-hidden="true" />
                    {t("becomePartner.launch.createBtn")}
                    <ArrowRight size={16} weight="duotone" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate("/partners/login")}
                    className="pub-btn pub-btn-dark w-full justify-center"
                  >
                    <SignIn size={18} weight="duotone" aria-hidden="true" />
                    {t("becomePartner.launch.loginBtn")}
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate("/partners")}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-medium text-[#52525b] hover:text-[#18181b] hover:bg-black/5 transition-colors"
                  >
                    <Compass size={17} weight="duotone" aria-hidden="true" />
                    {t("becomePartner.launch.directoryBtn")}
                    <ArrowUpRight size={15} weight="duotone" aria-hidden="true" />
                  </button>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ── 03. Bandeau final Orange ──────────────────────────────── */}
        <section className="pub-section pub-orange" aria-label={t("becomePartner.cta.ariaLabel")}>
          <div className="pub-container">
            <Reveal className="pub-cta-inner">
              <div className="pub-cta-copy">
                <h2>
                  {t("becomePartner.cta.titleLine1")}
                  <br />
                  <em>{t("becomePartner.cta.titleLine2")}</em>
                </h2>
                <p>{t("becomePartner.cta.body")}</p>
              </div>
              <div className="pub-cta-actions">
                <button
                  type="button"
                  className="pub-btn pub-btn-dark"
                  onClick={() => navigate("/cs/contact")}
                >
                  {t("becomePartner.cta.ctaPrimary")}{" "}
                  <ArrowUpRight size={16} weight="duotone" aria-hidden="true" />
                </button>
                <a href="mailto:contact@campussphere.app" className="pub-btn pub-btn-ghost-light">
                  <Envelope size={16} weight="duotone" className="pub-icon-static" aria-hidden="true" />
                  contact@campussphere.app
                </a>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <Footer />
    </PublicMotionProvider>
  );
}

export default BecomePartner;
