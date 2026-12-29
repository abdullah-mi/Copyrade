import type { ReactNode } from 'react'

const paths = {
  settings: <path fill="currentColor" fillRule="evenodd" stroke="none"
    d="M10 2h4l.6 2.7 1.4.8 2.6-.8 2 3.5-2 1.9v1.8l2 1.9-2 3.5-2.6-.8-1.4.8L14 20h-4l-.6-2.7-1.4-.8-2.6.8-2-3.5 2-1.9v-1.8l-2-1.9 2-3.5 2.6.8 1.4-.8L10 2Zm2 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" transform="translate(0 1)" />,
  account: <g fill="currentColor" stroke="none">
    <circle cx="12" cy="7.5" r="3.6" />
    <path d="M4.5 19a7.5 7.5 0 0 1 15 0V21h-15Z" />
  </g>,
  computer: <>
    <rect x="3" y="4" width="18" height="12" rx="1" />
    <path d="M12 16v4m-4 0h8" />
  </>,
  folder: <path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" />,
  clipboard: <>
    <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
    <rect x="9" y="3" width="6" height="4" rx="1" />
  </>,
  refresh: <path d="M20 4v5h-5m5 0a8 8 0 1 0 0 7" />,
  disconnect: <path d="M12 3v9M7 5.5a8 8 0 1 0 10 0" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" /></>,
} satisfies Record<string, ReactNode>

export function InterfaceIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  )
}
