/* A hover, tap and focus tooltip for Marketing's feedback: the criteria's
   definitions and levels, and a joke's full text under its title.

   The tip is drawn in a portal at a fixed position, so a scrolling list
   (the feedback card's) can never clip it.
   - Mouse: opens on hover, closes on leave.
   - Touch and pen: a tap opens it, another tap on the same trigger closes it,
     and a tap anywhere else closes it. Hover is mouse-only: a finger's pointer
     "leaves" as soon as it lifts, which would close the tip the tap opened.
   - Keyboard: opens on focus (when `focusable`), closes on blur or Escape.
   Any scroll closes it, and only one tip is open at a time. Its content is
   also kept in a hidden element the trigger points at (aria-describedby), so a
   screen reader reads it without the pop-up, and static renders carry it.

   Imports nothing from the components barrel (the barrel pulls in context). */
import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const GAP = 6;
const MARGIN = 8;

/** Closes the tip that is open now, so opening another one replaces it. */
let closeCurrent: (() => void) | null = null;

export const HoverTip: React.FC<{
  tip: React.ReactNode;
  children: React.ReactNode;
  /** The trigger element; a span by default. */
  as?: 'span' | 'div' | 'li';
  className?: string;
  style?: React.CSSProperties;
  /** Max width of the tip in px (narrowed to fit a small screen). */
  width?: number;
  /** A keyboard tab stop (default). Off for repeated items whose tip is also
      reachable elsewhere, so a long list does not cost hundreds of tab stops. */
  focusable?: boolean;
}> = ({ tip, children, as = 'span', className, style, width = 300, focusable = true }) => {
  const id = useId();
  const triggerRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const lastPointer = useRef<string>('mouse');
  /** When the last pointer press began: a focus right after it came from that press, not the keyboard. */
  const pressedAt = useRef(0);
  const [open, setOpenState] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; maxWidth: number } | null>(null);

  const close = React.useCallback(() => setOpenState(false), []);
  const setOpen = React.useCallback((next: boolean) => {
    if (next) {
      if (closeCurrent && closeCurrent !== close) closeCurrent();
      closeCurrent = close;
    } else if (closeCurrent === close) {
      closeCurrent = null;
    }
    setOpenState(next);
  }, [close]);

  // Place the tip above the trigger (below when there is no room), inside the
  // viewport. Runs on every render while open, so a row that moves (a poll adds
  // a joke above it) carries its tip along; it only sets state when the place changed.
  useLayoutEffect(() => {
    if (!open) { if (pos) setPos(null); return; }
    const t = triggerRef.current;
    const box = tipRef.current;
    if (!t || !box) return;
    const r = t.getBoundingClientRect();
    const vw = window.innerWidth;
    const maxWidth = Math.max(120, Math.min(width, vw - 2 * MARGIN));
    const w = Math.min(box.offsetWidth, maxWidth);
    const h = box.offsetHeight;
    const above = r.top - GAP - h;
    const top = above >= MARGIN ? above : r.bottom + GAP;
    const left = Math.max(MARGIN, Math.min(r.left + r.width / 2 - w / 2, vw - w - MARGIN));
    if (!pos || pos.top !== top || pos.left !== left || pos.maxWidth !== maxWidth) setPos({ top, left, maxWidth });
  });

  React.useEffect(() => {
    if (!open) return;
    const onScroll = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    // A tap or click outside the trigger closes it (iOS does not blur on such a tap).
    const onDown = (e: PointerEvent) => {
      const t = triggerRef.current;
      if (t && e.target instanceof Node && !t.contains(e.target)) setOpen(false);
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [open, setOpen]);

  // An unmounted trigger must not stay registered as the open tip.
  React.useEffect(() => () => { if (closeCurrent === close) closeCurrent = null; }, [close]);

  const Tag = as as React.ElementType;
  return (
    <Tag
      ref={triggerRef}
      tabIndex={focusable ? 0 : undefined}
      aria-describedby={id}
      onPointerDown={(e: React.PointerEvent) => { lastPointer.current = e.pointerType; pressedAt.current = Date.now(); }}
      onPointerEnter={(e: React.PointerEvent) => { if (e.pointerType === 'mouse') setOpen(true); }}
      onPointerLeave={(e: React.PointerEvent) => { if (e.pointerType === 'mouse') setOpen(false); }}
      onClick={() => setOpen(lastPointer.current === 'mouse' ? true : !open)}
      // Keyboard focus opens it; a press's own focus is left to the click, which toggles on touch.
      onFocus={() => { if (focusable && Date.now() - pressedAt.current > 600) setOpen(true); }}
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
            maxWidth: pos?.maxWidth ?? width,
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
