import type { UserProfile } from "@/types";
import { getAccountCapabilities, type VerificationPolicy } from "@/config/accountCapabilities";

export const GRACE_PERIOD_HOURS = 24;

export interface VerificationAccessStatus {
  isVerified: boolean;
  canPerformAction: boolean;
  isWithinGracePeriod: boolean;
  hoursRemainingInGrace: number;
  hasPendingVerification: boolean;
  requiresStudentCard: boolean;
  policy: VerificationPolicy;
}

/**
 * Calcule les droits d'action d'un utilisateur selon sa politique de vérification.
 * - Les comptes non-étudiants (ex. Impact Partners) n'utilisent jamais la carte étudiante
 *   ni la période de grâce de 24h.
 * - Les étudiants ont accès si certifiés, dans la fenêtre de grâce de 24h, ou en examen.
 */
export function getVerificationAccessStatus(user: UserProfile | null | undefined): VerificationAccessStatus {
  if (!user) {
    return {
      isVerified: false,
      canPerformAction: false,
      isWithinGracePeriod: false,
      hoursRemainingInGrace: 0,
      hasPendingVerification: false,
      requiresStudentCard: false,
      policy: "none",
    };
  }

  const { verificationPolicy } = getAccountCapabilities(user, true);
  const isVerified = Boolean(user.isVerified || (user as { is_verified?: boolean }).is_verified);

  if (verificationPolicy !== "student_card") {
    return {
      isVerified,
      canPerformAction: true,
      isWithinGracePeriod: false,
      hoursRemainingInGrace: 0,
      hasPendingVerification: false,
      requiresStudentCard: false,
      policy: verificationPolicy,
    };
  }

  if (isVerified) {
    return {
      isVerified: true,
      canPerformAction: true,
      isWithinGracePeriod: false,
      hoursRemainingInGrace: 0,
      hasPendingVerification: false,
      requiresStudentCard: false,
      policy: verificationPolicy,
    };
  }

  // Vérifier si un justificatif a été soumis (demande en attente)
  const userPendingStorage = typeof window !== "undefined" && user.id
    ? localStorage.getItem(`cs_verification_submitted_${user.id}`) === "true"
    : false;

  const extra = user as {
    verificationStatus?: string;
    cardImage?: string | null;
    card_image?: string | null;
    created_at?: string | null;
    createdAt?: string | null;
  };

  const hasPendingVerification = Boolean(
    extra.verificationStatus === "PENDING" ||
    extra.cardImage ||
    extra.card_image ||
    userPendingStorage
  );

  // Calcul de la période de grâce de 24h depuis dateJoined / createdAt
  const joinedDate = user.dateJoined || extra.created_at || extra.createdAt;
  let isWithinGracePeriod = false;
  let hoursRemainingInGrace = 0;

  if (joinedDate) {
    const joinedTime = new Date(joinedDate).getTime();
    const now = Date.now();
    const elapsedHours = (now - joinedTime) / (1000 * 60 * 60);

    if (elapsedHours < GRACE_PERIOD_HOURS && elapsedHours >= 0) {
      isWithinGracePeriod = true;
      hoursRemainingInGrace = Math.max(1, Math.ceil(GRACE_PERIOD_HOURS - elapsedHours));
    }
  } else {
    // Si la date d'inscription n'est pas disponible, accorder la période de grâce par défaut
    isWithinGracePeriod = true;
    hoursRemainingInGrace = 24;
  }

  // Droits actifs si certifié OU dans les 24h OU demande en cours
  const canPerformAction = isVerified || isWithinGracePeriod || hasPendingVerification;

  return {
    isVerified,
    canPerformAction,
    isWithinGracePeriod,
    hoursRemainingInGrace,
    hasPendingVerification,
    requiresStudentCard: true,
    policy: verificationPolicy,
  };
}
