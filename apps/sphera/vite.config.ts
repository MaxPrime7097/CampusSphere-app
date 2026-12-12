import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import { VitePWA } from 'vite-plugin-pwa';
import { blogPosts } from './src/data/blogs';

function escapeAttr(str: string): string {
  return str.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function prerenderBlogsPlugin(): Plugin {
  return {
    name: 'prerender-blogs',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const templatePath = path.join(distDir, 'index.html');
      if (!fs.existsSync(templatePath)) {
        console.warn('[prerender-blogs] Template dist/index.html not found, skipping prerender.');
        return;
      }

      const template = fs.readFileSync(templatePath, 'utf-8');

      // Helper to ensure a directory exists
      const ensureDir = (dir: string) => {
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      };

      const applySpheraMeta = (
        baseHtml: string,
        title: string,
        desc: string,
        url: string,
        opts?: { image?: string; ogType?: string; jsonLd?: object }
      ) => {
        let out = baseHtml
          .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
          .replace(/<meta name="description" content=".*?" \/>/, `<meta name="description" content="${escapeAttr(desc)}" />`)
          .replace(/<link rel="canonical" href=".*?" \/>/, `<link rel="canonical" href="${url}" />`)
          .replace(/<meta property="og:title" content=".*?" \/>/, `<meta property="og:title" content="${escapeAttr(title)}" />`)
          .replace(/<meta property="og:description" content=".*?" \/>/, `<meta property="og:description" content="${escapeAttr(desc)}" />`)
          .replace(/<meta property="og:url" content=".*?" \/>/, `<meta property="og:url" content="${url}" />`)
          .replace(/<meta name="twitter:title" content=".*?" \/>/, `<meta name="twitter:title" content="${escapeAttr(title)}" />`)
          .replace(/<meta name="twitter:description" content=".*?" \/>/, `<meta name="twitter:description" content="${escapeAttr(desc)}" />`)
          .replace(/<meta name="twitter:url" content=".*?" \/>/, `<meta name="twitter:url" content="${url}" />`);

        if (opts?.image) {
          out = out
            .replace(/<meta property="og:image" content=".*?" \/>/, `<meta property="og:image" content="${opts.image}" />`)
            .replace(/<meta name="twitter:image" content=".*?" \/>/, `<meta name="twitter:image" content="${opts.image}" />`);
        }
        if (opts?.ogType) {
          out = out.replace(/<meta property="og:type" content=".*?" \/>/, `<meta property="og:type" content="${opts.ogType}" />`);
        }
        if (opts?.jsonLd) {
          out = out.replace(
            /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
            `<script type="application/ld+json">\n${JSON.stringify(opts.jsonLd, null, 2)}\n</script>`
          );
        }
        return out;
      };

      // ─────────────────────────────────────────────────────────────
      // 1. Pre-render /blogs/index.html
      // ─────────────────────────────────────────────────────────────
      const blogsDir = path.join(distDir, 'blogs');
      ensureDir(blogsDir);

      const blogsTitle = 'Le Blog Sphera — Méthodes de Révision, IA & Réussite Étudiante';
      const blogsDesc = "Guides pratiques et méthodes concrètes pour réviser tes CC et examens sans stress : mémorisation active, organisation et utilisation intelligente de l'IA.";
      const blogsUrl = 'https://sphera.campussphere.app/blogs';

      const blogsJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: blogsTitle,
        description: blogsDesc,
        url: blogsUrl,
        publisher: {
          '@type': 'Organization',
          name: 'CampusSphere',
          url: 'https://campussphere.app/cs',
          logo: 'https://sphera.campussphere.app/sphera_logo.svg',
        },
        hasPart: blogPosts.map(p => ({
          '@type': 'BlogPosting',
          headline: p.title,
          description: p.excerpt,
          url: `https://sphera.campussphere.app/blogs/${p.slug}`,
          image: p.imageUrl.startsWith('http') ? p.imageUrl : `https://sphera.campussphere.app${p.imageUrl}`,
          datePublished: p.isoDate || '2026-09-12T08:00:00+01:00',
        })),
      };

      const blogsArticlesHtml = blogPosts
        .map(
          p => `
          <article style="margin-bottom: 2rem; border: 1px solid rgba(255,255,255,0.1); border-radius: 1rem; padding: 1.5rem;">
            <div style="color: #22c55e; font-size: 0.85rem; font-weight: bold; text-transform: uppercase;">${p.category}</div>
            <h2 style="margin: 0.5rem 0 1rem;"><a href="/blogs/${p.slug}" style="color: #ffffff; text-decoration: none;">${p.title}</a></h2>
            <p style="color: #a1a1aa; font-size: 0.95rem; line-height: 1.6;">${p.excerpt}</p>
            <div style="color: #71717a; font-size: 0.85rem; margin-top: 1rem;">${p.date} • ${p.readTime}</div>
            <p><a href="/blogs/${p.slug}" style="color: #22c55e; font-weight: bold; text-decoration: none;">Lire l'article &rarr;</a></p>
          </article>`
        )
        .join('\n');

      const blogsPageHtml = applySpheraMeta(template, blogsTitle, blogsDesc, blogsUrl, { jsonLd: blogsJsonLd })
        .replace(
          /<div id="root"><\/div>/,
          `<div id="root">
            <main style="max-width: 1100px; margin: 0 auto; padding: 6rem 1.5rem;">
              <header style="text-align: center; margin-bottom: 4rem;">
                <h1 style="font-size: 3rem; color: #ffffff; margin-bottom: 1rem;">Le Blog Sphera</h1>
                <p style="font-size: 1.25rem; color: #a1a1aa; max-width: 650px; margin: 0 auto;">${blogsDesc}</p>
              </header>
              <section>
                ${blogsArticlesHtml}
              </section>
            </main>
          </div>`
        );

      fs.writeFileSync(path.join(blogsDir, 'index.html'), blogsPageHtml, 'utf-8');
      console.log('✓ [prerender-blogs] Generated /dist/blogs/index.html');

      // ─────────────────────────────────────────────────────────────
      // 2. Pre-render every individual blog post
      // ─────────────────────────────────────────────────────────────
      for (const post of blogPosts) {
        const postUrl = `https://sphera.campussphere.app/blogs/${post.slug}`;
        const postTitle = `${post.title} | Blog Sphera`;
        const postDesc = post.excerpt;

        const postAbsoluteImage = post.imageUrl.startsWith('http')
          ? post.imageUrl
          : `https://sphera.campussphere.app${post.imageUrl}`;

        const postJsonLd = {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': postUrl,
          },
          headline: post.title,
          description: post.excerpt,
          image: [postAbsoluteImage],
          datePublished: post.isoDate || '2026-09-12T08:00:00+01:00',
          dateModified: post.isoDate || '2026-09-12T08:00:00+01:00',
          author: {
            '@type': 'Organization',
            name: 'Sphera by CampusSphere',
            url: 'https://sphera.campussphere.app',
          },
          publisher: {
            '@type': 'Organization',
            name: 'CampusSphere',
            logo: {
              '@type': 'ImageObject',
              url: 'https://sphera.campussphere.app/sphera_logo.svg',
            },
          },
        };

        const postContentHtml = `
          <div id="root">
            <main style="max-width: 800px; margin: 0 auto; padding: 6rem 1.5rem; color: #e4e4e7;">
              <nav style="margin-bottom: 2rem;">
                <a href="/blogs" style="color: #a1a1aa; text-decoration: none;">&larr; Retour au blog</a>
              </nav>
              <article>
                <header style="margin-bottom: 2.5rem;">
                  <div style="color: #22c55e; font-size: 0.85rem; font-weight: bold; text-transform: uppercase; margin-bottom: 0.75rem;">
                    ${post.category}
                  </div>
                  <h1 style="font-size: 2.5rem; line-height: 1.2; color: #ffffff; margin-bottom: 1rem;">
                    ${post.title}
                  </h1>
                  <div style="color: #71717a; font-size: 0.9rem;">
                    ${post.date} • Temps de lecture : ${post.readTime}
                  </div>
                </header>

                <div style="margin-bottom: 3rem; border-radius: 1rem; overflow: hidden; border: 1px solid rgba(255,255,255,0.1);">
                  <img src="${post.imageUrl}" alt="${escapeAttr(post.title)}" style="width: 100%; height: auto; display: block;" />
                </div>

                <div style="font-size: 1.15rem; line-height: 1.8; color: #d4d4d8;">
                  ${post.content}
                </div>

                <div style="margin-top: 4rem; padding: 2.5rem; border-radius: 1.5rem; background: rgba(34, 197, 94, 0.08); border: 1px solid rgba(34, 197, 94, 0.3);">
                  <h3 style="color: #ffffff; font-size: 1.5rem; margin-top: 0; margin-bottom: 0.75rem;">Passe à la pratique avec Sphera</h3>
                  <p style="color: #a1a1aa; font-size: 1rem; line-height: 1.6; margin-bottom: 1.5rem;">
                    Importe tes cours ou anciennes épreuves et laisse Sphera générer tes fiches de cours, corrigés d'examens, quiz d'entraînement, cartes mémoire, cours en audio et schémas visuels.
                  </p>
                  <a href="/register" style="display: inline-block; background: #22c55e; color: #000000; font-weight: bold; padding: 0.85rem 1.75rem; border-radius: 0.75rem; text-decoration: none;">
                    Essayer Sphera gratuitement &rarr;
                  </a>
                </div>
              </article>
            </main>
          </div>`;

        const articleHtml = applySpheraMeta(template, postTitle, postDesc, postUrl, {
          image: postAbsoluteImage,
          ogType: 'article',
          jsonLd: postJsonLd,
        }).replace(/<div id="root"><\/div>/, postContentHtml);

        // 1) Write to /dist/blogs/${post.slug}/index.html
        const postSlugDir = path.join(blogsDir, post.slug);
        ensureDir(postSlugDir);
        fs.writeFileSync(path.join(postSlugDir, 'index.html'), articleHtml, 'utf-8');

        // 2) Write to /dist/blogs/${post.id}/index.html (backward compatibility with numeric IDs)
        const postIdDir = path.join(blogsDir, String(post.id));
        ensureDir(postIdDir);
        fs.writeFileSync(path.join(postIdDir, 'index.html'), articleHtml, 'utf-8');

        console.log(`✓ [prerender-blogs] Generated /dist/blogs/${post.slug}/index.html & /dist/blogs/${post.id}/index.html`);
      }

      // ─────────────────────────────────────────────────────────────
      // 3. Pre-render /pricing/index.html
      // ─────────────────────────────────────────────────────────────
      const pricingDir = path.join(distDir, 'pricing');
      ensureDir(pricingDir);
      const pricingTitle = 'Tarifs & Bêta gratuite — Sphera';
      const pricingDesc = "Profite de 10 générations IA offertes chaque semaine pendant la bêta ouverte (fiches de cours, corrigés d'examens, quiz, cartes mémoire, cours en audio, schémas), plus le Tuteur IA et tes notes en illimité.";
      const pricingHtml = applySpheraMeta(
        template,
        pricingTitle,
        pricingDesc,
        'https://sphera.campussphere.app/pricing'
      ).replace(
        /<div id="root"><\/div>/,
        `<div id="root"><main style="max-width: 900px; margin: 0 auto; padding: 6rem 1.5rem; color: #e4e4e7;">
          <h1 style="font-size: 2.5rem; color: #ffffff; margin-bottom: 1rem;">Tarifs Sphera — 10 générations offertes chaque semaine</h1>
          <p style="font-size: 1.25rem; color: #a1a1aa; margin-bottom: 2rem;">Pendant la bêta ouverte, accède gratuitement à tous les outils : fiches de cours, corrigés d'examens, quiz d'entraînement, cartes mémoire, cours en audio, schémas visuels, Sphera Live et Tuteur IA illimité.</p>
          <div style="border: 1px solid #22c55e; border-radius: 1.5rem; padding: 2.5rem; text-align: center; background: rgba(34,197,94,0.05); margin-bottom: 2rem;">
            <div style="font-size: 3rem; font-weight: bold; color: #ffffff;">0 XAF</div>
            <p style="color: #22c55e; font-weight: bold;">10 générations offertes / semaine + Tuteur IA &amp; notes illimités</p>
          </div>
          <p><a href="/register" style="display: inline-block; background: #22c55e; color: #000000; font-weight: bold; padding: 0.75rem 1.5rem; border-radius: 0.75rem; text-decoration: none;">Commencer gratuitement</a></p>
        </main></div>`
      );
      fs.writeFileSync(path.join(pricingDir, 'index.html'), pricingHtml, 'utf-8');
      console.log('✓ [prerender-pages] Generated /dist/pricing/index.html');

      // ─────────────────────────────────────────────────────────────
      // 4. Pre-render Legal & Auth pages
      // ─────────────────────────────────────────────────────────────
      const staticPages: Array<{
        dir: string;
        url: string;
        title: string;
        desc: string;
        heading: string;
        body: string;
      }> = [
        {
          dir: 'privacy',
          url: 'https://sphera.campussphere.app/privacy',
          title: 'Politique de Confidentialité — Sphera by CampusSphere',
          desc: 'Comment Sphera protège tes données personnelles et sécurise tes documents de cours importés.',
          heading: 'Politique de Confidentialité',
          body: 'Protection des données étudiantes, sécurisation des documents importés et respect de ta vie privée sur Sphera.',
        },
        {
          dir: 'terms',
          url: 'https://sphera.campussphere.app/terms',
          title: "Conditions Générales d'Utilisation — Sphera by CampusSphere",
          desc: "Règles d'utilisation de Sphera, usage responsable de l'IA pour les révisions et engagements de service.",
          heading: "Conditions Générales d'Utilisation",
          body: "Règles d'utilisation de la plateforme Sphera, usage responsable de l'IA et engagements envers les étudiants.",
        },
        {
          dir: 'legal-notice',
          url: 'https://sphera.campussphere.app/legal-notice',
          title: 'Mentions Légales — Sphera by CampusSphere',
          desc: 'Mentions légales de Sphera : éditeur CampusSphere, hébergement cloud Vercel, AWS (EC2, S3, Bedrock), Supabase et coordonnées légales.',
          heading: 'Mentions Légales',
          body: 'Informations légales, éditeur CampusSphere et hébergement cloud (Vercel, AWS EC2/S3/Bedrock, Supabase).',
        },
        {
          dir: 'terms-of-sale',
          url: 'https://sphera.campussphere.app/terms-of-sale',
          title: 'Conditions Générales de Vente (CGV) — Sphera by CampusSphere',
          desc: "Conditions Générales de Vente de Sphera : abonnements, pass d'examen, paiements Mobile Money via Campay et conditions de rétractation.",
          heading: 'Conditions Générales de Vente',
          body: "Conditions d'accès, futures offres premium et paiements Mobile Money sécurisés via Campay pour Sphera.",
        },
        {
          dir: 'login',
          url: 'https://sphera.campussphere.app/login',
          title: 'Connexion — Sphera by CampusSphere',
          desc: 'Connecte-toi à Sphera avec ton compte CampusSphere, Google ou ton email pour retrouver tes cours, fiches, corrigés et quiz.',
          heading: 'Connexion à Sphera',
          body: 'Accède à ton espace de révision IA, tes fiches de cours, corrigés, quiz et cartes mémoire.',
        },
        {
          dir: 'register',
          url: 'https://sphera.campussphere.app/register',
          title: 'Inscription gratuite — Sphera by CampusSphere',
          desc: 'Crée ton compte Sphera gratuitement et profite de 10 générations IA par semaine plus le Tuteur IA illimité pour réussir tes examens.',
          heading: 'Créer un compte Sphera',
          body: 'Commence gratuitement avec 10 générations IA offertes chaque semaine pendant la bêta ouverte.',
        },
        {
          dir: 'download',
          url: 'https://sphera.campussphere.app/download',
          title: "Télécharger Sphera sur mobile (Android & iPhone) — CampusSphere",
          desc: "Installe Sphera sur Android (APK officiel) ou iPhone (écran d'accueil) pour réviser hors-ligne, écouter tes cours en audio écran verrouillé et recevoir tes rappels d'examens.",
          heading: 'Télécharger Sphera sur mobile',
          body: "Installe l'application Sphera sur Android ou iPhone pour accéder à tes fiches, quiz, flashcards et podcasts audio partout.",
        },
      ];

      for (const page of staticPages) {
        const dirPath = path.join(distDir, page.dir);
        ensureDir(dirPath);
        const pageHtml = applySpheraMeta(template, page.title, page.desc, page.url).replace(
          /<div id="root"><\/div>/,
          `<div id="root"><main style="max-width: 800px; margin: 0 auto; padding: 6rem 1.5rem; color: #e4e4e7;">
            <h1 style="font-size: 2rem; color: #ffffff;">${page.heading}</h1>
            <p style="color: #a1a1aa; line-height: 1.6;">${page.body}</p>
          </main></div>`
        );
        fs.writeFileSync(path.join(dirPath, 'index.html'), pageHtml, 'utf-8');
        console.log(`✓ [prerender-pages] Generated /dist/${page.dir}/index.html`);
      }

      // ─────────────────────────────────────────────────────────────
      // 5. Pre-render /sphera-live/index.html
      // ─────────────────────────────────────────────────────────────
      const liveDir = path.join(distDir, 'sphera-live');
      ensureDir(liveDir);
      const liveTitle = 'Sphera Live — Quiz en direct pour réviser ensemble';
      const liveDesc = "Transforme n'importe quel cours en quiz interactif multijoueur : rejoins avec un code sur téléphone, joue en temps réel avec ta classe et retiens mieux ensemble.";
      const liveHtml = applySpheraMeta(
        template,
        liveTitle,
        liveDesc,
        'https://sphera.campussphere.app/sphera-live'
      ).replace(
        /<div id="root"><\/div>/,
        `<div id="root"><main style="max-width: 800px; margin: 0 auto; padding: 6rem 1.5rem; color: #e4e4e7; text-align: center;">
          <h1 style="font-size: 2.5rem; color: #ffffff; margin-bottom: 1rem;">Sphera Live — Quiz en direct pour réviser ensemble</h1>
          <p style="font-size: 1.15rem; color: #a1a1aa; margin-bottom: 2rem;">Transforme un cours ou un thème en partie multijoueur en temps réel avec ta classe ou tes amis.</p>
          <p><a href="/blogs/sphera-live-quiz-multijoueur-en-direct" style="color: #22c55e; font-weight: bold; font-size: 1.1rem; text-decoration: underline;">Lire le guide complet de Sphera Live &rarr;</a></p>
        </main></div>`
      );
      fs.writeFileSync(path.join(liveDir, 'index.html'), liveHtml, 'utf-8');
      console.log('✓ [prerender-pages] Generated /dist/sphera-live/index.html');
    },
  };
}

