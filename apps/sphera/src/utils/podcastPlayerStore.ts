import { useSyncExternalStore } from 'react'
import {
  bindNativeMediaSessionHandlers,
  syncNativeMediaMetadata,
  syncNativeMediaPlaybackState,
  syncNativeMediaPosition,
} from '@cs/mobile'
import { cacheAudioForOffline } from './offlineStudyStore'

export interface PodcastState {
  isActive: boolean
  isPlaying: boolean
  isMuted: boolean
  sessionId?: string | number
  title: string
  audioUrl?: string
  currentTime: number
  duration: number
  playbackSpeed: number
  dialogue?: Array<{ speaker: string; text: string }>
  lang?: string
}

let state: PodcastState = {
  isActive: false,
  isPlaying: false,
  isMuted: false,
  sessionId: undefined,
  title: '',
  audioUrl: undefined,
  currentTime: 0,
  duration: 0,
  playbackSpeed: 1,
  dialogue: undefined,
  lang: 'fr-FR',
}

const listeners = new Set<() => void>()
let audioElement: HTMLAudioElement | null = null
let currentTurnIndex = 0
let speechActive = false

// Chromium garbage-collection protection
let currentUtterance: SpeechSynthesisUtterance | null = null

// Speech voice boundary reactivity tracking
let speechVoiceEnergy = 0
let speechWordDuration = 220
let speechWordStartTime = 0

function emit() {
  listeners.forEach((l) => l())
}

// ─── MediaSession API (Lockscreen & Bluetooth controls on iOS / Android / Web) ─

function resolveArtworkUrl(path: string): string {
  try {
    if (typeof window !== 'undefined' && window.location.origin.startsWith('http')) {
      return new URL(path, window.location.origin).href
    }
  } catch {
    // fallback below
  }
  return `https://sphera.campussphere.app${path}`
}

function syncMediaSessionMetadata(title: string) {
  const resolvedTitle = title || 'Cours en audio'
  const artist = 'Sphera — Compagnon de révision'
  const album = 'Sphera by CampusSphere'
  const artwork = [
    { src: resolveArtworkUrl('/web-app-manifest-192x192.png'), sizes: '192x192', type: 'image/png' },
    { src: resolveArtworkUrl('/web-app-manifest-512x512.png'), sizes: '512x512', type: 'image/png' },
  ]

  void syncNativeMediaMetadata({
    title: resolvedTitle,
    artist,
    album,
    artwork,
  })

  if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') {
    return
  }
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: resolvedTitle,
      artist,
      album,
      artwork,
    })
  } catch {
    // Ignore unsupported browsers
  }
}

function syncMediaSessionPlaybackState(playbackState: MediaSessionPlaybackState) {
  void syncNativeMediaPlaybackState(playbackState)

  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
  try {
    navigator.mediaSession.playbackState = playbackState
  } catch {
    // Ignore unsupported browsers
  }
}

function syncMediaSessionPosition() {
  if (!state.audioUrl || !Number.isFinite(state.duration) || state.duration <= 0) return
  const position = Math.max(0, Math.min(state.currentTime || 0, state.duration))
  const playbackRate = state.playbackSpeed || 1

  void syncNativeMediaPosition({
    duration: state.duration,
    playbackRate,
    position,
  })

  if (
    typeof navigator === 'undefined' ||
    !('mediaSession' in navigator) ||
    typeof navigator.mediaSession.setPositionState !== 'function'
  ) {
    return
  }
  try {
    navigator.mediaSession.setPositionState({
      duration: state.duration,
      playbackRate,
      position,
    })
  } catch {
    // Some browsers throw if position > duration during metadata transitions
  }
}

let mediaSessionHandlersBound = false

function ensureMediaSessionHandlers() {
  if (mediaSessionHandlersBound) return
  mediaSessionHandlersBound = true

  bindNativeMediaSessionHandlers({
    play: () => {
      if (!state.isPlaying) podcastStore.togglePlay()
    },
    pause: () => {
      if (state.isPlaying) podcastStore.pause()
    },
    stop: () => {
      podcastStore.close()
    },
    seekbackward: () => {
      podcastStore.skip(-15)
    },
    seekforward: () => {
      podcastStore.skip(15)
    },
    seekto: (seekTime) => {
      podcastStore.seek(seekTime)
    },
  })

  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return

  const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
    try {
      navigator.mediaSession.setActionHandler(action, handler)
    } catch {
      // Action not supported on this platform
    }
  }

  safeSet('play', () => {
    if (!state.isPlaying) podcastStore.togglePlay()
  })
  safeSet('pause', () => {
    if (state.isPlaying) podcastStore.pause()
  })
  safeSet('stop', () => {
    podcastStore.close()
  })
  safeSet('seekbackward', (details) => {
    podcastStore.skip(-(details.seekOffset || 15))
  })
  safeSet('seekforward', (details) => {
    podcastStore.skip(details.seekOffset || 15)
  })
  safeSet('seekto', (details) => {
    if (typeof details.seekTime === 'number') {
      podcastStore.seek(details.seekTime)
    }
  })
}

