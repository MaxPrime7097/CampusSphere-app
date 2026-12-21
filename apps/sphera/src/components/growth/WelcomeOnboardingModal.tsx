import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowRight,
  Camera,
  FilePdf,
  GraduationCap,
  Lightning,
  Sparkle,
  X,
} from '@phosphor-icons/react';
import { captureDocumentPhoto, isNativePlatform, triggerHaptic } from '@cs/mobile';
import { updateSpheraPreferences } from '../../services/spheraApi';
import { SPHERA_DRAWER_MODAL_BASE, SpheraDrawerHandle } from '../shared/SpheraDrawerModal';

const STUDY_GOALS = [
  { id: 'bac', label: 'Bac / Lycée', detail: 'standard' as const },
  { id: 'bts', label: 'BTS / IUT', detail: 'standard' as const },
  { id: 'licence', label: 'Licence', detail: 'standard' as const },
  { id: 'master', label: 'Master', detail: 'detaille' as const },
  { id: 'concours', label: 'Concours / Prépa', detail: 'detaille' as const },
];

interface WelcomeOnboardingModalProps {
  isOpen: boolean;
  firstName?: string;
  onDismiss: () => void;
  onFileCaptured: (file: File) => void;
  onOpenImport: () => void;
  onOpenDemo: () => void;
}

export function WelcomeOnboardingModal({
  isOpen,
  firstName,
  onDismiss,
  onFileCaptured,
  onOpenImport,
  onOpenDemo,
}: WelcomeOnboardingModalProps) {
  const [selectedGoal, setSelectedGoal] = useState<string>('licence');
  const [capturing, setCapturing] = useState(false);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const persistGoal = (goalId: string) => {
    setSelectedGoal(goalId);
    const chosen = STUDY_GOALS.find((g) => g.id === goalId);
    if (chosen) {
      void updateSpheraPreferences({ detail_level: chosen.detail }).catch(() => {});
    }
  };

  const handleScanNotebook = async () => {
    void triggerHaptic('light');
    if (isNativePlatform()) {
      setCapturing(true);
      try {
        const photo = await captureDocumentPhoto('CAMERA');
        if (photo) {
          onDismiss();
          onFileCaptured(photo);
          return;
        }
      } finally {
        setCapturing(false);
      }
      return;
    }
    cameraInputRef.current?.click();
  };

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onDismiss()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 animate-in fade-in duration-200" />
        <Dialog.Content className={`${SPHERA_DRAWER_MODAL_BASE} bg-sphera-surface sm:max-w-lg text-white`}>
          <SpheraDrawerHandle />
          <div className="p-5 sm:p-7 pt-2 sm:pt-6 space-y-6 overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sphera-green/15 border border-sphera-green/30 text-[11px] font-semibold text-sphera-green">
                  <Sparkle className="w-3.5 h-3.5" weight="fill" />
                  <span>Prêt en 30 secondes</span>
                </div>
                <Dialog.Title className="font-display text-xl sm:text-2xl font-bold text-white pt-1">
                  Bienvenue {firstName || 'Spherian'} 👋
                </Dialog.Title>
                <Dialog.Description className="text-xs sm:text-sm text-sphera-text-muted">
                  Choisis ton niveau et teste ton premier cours tout de suite.
                </Dialog.Description>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                className="p-2 rounded-full text-sphera-text-muted hover:text-white hover:bg-sphera-surface-2 transition cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Step 1: 1-tap academic goal */}
            <div className="space-y-2.5">
              <label className="text-xs font-semibold text-sphera-text-muted flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-sphera-green" />
                <span>Tu prépares quoi cette année ?</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {STUDY_GOALS.map((goal) => {
                  const active = selectedGoal === goal.id;
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => persistGoal(goal.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                        active
                          ? 'bg-sphera-green/15 text-sphera-green border-sphera-green font-semibold'
                          : 'bg-sphera-surface-2 text-sphera-text-muted border-sphera-border hover:text-white'
                      }`}
                    >
                      {goal.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: 3 instant paths to Wow Moment */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-sphera-text-muted">
                Comment veux-tu commencer ?
              </p>

              {/* Option 1: Scan notebook photo */}
              <button
                type="button"
                onClick={() => void handleScanNotebook()}
                disabled={capturing}
                className="w-full p-4 rounded-2xl border border-sphera-green/40 bg-sphera-green/10 hover:bg-sphera-green/15 transition text-left flex items-center justify-between gap-3 group cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-sphera-green text-black flex items-center justify-center shrink-0">
                    <Camera className="w-5 h-5" weight="bold" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">
                      Photographier mon cahier ou polycopié
                    </p>
                    <p className="text-xs text-sphera-text-muted">
                      Prends 1 photo → fiche, quiz et audio prêts en 30s
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-sphera-green shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </button>

              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onDismiss();
                    onFileCaptured(file);
                  }
                }}
              />

              {/* Option 2: Import PDF / WhatsApp doc */}
              <button
                type="button"
                onClick={() => {
                  onDismiss();
                  onOpenImport();
                }}
                className="w-full p-4 rounded-2xl border border-sphera-border bg-sphera-surface-2 hover:border-sphera-green/40 transition text-left flex items-center justify-between gap-3 group cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-sphera-surface border border-sphera-border text-sphera-green flex items-center justify-center shrink-0">
                    <FilePdf className="w-5 h-5" weight="duotone" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">
                      Importer un PDF ou cours WhatsApp
                    </p>
                    <p className="text-xs text-sphera-text-muted">
                      PDF, Word, texte ou sujet d&apos;annale à corriger
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-sphera-text-muted shrink-0 group-hover:text-white group-hover:translate-x-0.5 transition-transform" />
              </button>

              {/* Option 3: Instant 0-quota demo */}
              <button
                type="button"
                onClick={() => {
                  onDismiss();
                  onOpenDemo();
                }}
                className="w-full p-4 rounded-2xl border border-sphera-border bg-sphera-surface-2 hover:border-sphera-green/40 transition text-left flex items-center justify-between gap-3 group cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                    <Lightning className="w-5 h-5" weight="fill" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">
                      Pas de cours sous la main ? Tester la démo (0 quota)
                    </p>
                    <p className="text-xs text-sphera-text-muted">
                      Découvre une fiche + quiz + flashcards + audio en 1 clic
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-sphera-text-muted shrink-0 group-hover:text-white group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={onDismiss}
                className="text-xs text-sphera-text-muted hover:text-white transition cursor-pointer"
              >
                Explorer librement le tableau de bord
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
