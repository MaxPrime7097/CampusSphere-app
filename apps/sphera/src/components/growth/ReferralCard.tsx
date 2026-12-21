import { useEffect, useState } from 'react';
import { Check, Copy, Gift, ShareNetwork, UsersThree } from '@phosphor-icons/react';
import { canUseNativeShare, shareContent, triggerHaptic } from '@cs/mobile';
import {
  getCachedGrowthSummary,
  getMyGrowthSummary,
  trackGrowthEvent,
  type UserGrowthSummary,
} from '../../utils/growthAttribution';

interface ReferralCardProps {
  compact?: boolean;
}

export function ReferralCard({ compact = false }: ReferralCardProps) {
  const [summary, setSummary] = useState<UserGrowthSummary | null>(() => getCachedGrowthSummary());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getMyGrowthSummary().then((data) => {
      if (!cancelled && data) setSummary(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const bonusPerReferral = summary?.bonus_per_referral ?? 3;
  const monthlyCap = summary?.monthly_cap ?? 5;

  const handleCopy = async () => {
    if (!summary) return;
    void triggerHaptic('light');
    void trackGrowthEvent('share_click', { refCode: summary.referral_code, utmSource: 'referral_copy' });
    try {
      await navigator.clipboard.writeText(summary.share_url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleNativeShare = async () => {
    if (!summary) return;
    void triggerHaptic('light');
    void trackGrowthEvent('share_click', { refCode: summary.referral_code, utmSource: 'referral_share' });
    if (canUseNativeShare()) {
      await shareContent({
        title: `Rejoins Sphera (+${summary.bonus_per_referral} générations offertes)`,
        url: summary.share_url,
      });
      return;
    }
    window.open(summary.whatsapp_url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className={`rounded-2xl border border-sphera-green/30 bg-gradient-to-br from-sphera-green/10 via-sphera-surface-2 to-sphera-surface ${
        compact ? 'p-4 space-y-3' : 'p-5 space-y-4'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-sphera-green/15 border border-sphera-green/30 flex items-center justify-center text-sphera-green shrink-0">
            <Gift className="w-5 h-5" weight="duotone" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-white">
              Invite un ami, gagnez +{bonusPerReferral} générations chacun
            </h4>
            <p className="text-xs text-sphera-text-muted mt-0.5">
              Créditées automatiquement dès que ton ami génère son 1er cours (bonus permanent, max {monthlyCap}/mois).
            </p>
          </div>
        </div>
        {summary && summary.bonus_generations > 0 && (
          <span className="shrink-0 px-2.5 py-1 rounded-full bg-sphera-green/20 border border-sphera-green/40 text-xs font-bold text-sphera-green">
            +{summary.bonus_generations} bonus
          </span>
        )}
      </div>

      {/* Share Link Row */}
      {summary ? (
        <>
          <div className="flex items-center gap-2 bg-sphera-bg border border-sphera-border rounded-xl p-1.5 pl-3">
            <span className="flex-1 text-xs font-mono text-white/85 truncate select-all">
              {summary.share_url}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition shrink-0 cursor-pointer ${
                copied
                  ? 'bg-sphera-green text-black'
                  : 'bg-sphera-surface hover:bg-sphera-border text-white'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copié' : 'Copier'}</span>
            </button>
          </div>

          {/* Actions + Stats */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
            <div className="flex items-center gap-2">
              <a
                href={summary.whatsapp_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  void trackGrowthEvent('share_click', {
                    refCode: summary.referral_code,
                    utmSource: 'referral_whatsapp',
                  })
                }
                className="h-9 px-3.5 rounded-xl bg-[#25D366] text-black font-semibold text-xs inline-flex items-center gap-1.5 hover:brightness-110 transition"
              >
                <span>Partager sur WhatsApp</span>
              </a>
              {canUseNativeShare() && (
                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="h-9 px-3 rounded-xl bg-sphera-surface border border-sphera-border hover:border-sphera-green/40 text-xs font-medium text-white inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <ShareNetwork className="w-3.5 h-3.5 text-sphera-green" />
                  <span>Autre</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 text-[11px] text-sphera-text-muted">
              <span className="inline-flex items-center gap-1">
                <UsersThree className="w-3.5 h-3.5 text-sphera-green" />
                <strong className="text-white">{summary.total_activated}</strong> activé{summary.total_activated > 1 ? 's' : ''}
              </span>
              <span>•</span>
              <span>
                <strong className="text-white">{summary.rewarded_this_month}/{summary.monthly_cap}</strong> ce mois
              </span>
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-2.5 animate-pulse">
          <div className="h-10 rounded-xl bg-sphera-bg/80 border border-sphera-border" />
          <div className="flex items-center justify-between">
            <div className="h-9 w-40 rounded-xl bg-sphera-surface" />
            <div className="h-4 w-28 rounded bg-sphera-surface" />
          </div>
        </div>
      )}
    </div>
  );
}
