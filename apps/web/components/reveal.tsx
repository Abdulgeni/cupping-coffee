'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import splash from '@/photos/splash.jpg';

type Props = { total: number; form: string; onNew: () => void; onClose: () => void };

export function Reveal({ total, form, onNew, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} className="reveal" aria-labelledby="reveal-score" onClose={onClose}>
      <div className="reveal-photo">
        <Image src={splash} alt="" fill sizes="(max-width: 860px) 100vw, 480px" quality={85} />
      </div>
      <div className="reveal-words">
        <p>Final score</p>
        <h2 id="reveal-score">{total.toFixed(2)}</h2>
        <p>{form}, confirmed by the server</p>
        <button type="button" className="button" onClick={onNew}>
          Score another coffee
        </button>
        <button type="button" className="link" onClick={() => dialog.current?.close()}>
          Back to this sheet
        </button>
      </div>
    </dialog>
  );
}
