// Faixa de valor aceita na busca de preço. A tela mostra e o servidor filtra com a mesma conta.
/** De quanto a quanto a busca aceita num mod. range 0 = só um mínimo; 20 = de 20% abaixo a 20% acima do seu valor. */
export function bounds(r, range, pct = 0.9) {
  const v = Math.abs(r.value);
  if (r.exact || r.tier || r.ilvl) return { lo: r.value };
  if (!range) return { lo: v <= 5 ? v : Math.floor(v * pct) };
  // arredonda pra fora, senão um mod de valor baixo só acharia o próprio valor
  const k = Number.isInteger(v) ? 1 : 10, f = (x) => Number(x.toFixed(6));
  return { lo: Math.max(k > 1 ? 0.1 : 1, Math.floor(f(v * (1 - range / 100) * k)) / k), hi: Math.ceil(f(v * (1 + range / 100) * k)) / k };
}
export const RANGES = [0, 10, 20, 30, 50];
