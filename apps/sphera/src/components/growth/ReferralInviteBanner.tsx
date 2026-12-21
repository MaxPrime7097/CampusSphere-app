import { useEffect, useState } from 'react';
import { Gift } from '@phosphor-icons/react';
import { formatUniversity } from '../../utils/profileMetadata';
import {
  captureAttributionFromUrl,
  lookupInviterByRef,
  type InviterPreview,
} from '../../utils/growthAttribution';

export function ReferralInviteBanner() {
  const [inviter, setInviter] = useState<InviterPreview | null>(null);

  useEffect(() => {
    const attr = captureAttributionFromUrl();
    if (!attr?.refCode) return;

    let cancelled = false;
    void lookupInviterByRef(attr.refCode).then((preview) => {
      if (!cancelled && preview?.valid) {
        setInviter(preview);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!inviter?.valid || !inviter.inviterName) return null;

  const formattedCampus = inviter.campus ? formatUniversity(inviter.campus) : '';

  return (
    <div className="mb-5 p-3.5 rounded-2xl border border-sphera-green/35 bg-sphera-green/10 flex items-start gap-3">
      <div className="w-9 h-9 rounded-xl bg-sphera-green/20 border border-sphera-green/35 flex items-center justify-center text-sphera-green shrink-0">
        <Gift className="w-5 h-5" weight="duotone" />
      </div>
      <div className="min-w-0">
        <p className="text-xs sm:text-sm font-semibold text-white leading-snug">
          Invité par <span className="text-sphera-green">{inviter.inviterName}</span>
          {formattedCampus ? ` · ${formattedCampus}` : ''}
        </p>
        <p className="text-[11px] sm:text-xs text-sphera-text-muted mt-0.5 leading-relaxed">
          Débloque <strong className="text-white">+{inviter.bonusAmount} générations bonus permanentes</strong> dès ton premier cours généré sur Sphera.
        </p>
      </div>
    </div>
  );
}
