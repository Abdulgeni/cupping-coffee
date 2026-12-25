import Image, { type StaticImageData } from 'next/image';
import type { ReactNode } from 'react';
import { Brand } from './brand';
import { SignOut } from './sign-out';
import { CurveWide } from './split';

type Props = {
  photo: StaticImageData;
  focus?: string;
  title: string;
  lead?: string;
  /** Links that sit before "Sign out". */
  children?: ReactNode;
};

export function PhotoHeader({ photo, focus = '50% 68%', title, lead, children }: Props) {
  return (
    <header className="photo-top">
      <Image
        src={photo}
        alt=""
        fill
        priority
        sizes="100vw"
        quality={85}
        placeholder="blur"
        style={{ objectPosition: focus }}
      />
      <div className="photo-top-words">
        <nav>
          <Brand />
          {children}
          <SignOut />
        </nav>
        <h1>{title}</h1>
        {lead && <p>{lead}</p>}
      </div>
      <CurveWide />
    </header>
  );
}
