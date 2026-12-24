import Image, { type StaticImageData } from 'next/image';
import type { ReactNode } from 'react';
import { Brand } from './brand';

type Props = {
  photo: StaticImageData;
  alt: string;
  theme: 'dark' | 'light';
  focus?: string;
  children: ReactNode;
};

/** Words on one side, a photo on the other, and the gold curve between them. */
export function Split({ photo, alt, theme, focus = '50% 50%', children }: Props) {
  return (
    <main className={`split ${theme}`}>
      <div className="split-words">
        <Brand dark={theme === 'light'} />
        <div className="split-body">{children}</div>
      </div>
      <div className="split-photo">
        <Image
          src={photo}
          alt={alt}
          fill
          priority
          quality={85}
          sizes="(max-width: 860px) 100vw, 50vw"
          placeholder="blur"
          style={{ objectPosition: focus }}
        />
        <svg
          className="curve-tall"
          viewBox="0 0 160 800"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0 0H150C130 240 20 420 12 800H0Z" className="curve-ground" />
          <path
            d="M150 0H160C142 240 32 420 20 800H10C18 420 128 240 150 0Z"
            className="curve-gold"
          />
        </svg>
        <CurveWide />
      </div>
    </main>
  );
}

export function CurveWide() {
  return (
    <svg className="curve-wide" viewBox="0 0 390 76" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 60C130 74 210 18 390 6V77H0Z" className="curve-ground" />
      <path d="M0 56C130 70 208 10 390 0V7C212 20 132 76 0 61Z" className="curve-gold" />
    </svg>
  );
}
