import { THEMES, type Theme } from './useTheme'

export function AppearanceSetting({ theme, onChange, oled = false }: {
  theme: Theme
  onChange(theme: Theme): void
  oled?: boolean
}) {
  const options = oled ? [...THEMES, 'oled'] as const : THEMES
  return (
    <fieldset className="theme-setting setting-row">
      <legend className="sr-only">Appearance</legend>
      <span aria-hidden="true">Appearance</span>
      <div className="theme-options" data-selection={theme} data-oled={oled || undefined}>
        {options.map((value) => (
          <label key={value}>
            <input className="sr-only" type="radio" name="appearance" value={value}
              checked={theme === value} onChange={() => onChange(value)} />
            <span>{value === 'oled' ? 'OLED' : value[0].toUpperCase() + value.slice(1)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
