// Quanto vale no trade um item com os mods do alvo (para saber se o craft dá lucro).
import { baseQuery, fetchListings, findStat, search, stats, tradeUrl } from "./trade.mjs";
import { game } from "./gamedata.mjs";

const median = (a) => (a.length ? a[Math.floor((a.length - 1) / 2)] : null);

export async function marketPrice({ league, base, mods = [], exactBase = false, ilvl = 0 }, eco) {
  if (!game().bases[base]) throw Object.assign(new Error("Base desconhecida."), { status: 400 });
  const item = { rarity: "RARE", base, explicits: [] };
  const idx = await stats();
  const filters = [];
  const unmatched = [];
  for (const m of mods.slice(0, 6)) {
    const lines = String(m.text ?? "").split("\n").filter(Boolean);
    lines.forEach((line, i) => {
      const id = findStat(idx, line, "explicit", item);
      if (!id) return unmatched.push(line);
      const min = Number(m.min?.[i]);
      if (!filters.some((f) => f.id === id)) filters.push({ id, value: Number.isFinite(min) ? { min } : {} });
    });
  }
  if (!filters.length) throw Object.assign(new Error("Nenhum mod do alvo foi reconhecido no trade."), { status: 400 });
  const q = baseQuery({ status: "securable", item, exactBase });
  q.stats = [{ type: "and", filters }];
  q.filters.misc_filters = { filters: { corrupted: { option: "false" } } };
  if (ilvl) q.filters.type_filters.filters.ilvl = { min: ilvl };
  const r = await search(league, { query: q, sort: { price: "asc" } });
  const listings = r.result?.length ? await fetchListings(r.id, r.result.slice(0, 10)) : [];
  const toEx = (p) => {
    if (!p) return null;
    const name = eco.ids?.[p.currency] ?? { exalted: "Exalted Orb", divine: "Divine Orb", chaos: "Chaos Orb" }[p.currency];
    const v = name ? eco.items[name]?.ex : null;
    return v ? p.amount * v : null;
  };
  const prices = listings.map((l) => toEx(l.price)).filter((v) => v > 0).sort((a, b) => a - b);
  // o mais barato costuma ser erro de preço ou isca: usa o meio das cinco ofertas mais baixas
  const low = prices.slice(0, 5);
  return { total: r.total ?? 0, url: tradeUrl(league, r.id), unmatched, prices, cheapest: prices[0] ?? null, value: median(low), sample: low.length, at: new Date().toISOString() };
}
