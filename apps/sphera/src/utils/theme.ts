import { syncNativeStatusBar } from '@cs/mobile'

export type SpheraTheme = 'sombre' | 'clair'

const THEME_KEY = 'sphera_theme'

export function getSavedTheme(): SpheraTheme {
  try {
    const saved = localStorage.getItem(THEME_KEY) as SpheraTheme | null
    if (saved === 'clair' || saved === 'sombre') {
      return saved
    }
  } catch (err) {
    console.warn('[sphera-theme] Failed to read localStorage:', err)
  }
  return 'sombre'
}

export function applyTheme(theme: SpheraTheme): void {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch (err) {
    console.warn('[sphera-theme] Failed to save to localStorage:', err)
  }

  const themeColor = theme === 'clair' ? '#F4FBF7' : '#0d0e10'

  if (theme === 'clair') {
    document.documentElement.setAttribute('data-theme', 'clair')
    document.documentElement.classList.remove('dark')
  } else {
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.classList.add('dark')
  }

  // Keep mobile PWA / browser status bar color synced with active theme
  if (typeof document !== 'undefined') {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', themeColor)
    }
  }

  void syncNativeStatusBar(theme === 'clair' ? 'light' : 'dark')
}

export function initTheme(): void {
  const saved = getSavedTheme()
  applyTheme(saved)
}

