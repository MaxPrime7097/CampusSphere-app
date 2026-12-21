import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { FileText, List, CheckCircle as CheckCircle2, Dot as CircleSmall, Lightbulb, CaretDown as ChevronDown, Calculator, Download } from '@phosphor-icons/react'
import DownloadPDFButton from '../../shared/DownloadPDFButton'
import { useDownloadPDF } from '../../../hooks/useDownloadPDF'
import type { WorkspaceSlots } from '../workspaceSlots'
import { formatText } from './formatText'

export function FicheView({
  content,
  sourceName,
  workspaceSlots,
}: {
  content: any
  sourceName?: string
  workspaceSlots?: WorkspaceSlots
}) {
  const { t, i18n } = useTranslation('study')
  const f = content?.fiche || content || {}
  const [openDef, setOpenDef] = useState<number | null>(null)
  const { isDownloading, generateFiche } = useDownloadPDF()

  const headerSlotContent = (
    <div className="flex items-center justify-between gap-2 w-full min-w-0">
      <div className="flex items-center gap-2 min-w-0">
        <FileText weight="duotone" className="w-4 h-4 text-cyan-400 shrink-0 hidden sm:block" />
        <span className="text-xs sm:text-sm font-semibold text-white truncate">
          {f.titre || t('resultViews.ficheTitle')}
        </span>
      </div>
      <DownloadPDFButton
        onDownload={() => generateFiche(content, sourceName)}
        isDownloading={isDownloading}
        label="PDF"
        className="!px-2.5 !py-1.5 !text-xs !rounded-lg shrink-0 cursor-pointer"
      />
    </div>
  )

  return (
    <div className="flex flex-col gap-5">
      {workspaceSlots?.headerSlot ? (
        createPortal(headerSlotContent, workspaceSlots.headerSlot)
      ) : (
        /* Download button */
        <div className="flex justify-end">
          <DownloadPDFButton
            onDownload={() => generateFiche(content, sourceName)}
            isDownloading={isDownloading}
            label={t('resultViews.ficheDownload')}
          />
        </div>
      )}

      {/* Captured zone */}
      <div className="flex flex-col gap-6 p-4 rounded-2xl bg-sphera-bg">
        {/* PDF Header */}
        <div className="flex items-center justify-between pb-4 border-b border-sphera-border">
          <div className="flex items-center gap-3">
            <div>
              <p className="text-xs text-sphera-green font-semibold">{t('resultViews.ficheTitle')}</p>
              <p className="text-xs text-sphera-text-muted">
                {t('resultViews.generatedOn', { date: new Date().toLocaleDateString(i18n.language === 'en' ? 'en-US' : 'fr-FR') })}
              </p>
            </div>
          </div>
          <a
            href="https://sphera.campussphere.app"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-sphera-text-muted/60 hover:text-sphera-green transition-colors underline-offset-2 hover:underline"
          >
            sphera.campussphere.app
          </a>
        </div>

        {f.titre && <h2 className="text-xl font-bold text-white">{f.titre}</h2>}

        {f?.resume && (
          <div className="sphera-card p-6">
            <h3 className="text-blue-400 text-xs font-bold uppercase tracking-wider mb-3 flex items-center gap-2">
              <FileText className="w-4 h-4" /> {t('resultViews.summary')}
            </h3>
            <div className="text-sphera-text-muted leading-relaxed">{formatText(f.resume)}</div>
          </div>
        )}
        {Array.isArray(f?.points_cles) && f.points_cles.length > 0 && (
          <div className="sphera-card p-6">
            <h3 className="text-sphera-green text-xs font-bold uppercase tracking-wider mb-3 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> {t('resultViews.keyPoints')}
            </h3>
            <ul className="flex flex-col gap-2">
              {f.points_cles.map((p: string, i: number) => (
                <li key={i} className="flex gap-3 text-sphera-text-muted leading-relaxed">
                  <span className="text-sphera-green font-bold">{i + 1}.</span> <div>{formatText(p)}</div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {Array.isArray(f?.definitions) && f.definitions.length > 0 && (
          <div className="sphera-card p-6">
            <h3 className="text-purple-400 text-xs font-bold uppercase tracking-wider mb-3 flex items-center gap-2">
              <List className="w-4 h-4" /> {t('resultViews.definitions')}
            </h3>
            <div className="flex flex-col gap-3">
              {f.definitions.map((d: any, i: number) => (
                <div key={i} className="border border-sphera-border rounded-xl overflow-hidden bg-sphera-bg/50">
                  <button
                    onClick={() => setOpenDef(openDef === i ? null : i)}
                    className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-sphera-surface transition-colors"
                  >
                    <span className="font-semibold text-white">{formatText(d.terme)}</span>
                    <ChevronDown className={`w-4 h-4 text-sphera-text-muted transition-transform ${openDef === i ? 'rotate-180' : ''}`} />
                  </button>
                  {openDef === i && (
                    <div className="px-4 pb-4 pt-1 text-sm text-sphera-text-muted leading-relaxed border-t border-sphera-border bg-sphera-surface/30">
                      {formatText(d.definition)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        {Array.isArray(f?.formules) && f.formules.length > 0 && (
          <div className="sphera-card p-6">
            <h3 className="text-pink-400 text-xs font-bold uppercase tracking-wider mb-3 flex items-center gap-2">
              <Calculator className="w-4 h-4" /> {t('resultViews.formulesTitle')}
            </h3>
            <ul className="flex flex-col gap-3">
              {f.formules.map((p: string, i: number) => (
                <li key={i} className="flex gap-3 text-sphera-text-muted leading-relaxed bg-pink-400/5 p-4 rounded-xl border border-pink-400/10">
                  <span className="text-pink-400 font-bold mt-0.5"><CircleSmall className="w-4 h-4" /></span> <div>{formatText(p)}</div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {Array.isArray(f?.a_retenir) && f.a_retenir.length > 0 && (
          <div className="sphera-card p-6">
            <h3 className="text-yellow-400 text-xs font-bold uppercase tracking-wider mb-3 flex items-center gap-2">
              <Lightbulb className="w-4 h-4" /> {t('resultViews.toRemember')}
            </h3>
            <ul className="flex flex-wrap gap-2">
              {f.a_retenir.map((p: string, i: number) => (
                <li key={i} className="bg-yellow-400/10 text-yellow-400 text-sm px-4 py-2 rounded-xl border border-yellow-400/20 leading-relaxed flex items-center gap-2">
                  <Lightbulb className="w-3.5 h-3.5 text-yellow-400 shrink-0" />
                  <span>{formatText(p)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}