function cleanSpokenText(text: string): string {
  if (!text) return ''
  return text
    .replace(/[*_#`~]/g, '')
    .replace(/\[\d+\]/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .trim()
}

function speakNextTurn() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return
  if (!speechActive || !state.dialogue || currentTurnIndex >= state.dialogue.length) {
    speechActive = false
    speechVoiceEnergy = 0
    currentUtterance = null
    state = { ...state, isPlaying: false }
    emit()
    return
  }

  const turn = state.dialogue[currentTurnIndex]
  const cleaned = cleanSpokenText(turn.text)
  if (!cleaned) {
    currentTurnIndex++
    state = { ...state, currentTime: currentTurnIndex }
    emit()
    speakNextTurn()
    return
  }

  const isSpeakerA = turn.speaker === 'A' || turn.speaker === '1'
  const langCode = state.lang?.toLowerCase().startsWith('en') ? 'en-US' : 'fr-FR'

  const utterance = new SpeechSynthesisUtterance(cleaned)
  currentUtterance = utterance
  utterance.lang = langCode
  utterance.rate = state.playbackSpeed
  utterance.pitch = isSpeakerA ? 1.0 : 1.15
  utterance.volume = state.isMuted ? 0 : 1

  // Best-effort matching browser voice
  try {
    const voices = window.speechSynthesis.getVoices()
    if (voices.length > 0) {
      const langPrefix = langCode.slice(0, 2)
      const matching = voices.filter((v) => v.lang.startsWith(langPrefix))
      if (matching.length > 0) {
        utterance.voice = isSpeakerA ? matching[0] : (matching.length > 1 ? matching[1] : matching[0])
      }
    }
  } catch {
    // Keep default voice
  }

  utterance.onstart = () => {
    speechVoiceEnergy = 0.85
    speechWordDuration = 220
    speechWordStartTime = performance.now()
  }

  utterance.onboundary = (event) => {
    if (event.name === 'word') {
      speechVoiceEnergy = 0.7 + Math.random() * 0.3
      speechWordDuration = Math.max(160, Math.min(480, (event.charLength || 5) * 50))
      speechWordStartTime = performance.now()
    }
  }

  utterance.onend = () => {
    speechVoiceEnergy = 0
    currentUtterance = null
    currentTurnIndex++
    state = { ...state, currentTime: currentTurnIndex }
    emit()
    if (speechActive) {
      speakNextTurn()
    }
  }

  utterance.onerror = (e) => {
    if (e.error === 'interrupted' || e.error === 'canceled') {
      return
    }
    console.warn('[podcastStore] speech error:', e.error)
    speechActive = false
    speechVoiceEnergy = 0
    currentUtterance = null
    state = { ...state, isPlaying: false }
    emit()
  }

  if (window.speechSynthesis.paused) {
    window.speechSynthesis.resume()
  }

  window.speechSynthesis.speak(utterance)
}

function getAudio(): HTMLAudioElement {
  if (!audioElement && typeof window !== 'undefined') {
    audioElement = document.createElement('audio')
    audioElement.preload = 'auto'
    audioElement.setAttribute('playsinline', 'true')
    audioElement.setAttribute('webkit-playsinline', 'true')
    audioElement.setAttribute('aria-hidden', 'true')
    audioElement.style.display = 'none'
    if (document.body) {
      document.body.appendChild(audioElement)
    }
    audioElement.addEventListener('timeupdate', () => {
      state = { ...state, currentTime: audioElement?.currentTime || 0 }
      emit()
    })
    audioElement.addEventListener('loadedmetadata', () => {
      state = { ...state, duration: audioElement?.duration || 0 }
      syncMediaSessionMetadata(state.title)
      syncMediaSessionPosition()
      emit()
    })
    audioElement.addEventListener('ended', () => {
      state = { ...state, isPlaying: false, currentTime: 0 }
      syncMediaSessionPlaybackState('paused')
      syncMediaSessionPosition()
      emit()
    })
    audioElement.addEventListener('play', () => {
      state = { ...state, isPlaying: true }
      ensureMediaSessionHandlers()
      syncMediaSessionMetadata(state.title)
      syncMediaSessionPlaybackState('playing')
      syncMediaSessionPosition()
      emit()
    })
    audioElement.addEventListener('pause', () => {
      state = { ...state, isPlaying: false }
      syncMediaSessionPlaybackState('paused')
      syncMediaSessionPosition()
      emit()
    })
    audioElement.addEventListener('error', () => {
      console.warn('[podcastStore] Audio element failed, falling back to speech synthesis')
      if (state.dialogue && state.dialogue.length > 0) {
        state = { ...state, audioUrl: undefined }
        podcastStore.loadAndPlay(state.title, undefined, state.dialogue, state.lang, state.sessionId)
      }
    })
  }
  return audioElement!
}

export const podcastStore = {
  getSnapshot(): PodcastState {
    return state
  },

  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },

  loadAndPlay(
    title: string,
    audioUrl?: string,
    dialogue?: Array<{ speaker: string; text: string }>,
    lang?: string,
    sessionId?: string | number
  ) {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel()
    }
    speechActive = false
    speechVoiceEnergy = 0
    currentUtterance = null
    currentTurnIndex = 0

    state = {
      ...state,
      isActive: true,
      sessionId,
      title: title || 'Podcast audio',
      audioUrl,
      dialogue,
      lang: lang || 'fr-FR',
      currentTime: 0,
      duration: audioUrl ? state.duration : (dialogue?.length || 0),
    }

    ensureMediaSessionHandlers()
    syncMediaSessionMetadata(state.title)

    if (audioUrl) {
      void cacheAudioForOffline(audioUrl)
      const audio = getAudio()
      audio.muted = state.isMuted
      if (audio.src !== audioUrl) {
        audio.src = audioUrl
        audio.load()
      }
      audio.playbackRate = state.playbackSpeed
      audio.play().catch((err) => {
        console.warn('[podcastStore] Audio playback failed:', err)
        // Fall back to SpeechSynthesis
        if (dialogue && dialogue.length > 0) {
          state = { ...state, audioUrl: undefined, isPlaying: true }
          speechActive = true
          emit()
          speakNextTurn()
        }
      })
    } else if (dialogue && dialogue.length > 0) {
      speechActive = true
      state = { ...state, isPlaying: true }
      emit()
      // Allow browser speech queue to settle after cancel()
      setTimeout(() => {
        if (speechActive) {
          speakNextTurn()
        }
      }, 50)
    } else {
      state = { ...state, isPlaying: true }
      emit()
    }
  },

  togglePlay() {
    if (state.audioUrl) {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel()
      }
      speechActive = false
      speechVoiceEnergy = 0
      currentUtterance = null

      const audio = getAudio()
      if (state.isPlaying) {
        audio.pause()
      } else {
        audio.play().catch(console.warn)
      }
    } else if (state.dialogue && state.dialogue.length > 0) {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        if (state.isPlaying) {
          window.speechSynthesis.cancel()
          speechActive = false
          speechVoiceEnergy = 0
          currentUtterance = null
          state = { ...state, isPlaying: false }
          emit()
        } else {
          speechActive = true
          state = { ...state, isPlaying: true }
          emit()
          setTimeout(() => {
            if (speechActive) {
              speakNextTurn()
            }
          }, 50)
        }
      }
    } else {
      state = { ...state, isPlaying: !state.isPlaying }
      emit()
    }
  },

  toggleMute() {
    const nextMuted = !state.isMuted
    if (audioElement) {
      audioElement.muted = nextMuted
    }
    state = { ...state, isMuted: nextMuted }
    emit()
    // If speech is ongoing, adjust current volume
    if (currentUtterance) {
      currentUtterance.volume = nextMuted ? 0 : 1
    }
  },

  pause() {
    if (state.audioUrl) {
      const audio = getAudio()
      audio.pause()
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel()
    }
    speechActive = false
    speechVoiceEnergy = 0
    currentUtterance = null
    state = { ...state, isPlaying: false }
    syncMediaSessionPlaybackState('paused')
    emit()
  },

  seek(time: number) {
    if (state.audioUrl) {
      const audio = getAudio()
      audio.currentTime = time
    }
    state = { ...state, currentTime: time }
    syncMediaSessionPosition()
    emit()
  },

  skip(seconds: number) {
    if (state.audioUrl) {
      const audio = getAudio()
      const newTime = Math.max(0, Math.min(state.duration || 9999, (audio.currentTime || 0) + seconds))
      audio.currentTime = newTime
      state = { ...state, currentTime: newTime }
      syncMediaSessionPosition()
      emit()
    } else if (state.dialogue && state.dialogue.length > 0) {
      const nextTurn = Math.max(0, Math.min(state.dialogue.length - 1, currentTurnIndex + (seconds > 0 ? 1 : -1)))
      this.seekToTurn(nextTurn)
    }
  },

  seekToTurn(turnIndex: number) {
    if (!state.dialogue || turnIndex < 0 || turnIndex >= state.dialogue.length) return
    currentTurnIndex = turnIndex

    if (state.audioUrl) {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel()
      }
      speechActive = false
      speechVoiceEnergy = 0
      currentUtterance = null

      const audio = getAudio()
      const totalTurns = state.dialogue.length
      const targetTime = state.duration > 0 ? (turnIndex / totalTurns) * state.duration : 0
      audio.currentTime = targetTime
      state = { ...state, currentTime: targetTime }
      emit()
      if (!state.isPlaying) {
        audio.play().catch(console.warn)
      }
      return
    }

    state = { ...state, currentTime: currentTurnIndex }
    emit()
    if (state.isPlaying) {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel()
      }
      speechActive = true
      currentUtterance = null
      setTimeout(() => {
        if (speechActive) {
          speakNextTurn()
        }
      }, 50)
    }
  },

  setSpeed(speed: number) {
    if (state.audioUrl) {
      const audio = getAudio()
      audio.playbackRate = speed
    }
    state = { ...state, playbackSpeed: speed }
    syncMediaSessionPosition()
    emit()
  },

  close() {
    if (audioElement) {
      audioElement.pause()
      audioElement.currentTime = 0
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel()
    }
    speechActive = false
    speechVoiceEnergy = 0
    currentUtterance = null
    currentTurnIndex = 0
    state = {
      ...state,
      isActive: false,
      isPlaying: false,
      sessionId: undefined,
      audioUrl: undefined,
      dialogue: undefined,
      currentTime: 0,
    }
    syncMediaSessionPlaybackState('none')
    emit()
  },
}

