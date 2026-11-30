import { Sparkle, Compass, Exam, Lightning } from '@phosphor-icons/react'
import type { ChatAttachment, ChatMode } from '../../services/spheraApi'

export type ChatContextSelection =
  | { type: 'session'; id: number; label: string }
  | { type: 'subject'; id: number; label: string; color: string }
  | null

export interface PendingChatAttachment {
  tempId: string
  name: string
  type: 'image' | 'pdf'
  previewUrl?: string
  uploading: boolean
  uploaded?: ChatAttachment
}

export const MAX_CHAT_ATTACHMENTS = 3
export const MAX_ATTACHMENT_BYTES = 12 * 1024 * 1024

export const CHAT_MODES: Array<{
  id: ChatMode
  label: string
  badge: string
  tagline: string
  description: string
  placeholder: string
  icon: typeof Sparkle
  accentClass: string
}> = [
  {
    id: 'tutor',
    label: 'Tuteur',
    badge: 'Par défaut',
    tagline: 'Explications claires pas à pas',
    description: 'Je t’explique simplement avec des exemples concrets et des analogies.',
    placeholder: "Demande n'importe quoi, ou colle une photo (Ctrl+V)...",
    icon: Sparkle,
    accentClass: 'text-sphera-green',
  },
  {
    id: 'socratic',
    label: 'Socrate',
    badge: 'Actif',
    tagline: 'Trouver par toi-même',
    description: 'Je ne donne pas la réponse directe : je te guide étape par étape par petites questions.',
    placeholder: 'Écris un concept ou un exercice : je vais te guider par questions...',
    icon: Compass,
    accentClass: 'text-amber-400',
  },
  {
    id: 'exam',
    label: 'Examen',
    badge: 'Partiel',
    tagline: 'S’entraîner en conditions réelles',
    description: 'Je te pose des questions pièges type partiel puis je corrige et note ta réponse.',
    placeholder: 'Indique le sujet sur lequel tu veux être interrogé comme au partiel...',
    icon: Exam,
    accentClass: 'text-rose-400',
  },
  {
    id: 'express',
    label: 'Express',
    badge: '30 sec',
    tagline: 'L’essentiel sans blabla',
    description: 'Réponse ultra-synthétique : points clés, formules et définitions à retenir.',
    placeholder: 'Pose ta question pour une réponse éclair en points clés...',
    icon: Lightning,
    accentClass: 'text-cyan-400',
  },
]

/** Downscale very large photos (> 1.2 MB or > 1800px) on the client so uploads & vision stay fast & sharp. */
export async function compressImageIfNeeded(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file
  if (file.size <= 1.2 * 1024 * 1024) return file
  try {
    const bitmap = await createImageBitmap(file)
    const maxDim = 1800
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.86),
    )
    if (!blob || blob.size >= file.size) return file
    const cleanName = file.name.replace(/\.[^.]+$/, '') + '.jpg'
    return new File([blob], cleanName, { type: 'image/jpeg' })
  } catch {
    return file
  }
}
