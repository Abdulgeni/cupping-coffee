'use client';

import { useEffect } from 'react';

/** Keeps the screen on while somebody cups, where the browser can do that. */
export function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let isGone = false;
    const hold = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (isGone) lock.release();
      } catch {
        // The battery is low. The clock still runs.
      }
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      isGone = true;
      document.removeEventListener('visibilitychange', hold);
      lock?.release();
    };
  }, []);
}

let audio: AudioContext | undefined;

/** Two soft notes. A browser stays silent until somebody has pressed something on the page. */
export function chime() {
  try {
    audio ??= new AudioContext();
    audio.resume();
    for (const [index, pitch] of [660, 880].entries()) {
      const start = audio.currentTime + index * 0.28;
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = pitch;
      volume.gain.setValueAtTime(0.0001, start);
      volume.gain.exponentialRampToValueAtTime(0.4, start + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      tone.connect(volume).connect(audio.destination);
      tone.start(start);
      tone.stop(start + 1);
    }
  } catch {
    // No sound on this device. The screen says it too.
  }
}
