/** The width each block really gets: short ones have a minimum, taken from the long ones. Many blocks sit closer and thinner, so they still fit. */
export function blockWidths(minutes: number[], width: number) {
  const gap = minutes.length * 12 > width ? 1 : 3;
  const room = Math.max(0, width - minutes.length * gap);
  const min = Math.min(9, room / minutes.length);
  let share = 0;
  let small = new Set<number>();
  for (;;) {
    const rest = minutes.reduce((n, m, i) => n + (small.has(i) ? 0 : m), 0);
    share = rest ? (room - small.size * min) / rest : 0;
    const next = new Set(minutes.flatMap((m, i) => (small.has(i) || m * share < min ? [i] : [])));
    if (next.size === small.size) break;
    small = next;
  }
  return { gap, min, widths: minutes.map((m, i) => (small.has(i) ? min : m * share)) };
}
