import type { PublicSharedPayload } from '../utils/growthAttribution';

/**
 * Built-in zero-quota interactive demo course so brand-new students opening
 * Sphera without a PDF on hand can experience Fiche + Quiz + Flashcards + Audio
 * in 10 seconds flat ("Moment Waouh" onboarding).
 */
export const DEMO_STUDY_SESSION: PublicSharedPayload = {
  id: 'demo',
  hash_id: 'demo',
  kind: 'session',
  title: 'Droit des Contrats — Formation & Conditions de Validité',
  source_filename: 'Cours_Droit_des_Contrats_L2.pdf',
  tool_types: ['fiche', 'quiz', 'flashcards', 'audio'],
  subject: { name: 'Droit Civil · Exemple Sphera', color: '#22C55E' },
  shared_by: { name: 'Sphera Démo', referral_code: null },
  created_at: new Date().toISOString(),
  content: {
    fiche: {
      titre: 'Droit des Contrats — Formation & Conditions de Validité',
      resume:
        'Un contrat légalement formé tient lieu de loi à ceux qui l’ont fait (force obligatoire). Pour être valable, il doit réunir un consentement libre et éclairé, la capacité de contracter et un contenu licite et certain.',
      points_cles: [
        'Le contrat naît de la rencontre d’une offre ferme et précise avec une acceptation pure et simple.',
        'Trois vices du consentement entraînent la nullité relative : l’erreur, le dol et la violence.',
        'La nullité relative protège un intérêt privé (prescription 5 ans), la nullité absolue protège l’intérêt général.',
        'La force obligatoire impose aux parties d’exécuter le contrat de bonne foi (négociation, formation, exécution).',
      ],
      definitions: [
        {
          terme: 'Dol',
          definition:
            'Manœuvre frauduleuse, mensonge ou réticence intentionnelle d’une partie destinée à tromper l’autre pour la pousser à contracter.',
        },
        {
          terme: 'Offre (Pollicitation)',
          definition:
            'Proposition ferme et précise de conclure un contrat déterminé, telle que la simple acceptation suffit à former le contrat.',
        },
        {
          terme: 'Nullité relative',
          definition:
            'Sanction d’une règle protégeant un intérêt particulier (ex : vice du consentement ou incapacité). Seule la partie protégée peut l’invoquer.',
        },
        {
          terme: 'Bonne foi',
          definition:
            'Exigence de loyauté et de coopération qui s’impose aux contractants tout au long de la vie du contrat.',
        },
      ],
      sections: [
        {
          titre: '1. La rencontre des volontés (Offre + Acceptation)',
          contenu:
            'L’offre doit contenir les éléments essentiels du contrat (chose et prix pour une vente) et exprimer la volonté ferme de s’engager. Le silence ne vaut pas acceptation, sauf exceptions (loi, usages, relations d’affaires antérieures).',
        },
        {
          titre: '2. Les 3 conditions de validité du contrat',
          contenu:
            '1) Le consentement libre et éclairé (exempt d’erreur sur les qualités essentielles, de dol ou de violence physique/économique). 2) La capacité juridique de contracter. 3) Un contenu licite et certain (prestation possible, déterminée ou déterminable, conforme à l’ordre public).',
        },
        {
          titre: '3. Sanction : Nullité & Effet rétroactif',
          contenu:
            'Le contrat annulé est censé n’avoir jamais existé : les parties doivent procéder aux restitutions réciproques. À ne pas confondre avec la résolution (inexécution) ou la caducité (disparition d’un élément essentiel en cours d’exécution).',
        },
      ],
    },
    quiz: {
      titre: 'Quiz express — Droit des Contrats',
      questions: [
        {
          question: 'Quelles sont les trois conditions classiques de validité d’un contrat ?',
          options: [
            'Consentement, capacité et contenu licite et certain',
            'Signature devant notaire, témoins et acompte',
            'Écrit obligatoire, délai de rétractation et caution',
            'Accord verbal, publicité et enregistrement fiscal',
          ],
          correct_index: 0,
          explication:
            'Un contrat valable exige le consentement des parties, leur capacité de contracter et un contenu licite et certain. L’écrit n’est requis que par exception (contrats solennels).',
        },
        {
          question: 'En principe, en droit des contrats, le silence gardé face à une offre :',
          options: [
            'Vaut toujours acceptation après 48 heures',
            'Ne vaut pas acceptation, sauf exceptions précises',
            'Entraîne automatiquement des dommages et intérêts',
            'Vaut contre-proposition tacite',
          ],
          correct_index: 1,
          explication:
            'Contrairement à l’adage populaire « qui ne dit mot consent », le silence ne vaut pas acceptation sauf loi, usages, relations d’affaires antérieures ou offre dans l’intérêt exclusif du destinataire.',
        },
        {
          question: 'Quelle manœuvre frauduleuse constitue un dol ?',
          options: [
            'Une erreur spontanée de l’acheteur sur la valeur du bien',
            'Un mensonge ou une dissimulation intentionnelle déterminante du consentement',
            'Un cas de force majeure imprévisible',
            'Une augmentation imprévue du prix des matières premières',
          ],
          correct_index: 1,
          explication:
            'Le dol suppose un élément intentionnel (tromperie, mensonge ou réticence dolosive) ayant déterminé l’autre partie à contracter.',
        },
        {
          question: 'Qui peut invoquer la nullité relative d’un contrat ?',
          options: [
            'N’importe quel tiers intéressé',
            'Uniquement le ministère public',
            'Uniquement la partie que la règle violée avait pour but de protéger',
            'Les deux parties sans distinction',
          ],
          correct_index: 2,
          explication:
            'La nullité relative protège un intérêt privé (ex : victime d’un vice du consentement). Seule la personne protégée peut agir.',
        },
        {
          question: 'Quel est l’effet principal de l’annulation d’un contrat ?',
          options: [
            'Il cesse uniquement pour l’avenir sans restitution',
            'Il est anéanti rétroactivement avec restitutions réciproques',
            'Il est automatiquement renégocié par le juge',
            'Il est suspendu pendant 6 mois',
          ],
          correct_index: 1,
          explication:
            'La nullité a un effet rétroactif : le contrat est réputé n’avoir jamais existé, ce qui oblige chaque partie à restituer ce qu’elle a reçu.',
        },
      ],
    },
    flashcards: {
      titre: 'Flashcards — Révision active',
      cartes: [
        {
          recto: 'Quels sont les 3 vices du consentement ?',
          verso: 'L’erreur (sur les qualités essentielles), le dol (tromperie intentionnelle) et la violence (contrainte physique, morale ou économique).',
        },
        {
          recto: 'Différence entre nullité relative et nullité absolue ?',
          verso: 'Nullité relative = protège un intérêt privé (invoquée par la seule partie protégée). Nullité absolue = protège l’intérêt général (invoquée par tout intéressé).',
        },
        {
          recto: 'Le silence vaut-il acceptation d’une offre ?',
          verso: 'Non, par principe le silence ne vaut pas acceptation, sauf loi, usages, relations d’affaires antérieures ou circonstances particulières.',
        },
        {
          recto: 'Qu’est-ce que la réticence dolosive ?',
          verso: 'La dissimulation intentionnelle par une partie d’une information dont elle sait le caractère déterminant pour l’autre partie.',
        },
        {
          recto: 'À quel moment s’applique l’exigence de bonne foi ?',
          verso: 'À toutes les étapes : négociation, formation ET exécution du contrat (disposition d’ordre public).',
        },
      ],
    },
    audio: {
      titre: 'Podcast Express — Maîtriser la validité d’un contrat en 2 minutes',
      lang: 'fr-FR',
      dialogue: [
        {
          speaker: 'A',
          text: 'Bienvenue dans ce récap express Sphera ! Aujourd’hui on révise les conditions de validité d’un contrat, un classique qui tombe presque à chaque partiel de droit civil.',
        },
        {
          speaker: 'B',
          text: 'Exactement ! Pour retenir facilement : pense à la règle des 3 C — Consentement, Capacité, Contenu licite et certain.',
        },
        {
          speaker: 'A',
          text: 'Et le piège classique au partiel sur le consentement, ce sont les trois vices : l’erreur, le dol et la violence. Quelle différence rapide entre erreur et dol ?',
        },
        {
          speaker: 'B',
          text: 'Simple : dans l’erreur, tu te trompes tout seul. Dans le dol, l’autre partie te trompe volontairement par un mensonge ou en cachant une info capitale.',
        },
        {
          speaker: 'A',
          text: 'Dernier réflexe examen : si l’une des conditions manque, c’est la nullité — et elle efface le contrat rétroactivement. Passe au quiz juste à côté pour tester tes réflexes !',
        },
      ],
    },
  },
};
