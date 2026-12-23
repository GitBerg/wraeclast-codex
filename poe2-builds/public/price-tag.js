// Texto das etiquetas de preço na tela do jogo.
export const UNITS = { exalted: ["Exalted", "ex", "CurrencyAddModToRare.webp"], divine: ["Divine", "div", "CurrencyModValues.webp"], chaos: ["Chaos", "chaos", "CurrencyRerollRare.webp"] };
const f = (v, d) => v.toLocaleString("pt-BR", { maximumFractionDigits: d });
/** Valor curto, que cabe embaixo de um item. */
export const brief = (v) => (v >= 1e6 ? `${f(v / 1e6, 1)}M` : v >= 9950 ? `${f(v / 1e3, 0)}k` : v >= 999.5 ? `${f(v / 1e3, 1)}k` : v >= 9.95 ? f(v, 0) : v >= 0.95 ? f(v, 1) : v >= 0.01 ? f(v, 2) : "<0,01");
const rank = (x) => (/^Greater /.test(x.name) ? 1 : /^Perfect /.test(x.name) ? 2 : 0);
/** Com o numeral lido na tela (0, 2 ou 3 barras), sobra só a versão certa da moeda. */
export function byMarks(items, marks) {
  const want = { 0: 0, 2: 1, 3: 2 }[marks];
  const one = want === undefined ? [] : items.filter((x) => rank(x) === want);
  return one.length === 1 ? one : items;
}
export const hasTiers = (items) => items.length === 3 && [1, 2].every((k) => items.some((x) => rank(x) === k));
/** Itens que podem ser este desenho: um preço, dois ou três lado a lado (normal, Greater e Perfect), ou de X a Y. */
export function tagOf(items, rate) {
  const v = items.map((x) => x.ex / rate).sort((a, b) => a - b), lo = v[0], hi = v.at(-1);
  if (v.length === 1 || hi / lo < 1.15) return { text: [brief(lo)], multi: false, top: items.at(-1).ex };
  const tiers = v.length === 3 && items.some((x) => /^Greater /.test(x.name)) && items.some((x) => /^Perfect /.test(x.name));
  return { text: tiers ? [...items].sort((a, b) => rank(a) - rank(b)).map((x) => brief(x.ex / rate)) : [`${brief(lo)}–${brief(hi)}`], multi: true, tiers, top: items.reduce((m, x) => Math.min(m, x.ex), Infinity) };
}
