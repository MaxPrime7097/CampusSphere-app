import {
  FileText,
  Question,
  Cards,
  Sparkle as Sparkles,
  AlignLeft,
  Lightbulb,
  type Icon as LucideIcon,
} from '@phosphor-icons/react'

export interface Command {
  trigger: string
  aliases?: string[]
  label: string
  icon: LucideIcon
  description: string
  category: 'tool' | 'action'
  toolType?: 'fiche' | 'quiz' | 'flashcards'
  template?: string
  templateEn?: string
  prefix?: string
  prefixEn?: string
}

export const COMMANDS: Command[] = [
  {
    trigger: '@fiche',
    aliases: ['@notes', '@sheet'],
    label: 'Fiche de révision',
    icon: FileText,
    description: 'Afficher ou générer ta fiche de révision',
    category: 'tool',
    toolType: 'fiche',
  },
  {
    trigger: '@quiz',
    aliases: ['@qcm'],
    label: 'Quiz interactif',
    icon: Question,
    description: 'Afficher ou lancer ton quiz',
    category: 'tool',
    toolType: 'quiz',
  },
  {
    trigger: '@flashcards',
    aliases: ['@cards', '@cartes'],
    label: 'Cartes mémoire',
    icon: Cards,
    description: 'Afficher ou réviser tes flashcards',
    category: 'tool',
    toolType: 'flashcards',
  },
  {
    trigger: '@expliquer',
    aliases: ['@explain'],
    label: 'Expliquer une notion',
    icon: Sparkles,
    description: 'Explication pédagogique et détaillée pas à pas',
    category: 'action',
    template: '@expliquer ',
    templateEn: '@explain ',
    prefix: 'Explique-moi de façon très claire, structurée et pédagogique : ',
    prefixEn: 'Explain in a clear, structured, and pedagogical way: ',
  },
  {
    trigger: '@résumer',
    aliases: ['@summarize', '@resume', '@summary', '@synthese'],
    label: 'Résumer un point',
    icon: AlignLeft,
    description: 'Synthèse concise et percutante',
    category: 'action',
    template: '@résumer ',
    templateEn: '@summarize ',
    prefix: 'Fais-moi un résumé concis et percutant de : ',
    prefixEn: 'Summarize concisely and clearly: ',
  },
  {
    trigger: '@exemple',
    aliases: ['@example'],
    label: 'Exemple concret',
    icon: Lightbulb,
    description: "Cas pratique ou mise en situation d'examen",
    category: 'action',
    template: '@exemple ',
    templateEn: '@example ',
    prefix: 'Donne-moi un exemple concret et parlant pour illustrer : ',
    prefixEn: 'Provide a concrete and illustrative example of: ',
  },
]