export function getPodcastVoiceData(binsCount = 24): number[] {
  if (!state.isPlaying) {
    return Array.from({ length: binsCount }, (_, i) => 4 + (i % 2) * 2)
  }

  // 1. Browser speech synthesis reactive voice envelope (word boundaries)
  if (speechActive) {
    const now = performance.now()
    const elapsed = now - speechWordStartTime

    if (elapsed < speechWordDuration && speechVoiceEnergy > 0) {
      const progress = elapsed / speechWordDuration
      const envelope = Math.sin(progress * Math.PI) * speechVoiceEnergy

      return Array.from({ length: binsCount }, (_, i) => {
        const normalizedPos = i / (binsCount - 1)
        const formantWeight = Math.sin(normalizedPos * Math.PI) * 0.85 + 0.15
        const jitter = Math.sin(now * 0.04 + i * 1.3) * 0.2 + 0.8
        const targetHeight = envelope * formantWeight * jitter * 92
        return Math.max(6, Math.min(96, Math.round(targetHeight)))
      })
    } else {
      // Subtle inter-word breath pause
      return Array.from({ length: binsCount }, (_, i) => 5 + (i % 3) * 2)
    }
  }

  // 2. Audio URL harmonic pulse
  if (state.audioUrl) {
    const now = performance.now()
    const pulse = Math.sin(now * 0.008) * 0.3 + 0.7
    return Array.from({ length: binsCount }, (_, i) => {
      const freq = Math.sin(now * 0.015 + i * 0.5) * 0.35 + 0.55
      return Math.max(6, Math.min(92, Math.round(freq * pulse * 75)))
    })
  }

  return Array.from({ length: binsCount }, () => 6)
}

export function usePodcastPlayer() {
  return useSyncExternalStore(podcastStore.subscribe, podcastStore.getSnapshot)
}
