import Link from 'next/link';

const DOWNLOAD =
  'https://github.com/Abdulgeni/cupping-coffee/releases/latest/download/addis-exporter.apk';

/** The Android app from the newest release, and what the lab keeps about people. */
export function GetApp() {
  return (
    <p className="get-app">
      <a href={DOWNLOAD}>Get the Android app</a>
      <Link href="/privacy">Privacy</Link>
    </p>
  );
}
