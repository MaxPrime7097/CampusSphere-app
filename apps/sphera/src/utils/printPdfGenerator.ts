/**
 * Moteur d'impression PDF Haute Définition "Niveau Claude"
 *
 * Utilise le moteur vectoriel CSS Paged Media du navigateur avec :
 * - Typographie éditoriale Space Grotesk & Manrope (alignée sur Sphera)
 * - Rendu mathématique KaTeX vectoriel pur (LaTeX & formules scientifiques)
 * - Callout boxes modernes (Midnight / Indigo / Émeraude / Ambre)
 * - Respect strict des sauts de page (break-inside: avoid)
 * - Numérotation automatique et en-tête éditorial
 */

import katex from 'katex'

interface GenerateFicheOptions {
  fiche: any
  sourceName?: string
}

interface GenerateAnnaleOptions {
  annale: any
  sourceName?: string
}

const KATEX_CDN_CSS = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css'

const ICONS = {
  resume: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align:middle;"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/></svg>`,
  chapitres: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align:middle;"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  pointsCles: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align:middle;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
  definitions: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align:middle;"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`,
  formules: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align:middle;"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="16" y1="14" x2="16" y2="14"/><line x1="12" y1="14" x2="12" y2="14"/><line x1="8" y1="14" x2="8" y2="14"/><line x1="16" y1="18" x2="16" y2="18"/><line x1="12" y1="18" x2="12" y2="18"/><line x1="8" y1="18" x2="8" y2="18"/></svg>`,
  pieges: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#d97706" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align:middle;"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  aRetenir: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align:middle;"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>`,
  exemples: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align:middle;"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  questions: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align:middle;"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`
}

function escapeHtml(str: string): string {
  if (!str) return ''
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function renderKatexMath(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      displayMode,
      throwOnError: false,
      trust: false,
    })
  } catch {
    return `<code class="inline-code">${escapeHtml(expr)}</code>`
  }
}

function markdownToHtml(text: string): string {
  if (!text || typeof text !== 'string') return ''

  // Strip sentinel delimiters from untrusted input before extracting math spans
  const mathBlocks: string[] = []
  const stashMath = (expr: string, displayMode: boolean) => {
    const idx = mathBlocks.push(renderKatexMath(expr, displayMode)) - 1
    return `\uE000MATH_${idx}\uE001`
  }

  let working = text.replace(/[\uE000\uE001]/g, '')
  working = working.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => stashMath(expr, true))
  working = working.replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => stashMath(expr, true))
  working = working.replace(/\\\(([\s\S]+?)\\\)/g, (_, expr) => stashMath(expr, false))
  working = working.replace(/\$(?!\$)([^$\n]+?)\$/g, (_, expr) => stashMath(expr, false))

  // Escape all remaining non-math text BEFORE inserting HTML markup
  let formatted = escapeHtml(working)

  // Format bold **text**
  formatted = formatted.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')

  // Format inline code `code`
  formatted = formatted.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>')

  // Check for tables
  const lines = formatted.split('\n')
  const result: string[] = []
  let inTable = false
  let tableRows: string[] = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (line.startsWith('|') && line.endsWith('|')) {
      inTable = true
      tableRows.push(line)
    } else {
      if (inTable) {
        result.push(renderTable(tableRows))
        tableRows = []
        inTable = false
      }
      if (line === '') {
        result.push('<div class="spacer"></div>')
      } else if (line.startsWith('- ') || line.startsWith('* ')) {
        result.push(`<li class="list-item">${line.slice(2)}</li>`)
      } else {
        result.push(`<p class="paragraph">${line}</p>`)
      }
    }
  }

  if (inTable) {
    result.push(renderTable(tableRows))
  }

  return result.join('\n').replace(/\uE000MATH_(\d+)\uE001/g, (_, idx) => mathBlocks[Number(idx)] ?? '')
}

function renderTable(rows: string[]): string {
  if (rows.length < 2) return ''
  const headerCells = rows[0].split('|').filter(c => c.trim() !== '')
  const dataRows = rows.slice(1).filter(r => r.replace(/[-|:\s]/g, '').length > 0)

  let html = '<div class="table-container"><table class="doc-table"><thead><tr>'
  for (const cell of headerCells) {
    html += `<th>${cell.trim()}</th>`
  }
  html += '</tr></thead><tbody>'

  for (const row of dataRows) {
    const cells = row.split('|').filter((_, idx, arr) => !(idx === 0 || idx === arr.length - 1))
    html += '<tr>'
    for (const cell of cells) {
      html += `<td>${cell.trim()}</td>`
    }
    html += '</tr>'
  }

  html += '</tbody></table></div>'
  return html
}

function buildBaseStyle(): string {
  return `
    @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Manrope:wght@400;500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap');

    @page {
      size: A4 portrait;
      margin: 16mm 15mm 18mm 15mm;
      @bottom-right {
        content: "Page " counter(page) " sur " counter(pages);
        font-family: 'Manrope', system-ui, sans-serif;
        font-size: 8pt;
        color: #94a3b8;
      }
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: 'Manrope', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #1e293b;
      background: #ffffff;
      line-height: 1.6;
      font-size: 10pt;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }

    @media print {
      body {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .page-break-avoid {
        break-inside: avoid !important;
        page-break-inside: avoid !important;
      }
      .page-break-before {
        break-before: page !important;
        page-break-before: always !important;
      }
    }

    .doc-container {
      max-width: 100%;
    }

    /* En-tête éditorial */
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      padding-bottom: 12px;
      margin-bottom: 20px;
      border-bottom: 2px solid #0f172a;
    }

    .doc-brand {
      font-family: 'Space Grotesk', 'Manrope', sans-serif;
      font-size: 9pt;
      font-weight: 700;
      color: #22c55e;
    }

    .doc-meta-badge {
      display: inline-block;
      font-size: 7.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      background: #f1f5f9;
      color: #475569;
      padding: 3px 8px;
      border-radius: 999px;
      margin-top: 4px;
    }

    .doc-date {
      font-size: 8pt;
      color: #64748b;
      text-align: right;
    }

    .doc-title {
      font-family: 'Space Grotesk', 'Manrope', sans-serif;
      font-size: 19pt;
      font-weight: 700;
      line-height: 1.22;
      color: #0f172a;
      margin-bottom: 18px;
      letter-spacing: -0.025em;
    }

    /* Callout Card (Synthèse - Stylisation Unifiée) */
    .callout-card-unified,
    .callout-card-blue {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 4px solid #059669;
      border-radius: 8px;
      padding: 14px 16px;
      margin-bottom: 18px;
    }

    .callout-title-unified,
    .callout-title-blue {
      font-size: 9.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #0f172a;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 7px;
    }

    /* Sections principales */
    .section-title {
      font-family: 'Space Grotesk', 'Manrope', sans-serif;
      font-size: 11pt;
      font-weight: 700;
      color: #0f172a;
      margin-top: 22px;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      gap: 8px;
      padding-bottom: 5px;
      border-bottom: 2px solid #e2e8f0;
    }

    .section-icon,
    .section-icon-green,
    .section-icon-purple,
    .section-icon-pink,
    .section-icon-amber,
    .section-icon-blue {
      color: #059669;
      display: flex;
      align-items: center;
    }

    .section-title-green,
    .section-title-purple,
    .section-title-pink,
    .section-title-amber,
    .section-title-blue {
      border-bottom: 2px solid #e2e8f0;
    }

    /* Blocs de chapitres d'étude */
    .chapter-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 4px solid #059669;
      border-radius: 8px;
      padding: 14px 16px;
      margin-bottom: 14px;
    }

    .chapter-header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 8px;
      padding-bottom: 6px;
      border-bottom: 1px solid #e2e8f0;
    }

    .chapter-badge {
      width: 22px;
      height: 22px;
      border-radius: 6px;
      background: #ecfdf5;
      color: #059669;
      border: 1px solid #a7f3d0;
      font-weight: 800;
      font-size: 8.5pt;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .chapter-title {
      font-weight: 700;
      color: #0f172a;
      font-size: 10.5pt;
    }

    .chapter-body {
      font-size: 9.5pt;
      color: #334155;
      line-height: 1.6;
    }

    .chapter-points {
      margin-top: 10px;
      padding-top: 8px;
      border-top: 1px dashed #cbd5e1;
    }

    .chapter-points-title {
      font-size: 8pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
      margin-bottom: 6px;
    }

    .chapter-points-list {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .chapter-points-list li {
      position: relative;
      padding-left: 14px;
      font-size: 9pt;
      color: #334155;
      line-height: 1.5;
    }

    .chapter-points-list li::before {
      content: "";
      position: absolute;
      left: 0;
      top: 7px;
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background-color: #059669;
    }

    /* Points clés */
    .points-list {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 18px;
    }

    .point-item {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 3px solid #059669;
      padding: 9px 12px;
      border-radius: 6px;
    }

    .point-number {
      flex-shrink: 0;
      width: 20px;
      height: 20px;
      border-radius: 999px;
      background: #ecfdf5;
      color: #059669;
      border: 1px solid #a7f3d0;
      font-weight: 700;
      font-size: 8pt;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-top: 1px;
    }

    /* Grille de définitions */
    .definitions-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 8px;
      margin-bottom: 18px;
    }

    .def-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 3px solid #059669;
      border-radius: 6px;
      padding: 10px 12px;
    }

    .def-term {
      font-weight: 700;
      color: #0f172a;
      font-size: 9.5pt;
      margin-bottom: 3px;
    }

    .def-desc {
      color: #334155;
      font-size: 9pt;
      line-height: 1.5;
    }

    /* Cartes de formules */
    .formula-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 4px solid #059669;
      border-radius: 8px;
      padding: 12px 16px;
      margin-bottom: 12px;
    }

    .formula-content {
      font-family: 'JetBrains Mono', monospace;
      font-size: 9.5pt;
      color: #0f172a;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      padding: 8px 12px;
      border-radius: 6px;
      margin: 6px 0;
      overflow-x: auto;
    }

    /* Pièges & erreurs */
    .warning-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 4px solid #d97706;
      border-radius: 8px;
      padding: 12px 14px;
      margin-bottom: 12px;
    }

    .warning-title {
      font-size: 8.5pt;
      font-weight: 700;
      color: #92400e;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 4px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    /* A retenir */
    .retenir-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 16px;
    }

    .retenir-item {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 3px solid #059669;
      padding: 8px 12px;
      border-radius: 6px;
      font-size: 9pt;
      color: #1e293b;
    }

    .retenir-icon {
      flex-shrink: 0;
      margin-top: 2px;
    }

    .doc-link {
      font-size: 8pt;
      color: #16a34a;
      text-decoration: none;
      font-weight: 600;
    }

    .doc-link:hover {
      text-decoration: underline;
    }

    .doc-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 32px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      font-size: 8pt;
      color: #64748b;
    }

    .doc-footer a {
      color: #16a34a;
      text-decoration: none;
      font-weight: 600;
    }

    .doc-footer a:hover {
      text-decoration: underline;
    }

    /* Question d'annale */
    .question-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 14px 16px;
      margin-bottom: 14px;
    }

    .question-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }

    .question-badge {
      font-size: 8pt;
      font-weight: 700;
      background: #0f172a;
      color: #ffffff;
      padding: 2px 8px;
      border-radius: 4px;
    }

    .question-points {
      font-size: 8pt;
      font-weight: 600;
      color: #64748b;
    }

    .question-enonce {
      font-weight: 600;
      color: #0f172a;
      font-size: 10pt;
      margin-bottom: 10px;
    }

    .answer-block {
      background: #f8fafc;
      border-left: 3px solid #10b981;
      padding: 8px 12px;
      border-radius: 0 6px 6px 0;
      margin-top: 8px;
    }

    .answer-title {
      font-size: 8pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #059669;
      margin-bottom: 4px;
    }

    .bareme-table {
      width: 100%;
      margin-top: 8px;
      border-collapse: collapse;
      font-size: 8.5pt;
    }

    .bareme-table td {
      padding: 4px 8px;
      border-top: 1px solid #e2e8f0;
    }

    .bareme-table td:last-child {
      text-align: right;
      font-weight: 600;
      color: #ea580c;
    }

    /* Code & Tables */
    .inline-code {
      font-family: 'JetBrains Mono', monospace;
      font-size: 8.5pt;
      background: #f1f5f9;
      color: #0f172a;
      padding: 1px 4px;
      border-radius: 4px;
      border: 1px solid #e2e8f0;
    }

    .table-container {
      margin: 12px 0;
      overflow-x: auto;
    }

    .doc-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.5pt;
    }

    .doc-table th {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      padding: 6px 10px;
      text-align: left;
      font-weight: 600;
      color: #334155;
    }

    .doc-table td {
      border: 1px solid #e2e8f0;
      padding: 6px 10px;
      color: #475569;
    }

    .doc-table tr:nth-child(even) td {
      background: #fafafa;
    }

    .paragraph {
      margin-bottom: 6px;
      color: #334155;
    }

    .spacer {
      height: 8px;
    }
  `
}

export function generateFicheHtml(options: GenerateFicheOptions): string {
  const f = options.fiche?.fiche || options.fiche || {}
  const title = f.titre || 'Fiche de Révision'
  const dateStr = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

  let html = `<!DOCTYPE html>
  <html lang="fr">
  <head>
    <meta charset="UTF-8">
    <title>${escapeHtml(title)}</title>
    <link rel="stylesheet" href="${KATEX_CDN_CSS}">
    <style>${buildBaseStyle()}</style>
  </head>
  <body>
    <div class="doc-container">
      <!-- En-tête -->
      <div class="doc-header">
        <div>
          <div class="doc-brand">Sphera by CampusSphere</div>
          <span class="doc-meta-badge">Fiche de Révision</span>
        </div>
        <div class="doc-date">
          <div>Généré le ${escapeHtml(dateStr)}</div>
          <div style="margin-top:2px;"><a href="https://sphera.campussphere.app" target="_blank" rel="noopener noreferrer" class="doc-link">sphera.campussphere.app</a></div>
        </div>
      </div>

      <!-- Titre du cours -->
      <h1 class="doc-title">${escapeHtml(title)}</h1>
  `

  // 1. Synthèse Générale (Résumé)
  if (f.resume) {
    html += `
      <div class="callout-card-unified page-break-avoid">
        <div class="callout-title-unified"><span class="section-icon">${ICONS.resume}</span> Synthèse Générale</div>
        <div style="font-size:9.5pt; color:#334155; line-height:1.6;">${markdownToHtml(f.resume)}</div>
      </div>
    `
  }

  // 2. Chapitres & Blocs d'Étude (Structure complète)
  const chapitres = Array.isArray(f.chapitres) && f.chapitres.length > 0 ? f.chapitres : null
  if (chapitres) {
    html += `
      <div class="section-title">
        <span class="section-icon">${ICONS.chapitres}</span> Chapitres & Blocs d'Étude (${chapitres.length})
      </div>
    `
    chapitres.forEach((chap: any, idx: number) => {
      const num = chap.numero || idx + 1
      const titre = chap.titre || `Chapitre ${num}`
      html += `
        <div class="chapter-card">
          <div class="chapter-header page-break-avoid">
            <span class="chapter-badge">${escapeHtml(String(num))}</span>
            <span class="chapter-title">${escapeHtml(titre)}</span>
          </div>
          ${chap.resume ? `<div class="chapter-body">${markdownToHtml(chap.resume)}</div>` : ''}
          ${Array.isArray(chap.points_cles) && chap.points_cles.length > 0 ? `
            <div class="chapter-points">
              <div class="chapter-points-title">Points clés du chapitre</div>
              <ul class="chapter-points-list">
                ${chap.points_cles.map((pt: string) => `<li>${markdownToHtml(pt)}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
        </div>
      `
    })

    // Points transversaux éventuels si présents en plus des chapitres
    if (Array.isArray(f.points_cles) && f.points_cles.length > 0) {
      html += `
        <div class="section-title">
          <span class="section-icon">${ICONS.pointsCles}</span> Points Essentiels Transversaux
        </div>
        <div class="points-list">
      `
      f.points_cles.forEach((p: string, i: number) => {
        html += `
          <div class="point-item page-break-avoid">
            <span class="point-number">${i + 1}</span>
            <div style="flex:1; font-size:9.5pt; color:#334155; line-height:1.5;">${markdownToHtml(p)}</div>
          </div>
        `
      })
      html += `</div>`
    }
  } else if (Array.isArray(f.points_cles) && f.points_cles.length > 0) {
    // Fallback: Points clés globaux (si aucun chapitre séparé)
    html += `
      <div class="section-title">
        <span class="section-icon">${ICONS.pointsCles}</span> Points Clés Essentiels
      </div>
      <div class="points-list">
    `
    f.points_cles.forEach((p: string, i: number) => {
      html += `
        <div class="point-item page-break-avoid">
          <span class="point-number">${i + 1}</span>
          <div style="flex:1; font-size:9.5pt; color:#334155; line-height:1.5;">${markdownToHtml(p)}</div>
        </div>
      `
    })
    html += `</div>`
  }

  // 3. Définitions & Lexique
  if (Array.isArray(f.definitions) && f.definitions.length > 0) {
    html += `
      <div class="section-title">
        <span class="section-icon">${ICONS.definitions}</span> Lexique & Définitions Essentielles (${f.definitions.length})
      </div>
      <div class="definitions-grid">
    `
    f.definitions.forEach((d: any) => {
      const terme = d.terme || d.nom || ''
      const def = d.definition || d.explication || ''
      html += `
        <div class="def-card page-break-avoid">
          <div class="def-term">${escapeHtml(terme)}</div>
          <div class="def-desc">${markdownToHtml(def)}</div>
        </div>
      `
    })
    html += `</div>`
  }

  // 4. Formules & Concepts Clés
  if (Array.isArray(f.formules) && f.formules.length > 0) {
    html += `
      <div class="section-title">
        <span class="section-icon">${ICONS.formules}</span> Formules & Concepts Clés (${f.formules.length})
      </div>
    `
    f.formules.forEach((item: any) => {
      const isObj = typeof item === 'object' && item !== null
      const nom = isObj ? item.nom || item.formule : ''
      const form = isObj ? (item.formule || item.nom) : item
      const expl = isObj ? item.explication || item.application : ''

      html += `
        <div class="formula-card page-break-avoid">
          ${nom ? `<div style="font-weight:700; color:#0f172a; font-size:9pt; margin-bottom:4px;">${escapeHtml(nom)}</div>` : ''}
          <div class="formula-content">${escapeHtml(form)}</div>
          ${expl ? `<div style="font-size:8.5pt; color:#475569; margin-top:4px;">${markdownToHtml(expl)}</div>` : ''}
        </div>
      `
    })
  }

  // 5. Exemples Concrets d'Application
  if (Array.isArray(f.exemples) && f.exemples.length > 0) {
    html += `
      <div class="section-title">
        <span class="section-icon">${ICONS.exemples}</span> Exemples Concrets d'Application (${f.exemples.length})
      </div>
    `
    f.exemples.forEach((ex: any) => {
      const titreEx = typeof ex === 'object' ? ex.titre || ex.concept || 'Exemple' : 'Exemple'
      const descEx = typeof ex === 'object' ? ex.description || ex.exemple || '' : ex
      html += `
        <div class="callout-card-unified page-break-avoid">
          <div class="callout-title-unified"><span class="section-icon">${ICONS.exemples}</span> ${escapeHtml(titreEx)}</div>
          <div style="font-size:9pt; color:#334155; line-height:1.5;">${markdownToHtml(descEx)}</div>
        </div>
      `
    })
  }

  // 6. Pièges à éviter
  if (Array.isArray(f.pieges) && f.pieges.length > 0) {
    html += `
      <div class="section-title">
        <span class="section-icon" style="color:#d97706;">${ICONS.pieges}</span> Pièges d'Examen & Confusions Fréquentes (${f.pieges.length})
      </div>
    `
    f.pieges.forEach((piege: any) => {
      const text = typeof piege === 'object' ? piege.piege || piege.description || JSON.stringify(piege) : piege
      html += `
        <div class="warning-card page-break-avoid">
          <div class="warning-title"><span class="section-icon" style="color:#d97706;">${ICONS.pieges}</span> Attention aux pièges</div>
          <div style="font-size:9pt; color:#334155; line-height:1.5;">${markdownToHtml(text)}</div>
        </div>
      `
    })
  }

  // 7. À retenir & Conseils
  if (Array.isArray(f.a_retenir) && f.a_retenir.length > 0) {
    html += `
      <div class="section-title">
        <span class="section-icon">${ICONS.aRetenir}</span> À Retenir & Conseils (${f.a_retenir.length})
      </div>
      <div class="retenir-list">
    `
    f.a_retenir.forEach((r: string) => {
      html += `
        <div class="retenir-item page-break-avoid">
          <span class="retenir-icon">${ICONS.aRetenir}</span>
          <div style="flex:1; line-height:1.5;">${markdownToHtml(r)}</div>
        </div>
      `
    })
    html += `</div>`
  }

  // 8. Questions d'examen
  if (Array.isArray(f.questions_examen) && f.questions_examen.length > 0) {
    html += `
      <div class="section-title">
        <span class="section-icon">${ICONS.questions}</span> Questions Types d'Épreuve (${f.questions_examen.length})
      </div>
    `
    f.questions_examen.forEach((q: any, idx: number) => {
      const question = typeof q === 'object' ? q.question : q
      const reponse = typeof q === 'object' ? q.reponse || q.elements_reponse : ''
      html += `
        <div class="question-card page-break-avoid">
          <div class="question-header">
            <span class="question-badge">Question Type #${idx + 1}</span>
          </div>
          <div class="question-enonce">${markdownToHtml(question)}</div>
          ${reponse ? `
            <div class="answer-block">
              <div class="answer-title">Éléments de réponse attendus</div>
              <div style="font-size:8.5pt; color:#1e293b;">${markdownToHtml(reponse)}</div>
            </div>
          ` : ''}
        </div>
      `
    })
  }

  html += `
      <!-- Pied de page -->
      <div class="doc-footer">
        <div>Sphera • Upload. Revise. Succeed.</div>
        <div><a href="https://sphera.campussphere.app" target="_blank" rel="noopener noreferrer">sphera.campussphere.app</a></div>
      </div>
    </div>
  </body>
  </html>
  `

  return html
}

export function generateAnnaleHtml(options: GenerateAnnaleOptions): string {
  let raw = options.annale || {}
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch {}
  }
  let a = raw?.content?.annale || raw?.annale || raw?.content || raw
  if (typeof a === 'string') {
    try { a = JSON.parse(a) } catch {}
  }
  const title = a?.titre || raw?.titre || raw?.source_title || raw?.source_filename || options.sourceName || "Correction d'Annale d'Examen"
  const dateStr = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

  const isRawArray = Array.isArray(a)
  const rawSections = !isRawArray && (Array.isArray(a?.sections) ? a.sections : (Array.isArray(a?.parties) ? a.parties : []))
  const hasSections = Array.isArray(rawSections) && rawSections.length > 0
  const hasCorrections = !isRawArray && Array.isArray(a?.corrections) && a.corrections.length > 0
  const hasQuestions = !isRawArray && Array.isArray(a?.questions) && a.questions.length > 0
  const questionsList = isRawArray ? a : hasCorrections ? a.corrections : hasQuestions ? a.questions : []

  let html = `<!DOCTYPE html>
  <html lang="fr">
  <head>
    <meta charset="UTF-8">
    <title>${escapeHtml(title)}</title>
    <link rel="stylesheet" href="${KATEX_CDN_CSS}">
    <style>${buildBaseStyle()}</style>
  </head>
  <body>
    <div class="doc-container">
      <!-- En-tête -->
      <div class="doc-header">
        <div>
          <div class="doc-brand">Sphera by CampusSphere</div>
          <span class="doc-meta-badge">Corrigé d'annale</span>
        </div>
        <div class="doc-date">
          <div>Édité le ${escapeHtml(dateStr)}</div>
          <div style="margin-top:2px;"><a href="https://sphera.campussphere.app" target="_blank" rel="noopener noreferrer" class="doc-link">sphera.campussphere.app</a></div>
        </div>
      </div>

      <h1 class="doc-title">${escapeHtml(title)}</h1>
  `

  const renderQuestion = (q: any, qIdx: number) => {
    const num = q.numero || qIdx + 1
    const pts = q.points ? `${q.points} pt${q.points > 1 ? 's' : ''}` : ''
    const typeLabel = (q.type || 'Question').toUpperCase()

    let qHtml = `
      <div class="question-card page-break-avoid">
        <div class="question-header">
          <span class="question-badge">Question ${escapeHtml(String(num))} • ${escapeHtml(typeLabel)}</span>
          ${pts ? `<span class="question-points">${escapeHtml(pts)}</span>` : ''}
        </div>
        <div class="question-enonce">${markdownToHtml(q.enonce || q.question || '')}</div>
    `

    // Réponse attendue / corrigé
    const rep = q.reponse_attendue || q.reponse_courte || q.reponse || q.correction || q.answer || q.solution
    if (rep) {
      qHtml += `
        <div class="answer-block">
          <div class="answer-title">Corrigé & Solution Attendue</div>
          <div style="font-size:9pt; color:#0f172a; line-height:1.5;">${markdownToHtml(rep)}</div>
        </div>
      `
    }

    // Explication détaillée
    const expl = q.explication || q.justification || q.raisonnement
    if (expl) {
      qHtml += `
        <div style="margin-top:8px; padding:8px 12px; background:#f0fdf4; border-left:3px solid #10b981; border-radius:6px;">
          <div style="font-size:8pt; font-weight:700; color:#047857; text-transform:uppercase; margin-bottom:3px;">Explication détaillée & Raisonnement</div>
          <div style="font-size:8.5pt; color:#1e293b; line-height:1.5;">${markdownToHtml(expl)}</div>
        </div>
      `
    }

    // Référence cours
    if (q.source_cours || q.chapitre) {
      qHtml += `
        <div style="margin-top:6px; font-size:8pt; color:#6b21a8; background:#faf5ff; padding:4px 8px; border-radius:4px; display:inline-block;">
          <strong>Référence cours :</strong> ${escapeHtml(q.source_cours || q.chapitre)}
        </div>
      `
    }

    // Étapes de résolution
    if (Array.isArray(q.etapes_resolution) && q.etapes_resolution.length > 0) {
      qHtml += `
        <div style="margin-top:8px;">
          <div style="font-size:8pt; font-weight:700; color:#64748b; text-transform:uppercase; margin-bottom:4px;">Étapes de Résolution Détaillées</div>
          <ol style="padding-left:16px; font-size:8.5pt; color:#334155; line-height:1.5;">
      `
      q.etapes_resolution.forEach((etape: string) => {
        qHtml += `<li>${markdownToHtml(etape)}</li>`
      })
      qHtml += `</ol></div>`
    }

    // Barème
    if (Array.isArray(q.bareme) && q.bareme.length > 0) {
      qHtml += `
        <div style="margin-top:8px;">
          <div style="font-size:8pt; font-weight:700; color:#64748b; text-transform:uppercase;">Barème Détaillé</div>
          <table class="bareme-table">
      `
      q.bareme.forEach((b: any) => {
        const crit = b.critere || b.element || ''
        const bPts = b.points !== undefined ? `${b.points} pt${b.points > 1 ? 's' : ''}` : ''
        qHtml += `<tr><td>${escapeHtml(crit)}</td><td>${escapeHtml(bPts)}</td></tr>`
      })
      qHtml += `</table></div>`
    }

    // Pièges fréquents / À retenir
    if (q.piege_frequent || q.pieges_frequents || q.a_retenir) {
      const pText = q.piege_frequent || (Array.isArray(q.pieges_frequents) ? q.pieges_frequents.join(' • ') : q.pieges_frequents) || q.a_retenir
      qHtml += `
        <div class="warning-card" style="margin-top:8px; padding:6px 10px;">
          <span style="font-weight:700; color:#b45309; font-size:8pt; display:inline-flex; align-items:center; gap:4px;"><span class="section-icon-amber">${ICONS.pieges}</span> À retenir / Piège : </span>
          <span style="font-size:8.5pt; color:#451a03;">${markdownToHtml(pText)}</span>
        </div>
      `
    }

    qHtml += `</div>`
    return qHtml
  }

  if (hasSections) {
    rawSections.forEach((sec: any, secIdx: number) => {
      html += `
        <div class="section-title">
          <span class="section-icon">${secIdx + 1}.</span> ${escapeHtml(sec.nom || sec.titre || sec.section || `Section ${secIdx + 1}`)}
        </div>
      `
      if (Array.isArray(sec.questions)) {
        sec.questions.forEach((q: any, qIdx: number) => {
          html += renderQuestion(q, qIdx)
        })
      }
    })
  } else if (questionsList.length > 0) {
    questionsList.forEach((q: any, qIdx: number) => {
      html += renderQuestion(q, qIdx)
    })
  }

  // Conseils généraux
  const conseils = a?.conseils_generaux || raw?.conseils_generaux || []
  if (Array.isArray(conseils) && conseils.length > 0) {
    html += `
      <div class="callout-card-blue page-break-avoid" style="margin-top:20px;">
        <div class="callout-title-blue"><span class="section-icon-blue">${ICONS.resume}</span> Conseils Stratégiques pour l'Épreuve</div>
        <ul style="padding-left:16px; font-size:9pt; color:#334155;">
    `
    conseils.forEach((c: string) => {
      html += `<li style="margin-bottom:4px;">${markdownToHtml(c)}</li>`
    })
    html += `</ul></div>`
  }

  html += `
      <!-- Pied de page -->
      <div class="doc-footer">
        <div>Sphera • Corrigé d'Examen & Annales</div>
        <div><a href="https://sphera.campussphere.app" target="_blank" rel="noopener noreferrer">sphera.campussphere.app</a></div>
      </div>
    </div>
  </body>
  </html>
  `

  return html
}



/**
 * Lance l'impression vectorielle haute définition dans un iframe masqué.
 * Ne modifie pas la page courante et ouvre la boîte native du navigateur (avec option PDF vectoriel).
 */
export function printHtmlDocument(htmlContent: string, documentTitle: string): Promise<void> {
  return new Promise((resolve) => {
    // Créer un iframe masqué et bloquer toute exécution de script
    const iframe = document.createElement('iframe')
    iframe.setAttribute('sandbox', 'allow-modals allow-same-origin')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    iframe.style.visibility = 'hidden'

    document.body.appendChild(iframe)

    const iframeDoc = iframe.contentWindow?.document
    if (!iframeDoc) {
      document.body.removeChild(iframe)
      resolve()
      return
    }

    iframeDoc.open()
    iframeDoc.write(htmlContent)
    iframeDoc.close()

    // Attendre le chargement des polices et KaTeX
    const triggerPrint = () => {
      const originalTitle = document.title
      let cleaned = false
      let safetyTimer: ReturnType<typeof setTimeout> | undefined

      const cleanup = () => {
        if (cleaned) return
        cleaned = true
        if (safetyTimer !== undefined) clearTimeout(safetyTimer)
        try {
          iframe.contentWindow?.removeEventListener('afterprint', cleanup)
        } catch (_) {}
        window.removeEventListener('afterprint', cleanup)
        document.title = originalTitle
        try {
          iframe.parentNode?.removeChild(iframe)
        } catch (_) {}
        resolve()
      }

      try {
        iframe.contentWindow?.addEventListener('afterprint', cleanup, { once: true })
        window.addEventListener('afterprint', cleanup, { once: true })
        iframe.contentWindow?.focus()
        // Titre de l'onglet/fichier pour la boîte de dialogue d'enregistrement PDF
        document.title = documentTitle
        iframe.contentWindow?.print()
        safetyTimer = setTimeout(cleanup, 1500)
      } catch (err) {
        console.error('[PDF Print Engine Error]', err)
        cleanup()
      }
    }

    let printed = false
    const safeTrigger = () => {
      if (printed) return
      printed = true
      triggerPrint()
    }

    const fallbackTimer = setTimeout(safeTrigger, 5000)

    if (iframe.contentWindow) {
      iframe.contentWindow.onload = () => {
        clearTimeout(fallbackTimer)
        setTimeout(safeTrigger, 350)
      }
    } else {
      clearTimeout(fallbackTimer)
      setTimeout(safeTrigger, 600)
    }
  })
}
