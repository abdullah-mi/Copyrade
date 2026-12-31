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
  clipboard: <g strokeWidth="1.4" strokeLinejoin="miter">
    <path d="M7 4H4.5v16H10M13 4h4v4M7 3h6v3H7z" />
    <path d="M12 10h6l3 3v9h-9zM18 10v3h3M14 15.5h5M14 18.5h5" />
  </g>,
  erase: <path d="m4 14 9-9a2 2 0 0 1 2.8 0l4.2 4.2a2 2 0 0 1 0 2.8L12 20H8l-4-3.2a2 2 0 0 1 0-2.8Zm3.8-3.8 7 7M12 20h8" />,
  refresh: <path d="M20 4v5h-5m5 0a8 8 0 1 0 0 7" />,
  disconnect: <path d="M8 15l-2 2a2.8 2.8 0 0 0 4 4l3-3m3-9 2-2a2.8 2.8 0 0 0-4-4l-3 3M4 8h3m1-4v3m8 13v-3m4-1h-3" />,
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
