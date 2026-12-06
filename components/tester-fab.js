'use client';
import { useEffect, useRef, useState } from 'react';
import { FlaskConical } from 'lucide-react';

// v2: the default moved from mid-right (it covered the book counts) to the bottom-right corner.
const POSITION_KEY = 'liquid-bookshelf:tester-button-v2';
const SIZE = 52;
const EDGE = 12;

// Tester accounts (and the owner): a round button that opens Tester tools. Drag it anywhere; it
// stays where you leave it (remembered in this browser, as a share of the screen so it survives
// rotating the phone). A tap without dragging opens the tools.
export function TesterFab({ onOpen, label }) {
  const [position, setPosition] = useState(null);
  const drag = useRef(null);
  const button = useRef(null);

  useEffect(() => {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(POSITION_KEY) || 'null'); } catch { /* Default corner. */ }
    setPosition(saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) ? saved : { x: 1, y: 0.86 });
  }, []);

  // Keep it on screen when the window changes size (the saved share stays the same).
  useEffect(() => {
    const refresh = () => setPosition((current) => (current ? { ...current } : current));
    window.addEventListener('resize', refresh);
    return () => window.removeEventListener('resize', refresh);
  }, []);

  const place = (fraction) => {
    const width = window.innerWidth - SIZE - EDGE * 2;
    const height = window.innerHeight - SIZE - EDGE * 2;
    return { left: EDGE + Math.max(0, Math.min(1, fraction.x)) * width, top: EDGE + Math.max(0, Math.min(1, fraction.y)) * height };
  };
  const toFraction = (left, top) => ({
    x: (left - EDGE) / Math.max(1, window.innerWidth - SIZE - EDGE * 2),
    y: (top - EDGE) / Math.max(1, window.innerHeight - SIZE - EDGE * 2),
  });

  function down(event) {
    const rect = button.current.getBoundingClientRect();
    drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top, moved: false };
    button.current.setPointerCapture(event.pointerId);
  }
  function move(event) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    if (!state.moved && Math.hypot(event.clientX - state.startX, event.clientY - state.startY) < 6) return;
    state.moved = true;
    setPosition(toFraction(event.clientX - state.offsetX, event.clientY - state.offsetY));
  }
  function up(event) {
    const state = drag.current;
    drag.current = null;
    if (!state || state.id !== event.pointerId) return;
    if (!state.moved) { onOpen(); return; }
    setPosition((current) => {
      const clamped = { x: Math.max(0, Math.min(1, current.x)), y: Math.max(0, Math.min(1, current.y)) };
      try { localStorage.setItem(POSITION_KEY, JSON.stringify(clamped)); } catch { /* Not remembered. */ }
      return clamped;
    });
  }

  if (!position) return null;
  const { left, top } = typeof window === 'undefined' ? { left: 0, top: 0 } : place(position);
  return (
    <button
      ref={button}
      type="button"
      className="tester-fab"
      style={{ left, top }}
      aria-label={label}
      title={label}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => { drag.current = null; }}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(); } }}
    >
      <FlaskConical size={22} />
    </button>
  );
}
