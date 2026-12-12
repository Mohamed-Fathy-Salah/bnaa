/** 24×24 line icons drawn with the current text colour. */
const PATHS = {
  flats: 'M3 10.5 12 3l9 7.5M5 9v12h14V9M10 21v-6h4v6',
  materials: 'M3 7h8v5H3zM13 7h8v5h-8zM8 12h8v5H8zM3 17h4M17 17h4M3 12v5M21 12v5',
  steps: 'M10 6h11M10 12h11M10 18h11M4 5l1.5-1V8M3.5 11.5a1.3 1.3 0 0 1 2.5.5c0 1-2.5 2-2.5 3H6M3.5 17h2a1 1 0 0 1 0 2h-1m0 0h1a1 1 0 0 1 0 2h-2',
  categories: 'M3 3h8l10 10-8 8L3 11zM7.5 7.5h.01',
  settings: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
  plan: 'M3 3h18v18H3zM3 12h8V3M11 16v5M15 12h6M15 12V9',
  receipt: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h3',
  report: 'M6 2h9l5 5v15H6zM14 2v6h6M9 13h7M9 17h7',
  download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  upload: 'M12 15V3M7 8l5-5 5 5M4 21h16',
  paste: 'M9 3h6v3H9zM9 4.5H6V21h12V4.5h-3',
  swap: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  parallel: 'M3 8h14M3 16h14M14 5l3 3-3 3M14 13l3 3-3 3',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  plus: 'M12 5v14M5 12h14',
} as const;

export type IconName = keyof typeof PATHS;

export default function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