const appPackageJson = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8'),
) as { version?: string };
const appVersion = appPackageJson.version || '2.1.0';
const appBuildId =
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ||
  process.env.GITHUB_SHA?.slice(0, 12) ||
  String(Date.now());

function emitVersionJsonPlugin(version: string, buildId: string): Plugin {
  return {
    name: 'emit-version-json',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(distDir)) return;
      fs.writeFileSync(
        path.join(distDir, 'version.json'),
        JSON.stringify({ version, buildId, builtAt: new Date().toISOString() }),
        'utf-8',
      );
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD_ID__: JSON.stringify(appBuildId),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      manifestFilename: 'manifest.webmanifest',
      includeAssets: [
        'favicon.ico',
        'favicon.svg',
        'favicon-96x96.png',
        'apple-touch-icon.png',
        'sphera_logo.svg',
      ],
      workbox: {
        // Precache ONLY the lightweight SPA shell (`index.html`) to avoid HTTP/2 burst drops
        // while guaranteeing an instant fallback for deep SPA navigations (e.g. /chat, /course/:id)
        // when offline or on slow mobile networks — preventing Workbox `no-response` errors.
        globPatterns: ['index.html'],
        importScripts: ['/sw-push.js'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request, sameOrigin, url }) =>
              sameOrigin &&
              request.mode === 'navigate' &&
              !url.pathname.startsWith('/api/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'sphera-pages-v1',
              networkTimeoutSeconds: 8,
              precacheFallback: {
                fallbackURL: '/index.html',
              },
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 7 * 24 * 60 * 60,
              },
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'sphera-assets-v1',
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
              cacheableResponse: {
                statuses: [200],
              },
            },
          },
          {
            urlPattern: ({ url }) => /\.(?:mp3|m4a|wav|ogg)$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'sphera-audio-v1',
              rangeRequests: true,
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
              cacheableResponse: {
                statuses: [0, 200, 206],
              },
            },
          },
          {
            urlPattern: ({ url }) =>
              url.origin === 'https://fonts.googleapis.com' ||
              url.origin === 'https://fonts.gstatic.com',
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'sphera-fonts-v1',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 365 * 24 * 60 * 60,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      manifest: {
        id: '/',
        name: 'Sphera by CampusSphere',
        short_name: 'Sphera',
        description:
          "Ton compagnon de révision IA : fiches de cours, corrigés d'examens, quiz, cartes mémoire, cours en audio et Sphera Live.",
        start_url: '/app?source=pwa',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait-primary',
        theme_color: '#0d0e10',
        background_color: '#0d0e10',
        categories: ['education', 'productivity'],
        icons: [
          {
            src: '/favicon-96x96.png',
            sizes: '96x96',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/web-app-manifest-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/web-app-manifest-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/web-app-manifest-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/web-app-manifest-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Nouveau cours',
            short_name: 'Importer',
            description: 'Importer un cours ou une annale',
            url: '/create?source=pwa-shortcut',
            icons: [{ src: '/web-app-manifest-192x192.png', sizes: '192x192' }],
          },
          {
            name: 'Planificateur',
            short_name: 'Planning',
            description: 'Voir tes révisions du jour',
            url: '/plan?source=pwa-shortcut',
            icons: [{ src: '/web-app-manifest-192x192.png', sizes: '192x192' }],
          },
          {
            name: 'Sphera Live',
            short_name: 'Live',
            description: 'Rejoindre ou lancer un quiz en direct',
            url: '/live?source=pwa-shortcut',
            icons: [{ src: '/web-app-manifest-192x192.png', sizes: '192x192' }],
          },
        ],
      },
    }),
    prerenderBlogsPlugin(),
    emitVersionJsonPlugin(appVersion, appBuildId),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
    dedupe: ['react', 'react-dom', 'react-i18next', 'i18next'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('reactflow') || id.includes('@reactflow')) return 'vendor-reactflow';
          if (id.includes('katex')) return 'vendor-katex';
          if (id.includes('jspdf') || id.includes('html2canvas')) return 'vendor-pdf';
          if (id.includes('@phosphor-icons')) return 'vendor-icons';
          if (id.includes('@tanstack/react-query')) return 'vendor-query';
          if (id.includes('i18next') || id.includes('react-i18next')) return 'vendor-i18n';
          if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/')) return 'vendor-react';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5174,
  },
});
