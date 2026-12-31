import { cupOf } from '@addis/brand';
import Image from 'next/image';

type Props = { seed: number; pixels: number; className?: string };

/** A real cup of coffee, seen from above. The same coffee always gets the same cup. */
export function Bowl({ seed, pixels, className = '' }: Props) {
  const { photo, turn } = cupOf(seed);
  return (
    <div aria-hidden="true" className={`bowl ${className}`}>
      <Image
        src={`/cups/${photo}${pixels > 200 ? '' : '-small'}.webp`}
        alt=""
        width={pixels}
        height={pixels}
        unoptimized
        style={{ rotate: `${turn}deg` }}
      />
    </div>
  );
}
