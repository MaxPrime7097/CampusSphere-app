import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraSlash, Image as ImageIcon, QrCode, X } from '@phosphor-icons/react';

export interface ScannedLiveTarget {
  type: 'join' | 'challenge';
  roomCode: string;
}

/**
 * Extracts a Sphera Live room code or async challenge code from a scanned QR code payload.
 * Supports:
 * - Full URLs: https://sphera.campussphere.net/live/join?code=AB12CD
 * - Async challenges: https://sphera.campussphere.net/live/challenge/AB12CD
 * - Relative paths: /live/join?code=AB12CD or /live/challenge/AB12CD
 * - Raw room codes: AB12CD (4-8 uppercase alphanumeric chars)
 */
function extractLiveTargetFromQr(rawText: string): ScannedLiveTarget | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const sanitizeCode = (val: string | null | undefined) => {
    if (!val) return '';
    return val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  };

  // Try URL or path parsing first
  if (trimmed.includes('/') || trimmed.includes('?') || /^https?:\/\//i.test(trimmed)) {
    try {
      const parsedUrl = /^https?:\/\//i.test(trimmed)
        ? new URL(trimmed)
        : new URL(trimmed.startsWith('/') ? `https://placeholder.local${trimmed}` : `https://placeholder.local/${trimmed}`);

      const path = parsedUrl.pathname.replace(/\/+$/, '');
      const challengeMatch = path.match(/\/live\/challenge\/([A-Za-z0-9]{4,8})$/i);
      if (challengeMatch) {
        const roomCode = sanitizeCode(challengeMatch[1]);
        if (roomCode.length >= 4) return { type: 'challenge', roomCode };
      }

      const codeParam =
        parsedUrl.searchParams.get('code') ||
        parsedUrl.searchParams.get('room') ||
        parsedUrl.searchParams.get('roomCode');
      if (codeParam) {
        const roomCode = sanitizeCode(codeParam);
        if (roomCode.length >= 4) return { type: 'join', roomCode };
      }

      const joinPathMatch = path.match(/\/live\/join\/([A-Za-z0-9]{4,8})$/i);
      if (joinPathMatch) {
        const roomCode = sanitizeCode(joinPathMatch[1]);
        if (roomCode.length >= 4) return { type: 'join', roomCode };
      }
    } catch {
      // Fallback below
    }
  }

  // Raw room code directly inside QR
  if (/^[A-Za-z0-9]{4,8}$/.test(trimmed)) {
    return { type: 'join', roomCode: sanitizeCode(trimmed) };
  }

  return null;
}

interface QRCodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (target: ScannedLiveTarget) => void;
}

export function QRCodeScannerModal({ open, onClose, onDetected }: QRCodeScannerModalProps) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanWarning, setScanWarning] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const detectedRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const handleDecodedPayload = useCallback(
    (payload: string) => {
      if (detectedRef.current) return;
      const target = extractLiveTargetFromQr(payload);
      if (target) {
        detectedRef.current = true;
        stopCamera();
        onDetected(target);
      } else {
        setScanWarning("Ce QR code ne correspond pas à une arène Sphera Live.");
      }
    },
    [onDetected, stopCamera],
  );

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current || detectedRef.current) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0 && video.videoHeight > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (decoded?.data) {
          handleDecodedPayload(decoded.data);
          if (detectedRef.current) return;
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanFrame);
  }, [handleDecodedPayload]);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setScanWarning(null);
    detectedRef.current = false;

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("La caméra en direct n'est pas disponible sur ce navigateur. Utilise l'option photo ci-dessous.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      setCameraError("Accès à la caméra refusé ou indisponible. Autorise la caméra ou prends une photo du QR code.");
      setCameraActive(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      setCameraError(null);
      setScanWarning(null);
      detectedRef.current = false;
      return;
    }

    void startCamera();
    return () => {
      stopCamera();
    };
  }, [open, startCamera, stopCamera]);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current
        .play()
        .then(() => {
          rafRef.current = requestAnimationFrame(scanFrame);
        })
        .catch(() => {
          setCameraError("Impossible de démarrer le flux vidéo de la caméra.");
          stopCamera();
        });
    }
  }, [cameraActive, scanFrame, stopCamera]);

  const handlePhotoFallback = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanWarning(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (decoded?.data) {
          handleDecodedPayload(decoded.data);
        } else {
          setScanWarning("Aucun QR code détecté sur cette image. Rapproche-toi et réessaie.");
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in-up"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Scanner un QR code Sphera Live"
    >
      <div
        className="w-full max-w-md rounded-3xl bg-sphera-surface border border-sphera-border/90 overflow-hidden shadow-[0_0_50px_rgba(34,197,94,0.18)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-sphera-border/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sphera-green/15 border border-sphera-green/40 flex items-center justify-center text-sphera-green">
              <QrCode className="w-5 h-5" weight="bold" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white leading-tight">Scanner un QR code</h2>
              <p className="text-[11px] text-sphera-text-muted">Vise le QR code affiché par l&apos;hôte</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-sphera-bg border border-sphera-border text-sphera-text-muted hover:text-white transition-colors cursor-pointer"
            aria-label="Fermer le scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Camera viewport */}
        <div className="p-4 space-y-3.5">
          <div className="relative aspect-square max-h-[340px] w-full rounded-2xl overflow-hidden bg-black border border-sphera-border flex flex-col items-center justify-center">
            {cameraActive ? (
              <>
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                <canvas ref={canvasRef} className="hidden" />
                {/* Arcade Neon Corner Reticle */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative w-52 h-52">
                    <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-sphera-green rounded-tl-xl shadow-[0_0_12px_rgba(34,197,94,0.7)]" />
                    <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-sphera-green rounded-tr-xl shadow-[0_0_12px_rgba(34,197,94,0.7)]" />
                    <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-sphera-green rounded-bl-xl shadow-[0_0_12px_rgba(34,197,94,0.7)]" />
                    <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-sphera-green rounded-br-xl shadow-[0_0_12px_rgba(34,197,94,0.7)]" />
                    <div className="absolute inset-x-3 top-1/2 h-0.5 bg-sphera-green/80 shadow-[0_0_12px_rgba(34,197,94,0.9)] animate-pulse" />
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center text-center px-6 gap-3">
                {cameraError ? (
                  <CameraSlash className="w-10 h-10 text-amber-400" weight="duotone" />
                ) : (
                  <Camera className="w-10 h-10 text-sphera-green animate-pulse" weight="duotone" />
                )}
                <p className="text-xs text-sphera-text-muted leading-relaxed">
                  {cameraError || 'Ouverture de la caméra…'}
                </p>
                {cameraError && (
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="px-3.5 py-2 rounded-xl bg-sphera-surface-2 border border-sphera-border hover:border-sphera-green/50 text-xs font-bold text-white cursor-pointer"
                  >
                    Réessayer la caméra
                  </button>
                )}
              </div>
            )}
          </div>

          {scanWarning && (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/12 border border-amber-500/35 text-amber-200 text-xs font-medium text-center">
              {scanWarning}
            </div>
          )}

          {/* Photo / Gallery fallback (guarantees scan works even in restricted WebViews) */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoFallback}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sphera-bg border border-sphera-border hover:border-sphera-green/50 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <ImageIcon className="w-4 h-4 text-sphera-green" />
              <span>Photo / Galerie du QR code</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-sphera-surface-2 border border-sphera-border text-xs font-semibold text-sphera-text-muted hover:text-white transition-colors cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
