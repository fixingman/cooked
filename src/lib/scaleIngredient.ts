// Unknown yields and invalid serving overrides keep the original quantities.
export function getServingScale(baseServings: number, servings: number): number {
  if (!Number.isFinite(baseServings) || baseServings <= 0 ||
      !Number.isFinite(servings) || servings <= 0) return 1;

  const scale = servings / baseServings;
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

export function scaleQuantity(quantity: number, scale: number): string {
  const scaled = quantity * scale;
  if (scaled === 0) return "";
  if (scaled === Math.floor(scaled)) return String(scaled);

  const fractions: [number, string][] = [
    [1 / 8, "⅛"], [1 / 4, "¼"], [1 / 3, "⅓"],
    [3 / 8, "⅜"], [1 / 2, "½"], [5 / 8, "⅝"],
    [2 / 3, "⅔"], [3 / 4, "¾"], [7 / 8, "⅞"],
  ];

  // Values within a hair of a whole number read as that number ("1.0 lb" → "1").
  const nearest = Math.round(scaled);
  if (Math.abs(scaled - nearest) <= 0.06 && nearest > 0) return String(nearest);

  const whole = Math.floor(scaled);
  const decimal = scaled - whole;
  let bestFraction = "";
  let bestDiff = Infinity;

  for (const [val, sym] of fractions) {
    const diff = Math.abs(decimal - val);
    if (diff < bestDiff) { bestDiff = diff; bestFraction = sym; }
  }

  if (bestDiff > 0.06) return scaled.toFixed(1);
  return whole > 0 ? `${whole}${bestFraction}` : bestFraction;
}
