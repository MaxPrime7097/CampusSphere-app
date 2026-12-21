import type { Plugin } from 'vite';
import path from 'path';
import fs from 'fs';

const DEFAULT_OG_IMAGE = 'https://campussphere.app/landing/hero-campus.webp';

function escapeAttr(str: string): string {
  return str.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

interface PageMetaOptions {
  metaTitle: string;
  metaDesc: string;
  canonicalUrl: string;
  ogTitle?: string;
  ogDesc?: string;
  ogImage?: string;
  noscriptContent?: string;
  schemaObj?: object;
}

function applyPageMeta(template: string, opts: PageMetaOptions): string {
  const ogTitle = opts.ogTitle || opts.metaTitle;
  const ogDesc = opts.ogDesc || opts.metaDesc;
  const ogImage = opts.ogImage || DEFAULT_OG_IMAGE;

  let html = template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${opts.metaTitle}</title>`)
    .replace(
      /<meta name="description" content=".*?" \/>/,
      `<meta name="description" content="${escapeAttr(opts.metaDesc)}" />`
    )
    .replace(
      /<link rel="canonical" href=".*?" \/>/,
      `<link rel="canonical" href="${opts.canonicalUrl}" />`
    )
    .replace(
      /<meta property="og:url" content=".*?" \/>/,
      `<meta property="og:url" content="${opts.canonicalUrl}" />`
    )
    .replace(
      /<meta property="og:title" content=".*?" \/>/,
      `<meta property="og:title" content="${escapeAttr(ogTitle)}" />`
    )
    .replace(
      /<meta property="og:description" content=".*?" \/>/,
      `<meta property="og:description" content="${escapeAttr(ogDesc)}" />`
    )
    .replace(
      /<meta property="og:image" content=".*?" \/>/,
      `<meta property="og:image" content="${ogImage}" />`
    )
    .replace(
      /<meta name="twitter:url" content=".*?" \/>/,
      `<meta name="twitter:url" content="${opts.canonicalUrl}" />`
    )
    .replace(
      /<meta name="twitter:title" content=".*?" \/>/,
      `<meta name="twitter:title" content="${escapeAttr(ogTitle)}" />`
    )
    .replace(
      /<meta name="twitter:description" content=".*?" \/>/,
      `<meta name="twitter:description" content="${escapeAttr(ogDesc)}" />`
    )
    .replace(
      /<meta name="twitter:image" content=".*?" \/>/,
      `<meta name="twitter:image" content="${ogImage}" />`
    );

  if (opts.schemaObj) {
    const schemaScript = `<script type="application/ld+json">\n${JSON.stringify(opts.schemaObj, null, 2)}\n    </script>`;
    if (/<script type="application\/ld\+json">[\s\S]*?<\/script>/.test(html)) {
      html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, schemaScript);
    } else {
      html = html.replace('</head>', `    ${schemaScript}\n  </head>`);
    }
  }

  // IMPORTANT: <div id="root"></div> remains UNTOUCHED so real users NEVER see a flash on refresh!
  // Crawlers and non-JS clients read noscript and head metadata.
  if (opts.noscriptContent) {
    html = html.replace(
      /<noscript>[\s\S]*?<\/noscript>/,
      `<noscript>\n${opts.noscriptContent}\n    </noscript>`
    );
  }

  return html;
}

export function prerenderPublicPagesPlugin(): Plugin {
  return {
    name: 'prerender-campus-public-pages',
    closeBundle() {
      const distDir = path.resolve(__dirname, '../../dist');
      const templatePath = path.join(distDir, 'index.html');

      if (!fs.existsSync(templatePath)) {
        console.warn('[prerender-campus-public-pages] dist/index.html not found, skipping.');
        return;
      }

      const template = fs.readFileSync(templatePath, 'utf-8');

      const ensureDir = (dir: string) => {
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
      };

      const writeRoute = (targetRelativeDir: string, opts: PageMetaOptions) => {
        const targetDir = path.join(distDir, targetRelativeDir);
        ensureDir(targetDir);
        const html = applyPageMeta(template, opts);
        fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf-8');
        console.log(`✓ [prerender-campus] Generated /dist/${targetRelativeDir}/index.html`);
      };

      // ─────────────────────────────────────────────────────────────
      // 1. Landing Page Metadata & Semantic Noscript (/ and /cs)
      // ─────────────────────────────────────────────────────────────
      const landingTitle = "CampusSphere — L'espace étudiant pensé pour ton campus";
      const landingDesc =
        "Retrouve ton campus au même endroit : groupes de travail et projets en équipe, cours et anciennes épreuves, événements, Impact Score et révisions IA avec Sphera.";
      const landingOgDesc =
        "Groupes de travail et projets, bibliothèque de cours et anciennes épreuves, événements campus, Impact Score et révisions IA avec Sphera.";

      const landingJsonLd = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebSite',
            '@id': 'https://campussphere.app/#website',
            name: 'CampusSphere',
            url: 'https://campussphere.app',
            description: landingDesc,
            potentialAction: {
              '@type': 'SearchAction',
              target: 'https://campussphere.app/search?q={search_term_string}',
              'query-input': 'required name=search_term_string',
            },
          },
          {
            '@type': 'EducationalOrganization',
            '@id': 'https://campussphere.app/#organization',
            name: 'CampusSphere',
            url: 'https://campussphere.app',
            logo: 'https://campussphere.app/CS.svg',
            description:
              "L'espace étudiant collaboratif dédié à la vie universitaire, au partage de cours, aux projets d'équipe et aux révisions IA avec Sphera.",
            sameAs: [
              'https://web.facebook.com/campussphereofficial',
              'https://www.linkedin.com/company/campussphere',
              'https://www.instagram.com/campussphere',
            ],
          },
        ],
      };

      const landingNoscriptHtml = `
      <header>
        <h1>CampusSphere — L'espace étudiant pensé pour ton campus</h1>
        <p>Retrouve ton campus au même endroit : Sphères collaboratives et projets en équipe, bibliothèque de cours et anciennes épreuves, événements, Impact Score et révisions IA avec Sphera.</p>
      </header>
      <main>
        <section>
          <h2>Tout ce qui fait vivre ton campus</h2>
          <article>
            <h3>Sphères &amp; Espaces Projet</h3>
            <p>Rejoins les groupes de ta promotion, ta filière ou ton club. Pilote tes projets étudiants avec un tableau Kanban, un espace de livrables et un chat en temps réel.</p>
          </article>
          <article>
            <h3>Bibliothèque de cours &amp; anciennes épreuves</h3>
            <p>Partage et télécharge des cours, TD et anciennes épreuves d'examens organisés par filière et niveau, ouvrables directement dans Sphera IA.</p>
          </article>
          <article>
            <h3>Impact Score &amp; Paliers</h3>
            <p>Chaque cours partagé, coup de main utile et projet livré fait évoluer ton Impact Score de palier en palier.</p>
          </article>
          <article>
            <h3>Vie de campus &amp; Impact Partners</h3>
            <p>Suis les conférences, hackathons, ateliers de clubs et découvre les opportunités des entreprises et organisations partenaires.</p>
          </article>
          <article>
            <h3>Sphera IA : Ton compagnon de révision</h3>
            <p>Transforme tes cours en fiches par chapitres, corrigés d'examens, quiz d'entraînement, cartes mémoire, cours en audio et schémas visuels.</p>
          </article>
        </section>
      </main>
      <nav>
        <a href="/cs">Accueil</a> |
        <a href="/cs/impact-score">Impact Score</a> |
        <a href="/cs/become-partner">Impact Partners</a> |
        <a href="/cs/about">À propos</a> |
        <a href="/cs/faq">FAQ</a> |
        <a href="/cs/contact">Contact</a> |
        <a href="/login">Connexion</a> |
        <a href="/register">Inscription</a> |
        <a href="https://sphera.campussphere.app">Sphera IA</a>
      </nav>
      `.trim();

      // Root (/)
      const rootHtml = applyPageMeta(template, {
        metaTitle: landingTitle,
        metaDesc: landingDesc,
        ogDesc: landingOgDesc,
        canonicalUrl: 'https://campussphere.app/',
        noscriptContent: landingNoscriptHtml,
        schemaObj: landingJsonLd,
      });
      fs.writeFileSync(templatePath, rootHtml, 'utf-8');
      console.log('✓ [prerender-campus] Prerendered dist/index.html (root)');

      // /cs
      writeRoute('cs', {
        metaTitle: landingTitle,
        metaDesc: landingDesc,
        ogDesc: landingOgDesc,
        canonicalUrl: 'https://campussphere.app/cs',
        noscriptContent: landingNoscriptHtml,
        schemaObj: landingJsonLd,
      });

      // ─────────────────────────────────────────────────────────────
      // 2. /cs/about
      // ─────────────────────────────────────────────────────────────
      const aboutTitle = "À propos — Notre histoire & l'équipe | CampusSphere";
      const aboutDesc =
        "Découvre l'histoire de CampusSphere, l'équipe étudiante derrière la plateforme et notre mission : rassembler entraide académique, vie de campus et révisions IA.";
      const aboutJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: aboutTitle,
        url: 'https://campussphere.app/cs/about',
        description: aboutDesc,
        mainEntity: {
          '@type': 'EducationalOrganization',
          name: 'CampusSphere',
          url: 'https://campussphere.app',
          logo: 'https://campussphere.app/CS.svg',
          description: "L'espace étudiant collaboratif dédié aux campus universitaires.",
        },
      };
      const aboutNoscriptHtml = `
      <header>
        <h1>À propos de CampusSphere — Notre histoire &amp; notre équipe</h1>
        <p>Conçue par des étudiants, CampusSphere réunit la vie de campus, les projets d'équipe, le partage de cours et les révisions IA avec Sphera dans un seul espace.</p>
      </header>
      <main>
        <section>
          <h2>Pourquoi CampusSphere existe</h2>
          <p>Entre les groupes dispersés, les fichiers introuvables avant les examens et le manque d'outils adaptés aux projets étudiants, la vie universitaire méritait son propre espace.</p>
        </section>
        <section>
          <h2>Notre mission</h2>
          <p>Donner à chaque étudiant un accès simple aux cours de sa filière, à ses groupes de travail, aux opportunités du campus et à un compagnon de révision IA efficace.</p>
        </section>
      </main>
      <nav>
        <a href="/cs">Accueil</a> |
        <a href="/cs/impact-score">Impact Score</a> |
        <a href="/cs/become-partner">Impact Partners</a> |
        <a href="/cs/faq">FAQ</a> |
        <a href="/cs/contact">Contact</a> |
        <a href="/register">Inscription</a>
      </nav>
      `.trim();
      writeRoute('cs/about', {
        metaTitle: aboutTitle,
        metaDesc: aboutDesc,
        ogTitle: 'À propos de CampusSphere — Notre équipe & vision',
        canonicalUrl: 'https://campussphere.app/cs/about',
        noscriptContent: aboutNoscriptHtml,
        schemaObj: aboutJsonLd,
      });

      // ─────────────────────────────────────────────────────────────
      // 3. /cs/faq
      // ─────────────────────────────────────────────────────────────
      const faqTitle = 'Foire Aux Questions (FAQ) | CampusSphere';
      const faqDesc =
        'Toutes les réponses claires sur CampusSphere et Sphera : inscription, Sphères et projets, bibliothèque de cours, Impact Score, révisions IA et sécurité des données.';
      const faqItems = [
        {
          q: 'Comment créer un compte sur CampusSphere ?',
          a: "Clique sur « S'inscrire », renseigne ton campus, ta filière et ton niveau d'études, puis accède directement à ta communauté et à tes Sphères.",
        },
        {
          q: 'Comment fonctionnent les Sphères et les espaces Projet ?',
          a: "Une Sphère rassemble une promotion, un cours, un club ou une équipe projet. Elle inclut discussions, bibliothèque de documents, tableau Kanban, gestion des livrables et chat en temps réel.",
        },
        {
          q: 'Comment partager des cours et anciennes épreuves ?',
          a: "Importe tes PDF, TD, résumés ou anciennes épreuves directement dans une Sphère ou dans la bibliothèque du campus. Chaque partage utile fait progresser ton Impact Score.",
        },
        {
          q: "Qu'est-ce que l'Impact Score ?",
          a: "L'Impact Score mesure ton utilité réelle sur le campus : partage de cours, votes d'impact reçus par tes pairs et entraide dans les discussions. Tu progresses sur 5 paliers dédiés.",
        },
        {
          q: "Qu'est-ce que Sphera IA et comment m'aide-t-elle à réviser ?",
          a: "Sphera est ton compagnon de révision IA intégré à CampusSphere. À partir de tes cours ou anciennes épreuves, elle crée des fiches par chapitres, corrigés d'examens, quiz d'entraînement, cartes mémoire, cours en audio et schémas visuels.",
        },
        {
          q: 'CampusSphere est-il gratuit ?',
          a: "Oui, CampusSphere est gratuit pour toute ta vie étudiante : profil, Sphères, projets, messagerie, événements et bibliothèque de cours. Sphera offre en plus 10 générations IA par semaine pendant la bêta ouverte.",
        },
      ];

      const faqJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        name: faqTitle,
        url: 'https://campussphere.app/cs/faq',
        description: faqDesc,
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      };

      const faqNoscriptHtml = `
      <header>
        <h1>Foire Aux Questions (FAQ) — CampusSphere</h1>
        <p>Des réponses claires sur CampusSphere, les Sphères, l'Impact Score, les Impact Partners et Sphera IA.</p>
      </header>
      <main>
        <section>
          <h2>Questions fréquentes</h2>
          <ul>
            ${faqItems
              .map(
                (item) => `
              <li>
                <h3>${item.q}</h3>
                <p>${item.a}</p>
              </li>`
              )
              .join('')}
          </ul>
        </section>
      </main>
      <nav>
        <a href="/cs">Accueil</a> |
        <a href="/cs/about">À propos</a> |
        <a href="/cs/contact">Contact</a> |
        <a href="/register">Inscription</a>
      </nav>
      `.trim();
      writeRoute('cs/faq', {
        metaTitle: faqTitle,
        metaDesc: faqDesc,
        ogTitle: 'Foire Aux Questions (FAQ) — CampusSphere',
        canonicalUrl: 'https://campussphere.app/cs/faq',
        noscriptContent: faqNoscriptHtml,
        schemaObj: faqJsonLd,
      });

      // ─────────────────────────────────────────────────────────────
      // 4. /cs/contact
      // ─────────────────────────────────────────────────────────────
      const contactTitle = 'Contact — Support, Retours & Partenariats | CampusSphere';
      const contactDesc =
        "Une question, un souci technique, une idée produit ou un projet de partenariat campus ? Écris directement à l'équipe CampusSphere.";
      const contactJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'ContactPage',
        name: contactTitle,
        url: 'https://campussphere.app/cs/contact',
        description: contactDesc,
      };
      const contactNoscriptHtml = `
      <header>
        <h1>Contacte l'équipe CampusSphere</h1>
        <p>Une question sur ton compte, une suggestion ou un partenariat universitaire ? Notre équipe te répond directement.</p>
      </header>
      <main>
        <section>
          <h2>Canaux de contact</h2>
          <p><strong>Support &amp; Technique :</strong> support@campussphere.app</p>
          <p><strong>Partenariats &amp; Campus :</strong> contact@campussphere.app</p>
          <p><strong>Juridique &amp; Données :</strong> policies@campussphere.app</p>
        </section>
      </main>
      <nav>
        <a href="/cs">Accueil</a> |
        <a href="/cs/about">À propos</a> |
        <a href="/cs/faq">FAQ</a>
      </nav>
      `.trim();
      writeRoute('cs/contact', {
        metaTitle: contactTitle,
        metaDesc: contactDesc,
        ogTitle: 'Contact — CampusSphere',
        canonicalUrl: 'https://campussphere.app/cs/contact',
        noscriptContent: contactNoscriptHtml,
        schemaObj: contactJsonLd,
      });

      // ─────────────────────────────────────────────────────────────
      // 5. /cs/impact-score
      // ─────────────────────────────────────────────────────────────
      const impactTitle = 'Impact Score : Barème & Paliers | CampusSphere';
      const impactDesc =
        "Chaque cours partagé, projet livré et coup de main utile fait évoluer ton Impact Score sur CampusSphere. Découvre le barème et les 5 paliers de progression.";
      const impactNoscriptHtml = `
      <header>
        <h1>Impact Score — Valorise ton entraide sur le campus</h1>
        <p>Sur CampusSphere, l'Impact Score récompense l'utilité réelle de tes partages : cours, anciennes épreuves, réponses utiles et projets d'équipe.</p>
      </header>
      <main>
        <section>
          <h2>5 paliers de progression</h2>
          <p>Progresse du palier Explorateur jusqu'aux plus hauts niveaux de contribution sur ton campus grâce à des règles transparentes et anti-spam.</p>
        </section>
      </main>
      <nav>
        <a href="/cs">Accueil</a> |
        <a href="/cs/become-partner">Impact Partners</a> |
        <a href="/cs/faq">FAQ</a> |
        <a href="/register">Rejoindre CampusSphere</a>
      </nav>
      `.trim();
      writeRoute('cs/impact-score', {
        metaTitle: impactTitle,
        metaDesc: impactDesc,
        ogTitle: 'Impact Score — Barème & Paliers | CampusSphere',
        canonicalUrl: 'https://campussphere.app/cs/impact-score',
        noscriptContent: impactNoscriptHtml,
      });

      // ─────────────────────────────────────────────────────────────
      // 6. /cs/become-partner
      // ─────────────────────────────────────────────────────────────
      const partnerTitle = 'Impact Partners — Devenir Partenaire Campus | CampusSphere';
      const partnerDesc =
        "Entreprises, clubs, écoles et organisations : associez votre marque aux étudiants les plus engagés sur CampusSphere grâce au programme Impact Partners.";
      const partnerNoscriptHtml = `
      <header>
        <h1>Impact Partners — Connectez votre organisation aux campus</h1>
        <p>Publiez vos opportunités de stages, événements, hackathons et défis directement auprès des étudiants engagés sur CampusSphere.</p>
      </header>
      <main>
        <section>
          <h2>Pour qui ?</h2>
          <p>Entreprises recruteuses, startups, clubs universitaires, associations étudiantes et établissements d'enseignement supérieur.</p>
        </section>
      </main>
      <nav>
        <a href="/cs">Accueil</a> |
        <a href="/cs/impact-score">Impact Score</a> |
        <a href="/cs/contact">Nous contacter</a>
      </nav>
      `.trim();
      writeRoute('cs/become-partner', {
        metaTitle: partnerTitle,
        metaDesc: partnerDesc,
        ogTitle: 'Impact Partners — CampusSphere',
        canonicalUrl: 'https://campussphere.app/cs/become-partner',
        noscriptContent: partnerNoscriptHtml,
      });

      // ─────────────────────────────────────────────────────────────
      // 7. Policies & Auth routes
      // ─────────────────────────────────────────────────────────────
      const secondaryPages: Array<{
        dir: string;
        canonical: string;
        title: string;
        desc: string;
      }> = [
        {
          dir: 'cs/policies',
          canonical: 'https://campussphere.app/cs/policies',
          title: 'Politiques & Mentions Légales | CampusSphere',
          desc: "Consulte l'ensemble des politiques de confidentialité, mentions légales, CGU, CGV et règles de la communauté de CampusSphere et Sphera.",
        },
        {
          dir: 'cs/policies/privacy',
          canonical: 'https://campussphere.app/cs/policies/privacy',
          title: 'Politique de Confidentialité | CampusSphere',
          desc: 'Comment CampusSphere collecte, protège et sécurise tes données personnelles ainsi que tes documents de cours.',
        },
        {
          dir: 'cs/policies/terms',
          canonical: 'https://campussphere.app/cs/policies/terms',
          title: "Conditions Générales d'Utilisation (CGU) | CampusSphere",
          desc: "Les règles d'accès et d'utilisation de la plateforme étudiante CampusSphere et de ses Sphères collaboratives.",
        },
        {
          dir: 'cs/policies/terms-of-sale',
          canonical: 'https://campussphere.app/cs/policies/terms-of-sale',
          title: 'Conditions Générales de Vente (CGV) | CampusSphere',
          desc: "Conditions relatives aux offres Sphera IA, aux pass d'étude et aux paiements Mobile Money via Campay.",
        },
        {
          dir: 'cs/policies/community-guidelines',
          canonical: 'https://campussphere.app/cs/policies/community-guidelines',
          title: 'Règles de la Communauté | CampusSphere',
          desc: "Les principes d'entraide, de respect mutuel et de modération qui font vivre les campus sur CampusSphere.",
        },
        {
          dir: 'cs/policies/copyright',
          canonical: 'https://campussphere.app/cs/policies/copyright',
          title: "Droits d'Auteur & Propriété Intellectuelle | CampusSphere",
          desc: "Respect de la propriété intellectuelle, protection des créateurs de cours et procédure de signalement sur CampusSphere.",
        },
        {
          dir: 'cs/policies/cookiepolicy',
          canonical: 'https://campussphere.app/cs/policies/cookiepolicy',
          title: 'Politique de Cookies | CampusSphere',
          desc: 'Informations sur les cookies strictement essentiels utilisés pour faire fonctionner CampusSphere sans pistage publicitaire.',
        },
        {
          dir: 'cs/policies/datadeletion',
          canonical: 'https://campussphere.app/cs/policies/datadeletion',
          title: 'Suppression de Compte & Données | CampusSphere',
          desc: 'Procédure claire pour demander la suppression définitive de ton compte et de tes données sur CampusSphere et Sphera.',
        },
        {
          dir: 'cs/policies/legal-notice',
          canonical: 'https://campussphere.app/cs/policies/legal-notice',
          title: 'Mentions Légales | CampusSphere',
          desc: "Informations légales relatives à l'éditeur CampusSphere, l'hébergement cloud et les contacts officiels.",
        },
        {
          dir: 'login',
          canonical: 'https://campussphere.app/login',
          title: 'Connexion — CampusSphere',
          desc: 'Connecte-toi à ton espace CampusSphere pour retrouver tes Sphères, tes projets, tes cours et ton accès direct à Sphera IA.',
        },
        {
          dir: 'register',
          canonical: 'https://campussphere.app/register',
          title: 'Inscription gratuite — CampusSphere',
          desc: 'Crée ton compte étudiant gratuit sur CampusSphere : rejoins ton campus, collabore dans tes Sphères, partage tes cours et révise avec Sphera IA.',
        },
        {
          dir: 'download',
          canonical: 'https://campussphere.app/download',
          title: 'Télécharger CampusSphere Mobile (Android & iPhone) — CampusSphere',
          desc: "Installe l'application CampusSphere sur Android (APK officiel) ou iPhone (Safari) : notifications push temps réel, partage WhatsApp vers Ressources et SSO natif avec Sphera.",
        },
        {
          dir: 'cs/download',
          canonical: 'https://campussphere.app/download',
          title: 'Télécharger CampusSphere Mobile (Android & iPhone) — CampusSphere',
          desc: "Installe l'application CampusSphere sur Android (APK officiel) ou iPhone (Safari) : notifications push temps réel, partage WhatsApp vers Ressources et SSO natif avec Sphera.",
        },
      ];

      for (const p of secondaryPages) {
        writeRoute(p.dir, {
          metaTitle: p.title,
          metaDesc: p.desc,
          canonicalUrl: p.canonical,
        });
      }
    },
  };
}
