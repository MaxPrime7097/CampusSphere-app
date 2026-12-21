import { useState } from 'react'
import { saveAndShareBlob } from '@cs/mobile'
import { generateFicheHtml, generateAnnaleHtml, printHtmlDocument } from '../utils/printPdfGenerator'
import { exportPdfFromBackend } from '../services/spheraApi'

async function deliverPdfBlob(blob: Blob, filename: string) {
  const pdfName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`
  await saveAndShareBlob(blob, pdfName)
}

export const useDownloadPDF = () => {
  const [isDownloading, setIsDownloading] = useState(false)

  const generateFiche = async (content: any, sourceName?: string) => {
    setIsDownloading(true)
    try {
      const f = content?.fiche || content || {}
      try {
        const { blob, filename } = await exportPdfFromBackend('fiche', f, sourceName)
        await deliverPdfBlob(blob, filename)
        return
      } catch (backendErr) {
        console.warn('[PDF] Backend Puppeteer indisponible, bascule sur impression navigateur:', backendErr)
      }

      // Graceful fallback if offline or Puppeteer unavailable on server
      const titleSlug = (f.titre || sourceName || 'fiche')
        .replace(/[^a-zA-Z0-9\s]/g, '')
        .trim()
        .replace(/\s+/g, '_')
        .slice(0, 35)
      const docTitle = `Sphera_Fiche_${titleSlug}`
      const html = generateFicheHtml({ fiche: content, sourceName })
      await printHtmlDocument(html, docTitle)
    } catch (e) {
      console.error("[PDF] Erreur lors de la préparation de l'export PDF:", e)
    } finally {
      setIsDownloading(false)
    }
  }

  const generateAnnale = async (annale: any, sourceName?: string) => {
    setIsDownloading(true)
    try {
      try {
        const { blob, filename } = await exportPdfFromBackend('annale', annale, sourceName)
        await deliverPdfBlob(blob, filename)
        return
      } catch (backendErr) {
        console.warn('[PDF] Backend Puppeteer indisponible, bascule sur impression navigateur:', backendErr)
      }

      const titleSlug = (annale?.titre || sourceName || 'annale')
        .replace(/[^a-zA-Z0-9\s]/g, '')
        .trim()
        .replace(/\s+/g, '_')
        .slice(0, 35)
      const docTitle = `Sphera_Annale_${titleSlug}`
      const html = generateAnnaleHtml({ annale, sourceName })
      await printHtmlDocument(html, docTitle)
    } catch (e) {
      console.error("[PDF] Erreur lors de la préparation de l'export PDF:", e)
    } finally {
      setIsDownloading(false)
    }
  }

  return {
    isDownloading,
    generateFiche,
    generateAnnale,
  }
}

export const buildPDFFilename = (prefix: string, sourceName: string): string => {
  const date = new Date().toISOString().split('T')[0]
  const clean = (sourceName || 'document')
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 40)
  return `Sphera_${prefix}_${clean}_${date}`
}
