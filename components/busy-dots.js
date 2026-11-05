"use client";
import { useDelayed } from '@/lib/ui/use-delayed';

// A button's label, or three pulsing dots while it works. The dots appear only after a
// second, so quick saves never flicker; the button keeps its size either way.
export function BusyLabel({ busy, label, busyLabel, children }) {
  const showDots = useDelayed(Boolean(busy));
  if (!showDots) return children ?? label;
  return <span className="busy-dots" role="status" aria-label={busyLabel || label}>
    <span className="busy-dots-label" aria-hidden="true">{children ?? label}</span>
    <span className="busy-dots-row" aria-hidden="true"><i /><i /><i /></span>
  </span>;
}
