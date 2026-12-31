import Image, { type StaticImageData } from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from './icon';
import { CurveWide } from './split';

type Props = {
  photo: StaticImageData;
  focus?: string;
  title: string;
  lead?: string;
  /** The page that this one belongs to. */
  back?: { href: string; name: string };
  /** The photo is one cup in the dark. It stands whole beside the words. */
  isCup?: boolean;
  /** What somebody can do on this page. */
  children?: ReactNode;
};

/** The name of the page and what to do on it, with a slice of a photo behind. */
export function PageTop({ photo, focus = '50% 60%', title, lead, back, isCup, children }: Props) {
  return (
    <header className="page-top" data-cup={isCup}>
      <div className="page-photo">
        <Image
          src={photo}
          alt=""
          fill
          priority
          sizes={isCup ? '520px' : '(max-width: 900px) 100vw, 60vw'}
          quality={85}
          placeholder="blur"
          style={{ objectPosition: focus }}
        />
      </div>
      <div className="page-words">
        {back && (
          <Link href={back.href} className="page-back">
            <Icon name="back" size={18} />
            {back.name}
          </Link>
        )}
        <h1>{title}</h1>
        {lead && <p>{lead}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
      <CurveWide />
    </header>
  );
}
