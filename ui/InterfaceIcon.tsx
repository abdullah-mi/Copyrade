import type { ReactNode } from 'react'

const paths = {
  picture: <><rect x="3" y="4" width="18" height="16" rx="1.5" /><circle cx="9" cy="9" r="1.5" /><path d="m4 17 5-4 3 2 4-5 5 6" /></>,
  text: <path d="M5 3h10l4 4v14H5zM14 3v5h5M8 12h8m-8 4h6" />,
  copy: <><rect x="8" y="8" width="12" height="13" rx="1" /><path d="M5 16H3V3h12v2" /></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  receive: <path d="M12 3v11m-4-4 4 4 4-4M5 15v5h14v-5" />,
  external: <path d="M14 4h6v6m0-6-9 9m-1-8H4v15h15v-6" />,
  chevron: <path d="m6 9 6 6 6-6" />,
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
  phone: <>
    <rect x="6" y="2" width="12" height="20" rx="2" />
    <path d="M10 5h4m-3 14h2" />
  </>,
  folder: <path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" />,
  clipboard: <g strokeWidth="1.4" strokeLinejoin="miter">
    <path d="M7.75 4H4.5v16H10M13.75 4H17v4M7.75 3h6v3h-6z" />
    <path d="M12 10h6l3 3v9h-9zM18 10v3h3M14 15.5h5M14 18.5h5" />
  </g>,
  erase: <path d="m4 14 9-9a2 2 0 0 1 2.8 0l4.2 4.2a2 2 0 0 1 0 2.8L12 20H8l-4-3.2a2 2 0 0 1 0-2.8Zm3.8-3.8 7 7M12 20h8" />,
  refresh: <path d="M20 4v6h-6m6 0a8.25 8.25 0 1 0-1.1 6.5" />,
  signOut: <path d="M11 4H4v16h7M9 12h12m-4-4 4 4-4 4" />,
  disconnect: <path d="M13 15H3V4h17v8M10 15v4m-4 0h7m3-4 5 5m0-5-5 5" />,
  connect: <path d="M13 15H3V4h17v8M10 15v4m-4 0h7m3-2 2 2 4-4" />,
  edit: <path d="m5 13 10-10 3 3L8 16l-4 1 1-4Zm8-8 3 3M4 21h16" />,
  check: <path d="m5 12 5 5L20 6" />,
  trash: <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7" />,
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
