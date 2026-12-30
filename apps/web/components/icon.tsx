/** One line of the same width everywhere, so the menu reads as one set. */
const DRAWINGS = {
  home: 'M4 11.5 12 5l8 6.5M6.5 10v9h11v-9M10 19v-5h4v5',
  sessions:
    'M3.5 11h13a6.5 6.5 0 0 1-13 0ZM6 19.5h8M16 13.5h1.6a2.4 2.4 0 0 0 0-4.8H16M8 7.5c-1-1.2 1-2 0-3.5M12 7.5c-1-1.2 1-2 0-3.5',
  lots: 'M17.8 5.8c3 3 2.2 7.8-1 11s-8 4-11 1-2.2-7.8 1-11 8-4 11-1ZM17.8 5.8c-.6 3.8-2.9 4.6-5.6 5.8s-5.4 2.4-6.4 6.2',
  panel: 'M4 6.5h16M4 12h16M4 17.5h16M9 4.5v4M15 10v4M11 15.5v4',
  team: 'M9 11.5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5ZM3 19.5c.4-3.5 2.7-5.3 6-5.3s5.6 1.8 6 5.3M15.5 5.3a3.2 3.2 0 0 1 0 6M17.5 14.6c2 .7 3.2 2.3 3.5 4.9',
  account:
    'M12 12a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5ZM4.5 19.5c.6-3.6 3.4-5.5 7.5-5.5s6.9 1.9 7.5 5.5',
  standards:
    'M5 5.5c2.7-.8 5-.5 7 1 2-1.5 4.3-1.8 7-1v13c-2.7-.8-5-.5-7 1-2-1.5-4.3-1.8-7-1ZM12 6.5v13',
  more: 'M5 7h14M5 12h14M5 17h14',
  score: 'M4.5 19.5l1-4L16 5l3 3L8.5 18.5ZM14 7l3 3',
  ask: 'M8 11V8a4 4 0 0 1 7.7-1.5M6 11h12v8.5H6ZM12 14.5v2',
  swap: 'M4 8.5h14M14.5 5 18 8.5 14.5 12M20 15.5H6M9.5 12 6 15.5 9.5 19',
  reveal:
    'M2.5 12c2.3-4 5.5-6 9.5-6s7.2 2 9.5 6c-2.3 4-5.5 6-9.5 6s-7.2-2-9.5-6ZM12 14.7a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4Z',
  decide:
    'M9 13.5 7.5 9.3a3 3 0 1 1 5.6-1.5c0 1.5-1 2.3-1.1 5.7M12 13.5h3.5c1.6 0 2.5 1 2.5 2.5v1H6v-1c0-1.5.9-2.5 2.5-2.5H12ZM6 20h12',
  overview: 'M4.5 4.5h6.5V11H4.5ZM13 4.5h6.5V11H13ZM4.5 13H11v6.5H4.5ZM13 13h6.5v6.5H13Z',
  flame:
    'M12.5 3.5c.5 3-1.5 4.2-3 6.1-1.4 1.7-3 3-3 5.8a5.5 5.5 0 0 0 11 0c0-2.2-1.1-3.6-2.2-4.9-.1 1.6-.8 2.5-1.8 2.7.9-3.3.4-6.8-1-9.7Z',
  medal: 'M12 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM8.5 13.5 7 20.5l5-2.5 5 2.5-1.5-7',
  check: 'M5.5 12.5l4 4 9-9.5',
  forward: 'M9 5.5l6.5 6.5L9 18.5',
  back: 'M15 5.5 8.5 12l6.5 6.5',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5l5 5',
  save: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14',
  plus: 'M12 5v14M5 12h14',
  out: 'M13.5 5H6v14h7.5M10.5 12H20M16.5 8.5 20 12l-3.5 3.5',
} as const;
export type IconName = keyof typeof DRAWINGS;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={DRAWINGS[name]} />
    </svg>
  );
}
