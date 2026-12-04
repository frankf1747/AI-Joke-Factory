/* The sold-joke balloon on both student screens (services/saleCelebration.ts
   has the rules). When the team's sales rise, a balloon floats up in the
   corner saying "Congratulations, you sold a joke!" with a short chime, and
   pops after a few seconds. The chime can be turned off from the balloon and
   the choice is kept in this browser. With reduced motion the balloon simply
   appears and goes, with no float or pop. */
import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import {
  BALLOON_MS, INITIAL_SALE_WATCH, POP_MS, celebrationText, nextSaleWatch, readSaleSound, writeSaleSound, type SaleWatch,
} from '../services/saleCelebration';

let audio: AudioContext | null = null;

/** One reused audio context; null where the browser has none. */
function audioContext(): AudioContext | null {
  if (audio) return audio;
  const Ctor = typeof window !== 'undefined'
    ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
    : undefined;
  if (!Ctor) return null;
  try {
    audio = new Ctor();
  } catch {
    return null;
  }
  return audio;
}

/** A tone with a quick attack and a soft decay. */
function tone(ctx: AudioContext, freq: number, start: number, length: number, peak: number, type: OscillatorType = 'sine'): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

/** A rising two-note chime when the balloon appears. */
function playChime(): void {
  const ctx = audioContext();
  if (!ctx) return;
  try {
    void ctx.resume?.();
    const t = ctx.currentTime;
    tone(ctx, 784, t, 0.18, 0.12);         // G5
    tone(ctx, 1175, t + 0.11, 0.32, 0.12); // D6
  } catch {
    /* no sound is fine */
  }
}

/** A short, falling blip when it pops. */
function playPop(): void {
  const ctx = audioContext();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(900, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    gain.gain.setValueAtTime(0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  } catch {
    /* no sound is fine */
  }
}

type Phase = 'float' | 'pop';

interface Shown { id: number; sold: number; phase: Phase }

export const SaleCelebration: React.FC<{
  /** The round number; a new round starts counting again. */
  round: number | null;
  /** The team's sales so far (the team summary's total_sales); null before it is read. */
  totalSales: number | null | undefined;
}> = ({ round, totalSales }) => {
  const watch = useRef<SaleWatch>(INITIAL_SALE_WATCH);
  const [shown, setShown] = useState<Shown | null>(null);
  const [sound, setSound] = useState(readSaleSound);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  useEffect(() => {
    const step = nextSaleWatch(watch.current, { round, sales: totalSales }, Date.now());
    watch.current = step.state;
    if (step.celebrate <= 0) return;
    const id = Date.now();
    setShown({ id, sold: step.celebrate, phase: 'float' });
    if (soundRef.current) playChime();
  }, [round, totalSales]);

  useEffect(() => {
    if (!shown) return;
    if (shown.phase === 'float') {
      const t = setTimeout(() => {
        setShown(s => (s && s.id === shown.id ? { ...s, phase: 'pop' } : s));
        if (soundRef.current) playPop();
      }, BALLOON_MS);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setShown(s => (s && s.id === shown.id ? null : s)), POP_MS);
    return () => clearTimeout(t);
  }, [shown]);

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    writeSaleSound(next);
  };

  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-6 right-6 z-50">
      {shown && (
        <div key={shown.id} className={`jf-balloon flex flex-col items-center ${shown.phase === 'pop' ? 'jf-balloon-pop' : ''}`}>
          <div
            className="pointer-events-auto flex items-center gap-2 rounded-[var(--r-md)] px-3.5 py-2.5 text-[14.5px] font-semibold shadow-md"
            style={{ background: 'var(--sheet)', color: 'var(--ink)', border: '1px solid var(--rule)' }}
          >
            <span role="status">{celebrationText(shown.sold)}</span>
            <button
              type="button"
              onClick={toggleSound}
              aria-label={sound ? 'Turn the sale sound off' : 'Turn the sale sound on'}
              title={sound ? 'Sound on' : 'Sound off'}
              className="rounded p-1 text-[color:var(--ink-3)] hover:bg-[color:var(--paper-2)] hover:text-[color:var(--ink)]"
            >
              {sound ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
            </button>
          </div>
          <svg width="64" height="96" viewBox="0 0 64 96" aria-hidden="true" className="mt-1">
            <ellipse cx="32" cy="32" rx="24" ry="29" fill="var(--gold)" />
            <ellipse cx="23" cy="21" rx="6" ry="9" fill="#fff" opacity="0.35" />
            <path d="M28 60 L32 66 L36 60 Z" fill="var(--gold-2)" />
            <path d="M32 66 C 26 74, 38 80, 32 94" fill="none" stroke="var(--ink-3)" strokeWidth="1.2" />
          </svg>
        </div>
      )}
    </div>
  );
};

export default SaleCelebration;
