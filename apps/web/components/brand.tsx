import Link from 'next/link';

/** `isPlain` is for people without an account, who have no start page to go to. */
export function Brand({ dark = false, isPlain = false }: { dark?: boolean; isPlain?: boolean }) {
  const mark = (
    <>
      <svg viewBox="0 0 100 100" width="48" height="48" aria-hidden="true">
        <defs>
          <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f8e2b4" />
            <stop offset=".5" stopColor="#dda95e" />
            <stop offset="1" stopColor="#a8692a" />
          </linearGradient>
        </defs>
        <g fill={dark ? 'currentColor' : 'url(#gold)'}>
          <path d="M52 2C50 24 40 46 17 62C31 60 51 42 52 2Z" />
          <path d="M52 2C48 30 58 52 85 62C64 60 41 38 52 2Z" />
          <path d="M33 47C42 40 53 52 65 45C57 57 45 46 33 47Z" />
          <path
            d="M6 67H94C92 84 78 95 63 97H37C22 95 8 84 6 67ZM13 71C16 82 25 90 37 93C27 87 21 79 19 71Z"
            fillRule="evenodd"
          />
        </g>
      </svg>
      Addis Exporter
    </>
  );
  return isPlain ? (
    <span className="brand" data-dark={dark}>
      {mark}
    </span>
  ) : (
    <Link href="/" className="brand" data-dark={dark}>
      {mark}
    </Link>
  );
}
