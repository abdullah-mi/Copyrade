import { useEffect, useState } from 'react'

const THEME_STORAGE_KEY = 'copyrade:theme'

export const THEMES = ['system', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number] | 'oled'
type ResolvedTheme = Exclude<Theme, 'system'>

export function useTheme(
  onAppearanceChange?: (appearance: ResolvedTheme) => void,
  allowOled = false,
) {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const value = localStorage.getItem(THEME_STORAGE_KEY)
      if (value === 'light' || value === 'dark' || (allowOled && value === 'oled')) return value
      return 'system'
    } catch {
      return 'system'
    }
  })

  useEffect(() => {
    const appearance = window.matchMedia('(prefers-color-scheme: dark)')
    function applyTheme() {
      const resolved = theme === 'system' ? (appearance.matches ? 'dark' : 'light') : theme
      document.documentElement.dataset.theme = resolved
      onAppearanceChange?.(resolved)
    }
    applyTheme()
    if (theme !== 'system') return
    appearance.addEventListener('change', applyTheme)
    return () => appearance.removeEventListener('change', applyTheme)
  }, [theme, onAppearanceChange])

  function changeTheme(value: Theme) {
    setTheme(value)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, value)
    } catch {
      // The choice still applies until the page reloads.
    }
  }

  return { theme, changeTheme }
}
