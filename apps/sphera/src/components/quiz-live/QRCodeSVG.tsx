import React, { useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { ArrowsOutSimple, Check, Copy, QrCode, WhatsappLogo, X } from '@phosphor-icons/react';

interface QRCodeSVGProps {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
  className?: string;
}

/**
 * ISO-compliant scannable QR Code SVG component using `qrcode`.
 */
export function QRCodeSVG({
  value,
  size = 180,
  fgColor = '#09090B',
  bgColor = '#FFFFFF',
  className = '',
}: QRCodeSVGProps) {
  const { modules, count } = useMemo(() => {
    if (!value) return { modules: null, count: 0 };
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
      return { modules: qr.modules, count: qr.modules.size };
    } catch {
      return { modules: null, count: 0 };
    }
  }, [value]);

  if (!modules || count === 0) {
    return (
      <div
        style={{ width: size, height: size, backgroundColor: bgColor }}
        className={`rounded-2xl border border-sphera-border/50 flex items-center justify-center text-xs text-sphera-text-muted ${className}`}
      >
        QR
      </div>
    );
  }

  const quietZone = 2;
  const totalModules = count + quietZone * 2;
  const rects: React.ReactElement[] = [];

  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (modules.get(r, c)) {
        rects.push(
          <rect
            key={`${r}-${c}`}
            x={c + quietZone}
            y={r + quietZone}
            width={1.02}
            height={1.02}
            fill={fgColor}
          />,
        );
      }
    }
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={`0 0 ${totalModules} ${totalModules}`}
      shapeRendering="crispEdges"
      className={`rounded-2xl ${className}`}
      role="img"
      aria-label="QR Code d'invitation Sphera Live"
    >
      <rect width={totalModules} height={totalModules} fill={bgColor} />
      {rects}
    </svg>
  );
}

interface LobbyInviteCardProps {
  roomCode: string;
  title?: string;
  deliveryMode?: 'LIVE' | 'ASYNC_CHALLENGE';
  mode?: 'CLASSIC' | 'SPRINT_60S' | 'SURVIVAL';
}

export function LobbyInviteCard({
  roomCode,
  title,
  deliveryMode = 'LIVE',
  mode = 'CLASSIC',
}: LobbyInviteCardProps) {
  const [copied, setCopied] = useState(false);
  const [qrFullscreen, setQrFullscreen] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://sphera.campussphere.net';
  const inviteUrl =
    deliveryMode === 'ASYNC_CHALLENGE'
      ? `${origin}/live/challenge/${encodeURIComponent(roomCode)}`
      : `${origin}/live/join?code=${encodeURIComponent(roomCode)}`;

  const modeLabel =
    mode === 'SPRINT_60S'
      ? '60 Seconds of Fame'
      : mode === 'SURVIVAL'
        ? 'Mode Survie (3 vies)'
        : 'Clash Sphera Live';

  const whatsappText =
    deliveryMode === 'ASYNC_CHALLENGE'
      ? `🔥 Qui bat mon score sur « ${title || 'ce défi Sphera'} » (${modeLabel}) ? Joue sans compte ici : ${inviteUrl}`
      : `⚡ Rejoins mon ${modeLabel} sur « ${title || 'Sphera Live'} » ! Code : ${roomCode} — Lien direct : ${inviteUrl}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback
    }
  };

  return (
    <>
      <div className="w-full grid grid-cols-1 md:grid-cols-[1fr_auto] gap-5 items-center bg-sphera-surface-2/85 backdrop-blur-md border-2 border-sphera-green/40 rounded-3xl p-5 sm:p-6 shadow-[0_0_45px_rgba(34,197,94,0.16)] mb-6">
        <div className="flex flex-col items-center md:items-start text-center md:text-left gap-3 min-w-0">
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-sphera-green">
            <QrCode className="w-4 h-4" />
            <span>
              {deliveryMode === 'ASYNC_CHALLENGE'
                ? 'Lien Défi 48 h · Partage WhatsApp'
                : 'Code du salon · Scanne ou entre le code'}
            </span>
          </div>

          <div className="font-mono text-5xl sm:text-7xl font-black tracking-[0.2em] text-sphera-green select-all leading-none">
            {roomCode}
          </div>

          <p className="text-xs text-sphera-text-muted truncate max-w-full font-mono bg-sphera-bg/80 border border-sphera-border/70 px-3 py-1.5 rounded-lg">
            {inviteUrl}
          </p>

          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sphera-surface hover:bg-sphera-bg border border-sphera-border hover:border-sphera-green/50 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-sphera-green" weight="bold" />
                  <span className="text-sphera-green">Lien copié !</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-sphera-green" />
                  <span>Copier le lien</span>
                </>
              )}
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#25D366]/15 hover:bg-[#25D366]/25 border border-[#25D366]/45 text-xs font-semibold text-[#25D366] transition-colors"
            >
              <WhatsappLogo className="w-4 h-4" weight="fill" />
              <span>Partager sur WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={() => setQrFullscreen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sphera-surface hover:bg-sphera-bg border border-sphera-border text-xs font-semibold text-sphera-text-muted hover:text-white transition-colors cursor-pointer"
              title="Afficher le QR Code en grand pour l'amphi"
            >
              <ArrowsOutSimple className="w-4 h-4 text-sphera-green" />
              <span>Plein écran amphi</span>
            </button>
          </div>
        </div>

        {/* Scannable QR Code Tile */}
        <button
          type="button"
          onClick={() => setQrFullscreen(true)}
          className="mx-auto md:mx-0 p-3 rounded-2xl bg-white shadow-xl hover:scale-[1.03] transition-transform cursor-pointer group relative"
          title="Cliquer pour agrandir le QR Code"
        >
          <QRCodeSVG value={inviteUrl} size={148} />
          <span className="mt-1.5 block text-[10px] font-bold uppercase tracking-wider text-zinc-700 text-center">
            Scanner pour jouer
          </span>
        </button>
      </div>

      {/* Fullscreen Amphi QR Modal */}
      {qrFullscreen && (
        <div
          className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-xl flex flex-col items-center justify-center p-6 animate-in fade-in duration-150"
          onClick={() => setQrFullscreen(false)}
        >
          <button
            type="button"
            onClick={() => setQrFullscreen(false)}
            className="absolute top-6 right-6 p-3 rounded-full bg-sphera-surface-2 border border-sphera-border text-white hover:border-sphera-green transition-colors cursor-pointer"
            aria-label="Fermer le QR Code plein écran"
          >
            <X className="w-6 h-6" />
          </button>

          <div
            className="flex flex-col items-center gap-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            {title && (
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-white max-w-2xl">
                {title}
              </h2>
            )}
            <div className="p-5 sm:p-7 rounded-3xl bg-white shadow-[0_0_80px_rgba(34,197,94,0.35)]">
              <QRCodeSVG value={inviteUrl} size={300} />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-widest text-sphera-text-muted">
                Ou entre le code sur Sphera Live
              </p>
              <p className="font-mono text-6xl sm:text-7xl font-black tracking-[0.25em] text-sphera-green">
                {roomCode}
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
