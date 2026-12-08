/* A hover and focus tooltip for Marketing's feedback: the criteria's
   definitions and levels, and a joke's full text under its title.

   The tip is drawn in a portal at a fixed position, so a scrolling list
   (the feedback card's) can never clip it. It opens on pointer hover and on
   keyboard focus, and closes on leave, blur, Escape or any scroll. Its content
   is also kept in a hidden element the trigger points at (aria-describedby),
   so a screen reader reads it without the pop-up, and static renders carry it.

   Imports nothing from the components barrel (the barrel pulls in context). */
import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const GAP = 6;
const MARGIN = 8;

export const HoverTip: React.FC<{
  tip: React.ReactNode;
  children: React.ReactNode;
  /** The trigger element; a span by default. */
  as?: 'span' | 'div' | 'li';
  className?: string;
  style?: React.CSSProperties;
  /** Max width of the tip in px. */
  width?: number;
}> = ({ tip, children, as = 'span', className, style, width = 300 }) => {
  const id = useId();
  const triggerRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const t = triggerRef.current;
    const box = tipRef.current;
    if (!t || !box) return;
    const r = t.getBoundingClientRect();
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const vw = window.innerWidth;
    const above = r.top - GAP - h;
    const top = above >= MARGIN ? above : r.bottom + GAP;
    const left = Math.min(Math.max(MARGIN, r.left + r.width / 2 - w / 2), vw - w - MARGIN);
    setPos({ top, left });
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('scroll', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const Tag = as as React.ElementType;
  return (
    <Tag
      ref={triggerRef}
      tabIndex={0}
      aria-describedby={id}
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      className={className}
      style={style}
    >
      {children}
      <span id={id} hidden>{tip}</span>
      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={tipRef}
          role="tooltip"
          className="pointer-events-none fixed z-[200] px-3 py-2 text-[12.5px] leading-snug shadow-lg"
          style={{
            top: pos?.top ?? -9999,
            left: pos?.left ?? -9999,
            maxWidth: width,
            borderRadius: 'var(--r-md)',
            background: 'var(--ink)',
            color: '#fff',
          }}
        >
          {tip}
        </div>,
        document.body,
      )}
    </Tag>
  );
};

export default HoverTip;
