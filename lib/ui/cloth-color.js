// Muted bookcloth shades for covers drawn from the title; the same title always gets the same one.
const CLOTH_COLORS = ['#6b3434', '#2f5550', '#4a5a32', '#4d3d63', '#6e5228', '#2f4560', '#5a3a4f', '#3f5a5f'];
export function clothColor(title = '') {
  let hash = 0;
  for (const char of title) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return CLOTH_COLORS[hash % CLOTH_COLORS.length];
}
