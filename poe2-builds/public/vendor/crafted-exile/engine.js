// vendor/crafted-exile/src/data.ts
var CDN = "https://cdn.poe2db.tw/image/";
var ICON_BASE = "./";
function setIconBase(b) {
  ICON_BASE = b;
}
var GameData = class {
  /** family string -> small int, and per-mod family ids (fast exclusion checks) */
  famId = /* @__PURE__ */ new Map();
  modFams = [];
  compiledCache = /* @__PURE__ */ new Map();
  raw;
  mods;
  bases;
  modById = /* @__PURE__ */ new Map();
  baseByName = /* @__PURE__ */ new Map();
  baseById = /* @__PURE__ */ new Map();
  tierCache = /* @__PURE__ */ new Map();
  weightCache = /* @__PURE__ */ new Map();
  /** where each weight comes from (see scripts/update-craft.mjs) */
  origins = /* @__PURE__ */ new Map();
  origin(pageKey, modIdx) {
    return this.origins.get(pageKey)?.get(modIdx) ?? 0;
  }
  /** unknownWeight: weight assumed for modifiers nobody has measured (measured ones mostly range 250..1000) */
  constructor(raw, unknownWeight = 500) {
    const pages = {};
    for (const [k, p] of Object.entries(raw.pages)) {
      this.origins.set(k, new Map(p.pool.map(([i, , q]) => [i, q ?? 0])));
      pages[k] = { ...p, pool: p.pool.map(([i, w, q]) => [i, q === 2 ? unknownWeight : w]) };
    }
    raw = { ...raw, pages };
    this.raw = raw;
    this.mods = raw.mods;
    this.bases = raw.bases;
    raw.mods.forEach((m, i) => {
      this.modById.set(m.id, i);
      this.modFams[i] = m.f.map((f) => {
        let id = this.famId.get(f);
        if (id === void 0) this.famId.set(f, id = this.famId.size);
        return id;
      });
    });
    raw.bases.forEach((b, i) => {
      this.baseByName.set(b.n.toLowerCase(), i);
      this.baseById.set(b.id, i);
    });
  }
  get version() {
    return this.raw.version;
  }
  page(baseIdx) {
    return this.raw.pages[this.bases[baseIdx].p];
  }
  compiled(pageKey) {
    let c = this.compiledCache.get(pageKey);
    if (c) return c;
    const pool = this.raw.pages[pageKey].pool.filter(([i]) => this.mods[i].g === "prefix" || this.mods[i].g === "suffix");
    const n = pool.length;
    c = { n, idx: new Int32Array(n), w: new Float64Array(n), lvl: new Int16Array(n), side: new Int8Array(n), fam: [], next: new Int16Array(n).fill(999) };
    pool.forEach(([i, w], k) => {
      c.idx[k] = i;
      c.w[k] = w;
      c.lvl[k] = this.mods[i].l;
      c.side[k] = this.mods[i].g === "prefix" ? 0 : 1;
      c.fam[k] = this.modFams[i];
    });
    const ladders = /* @__PURE__ */ new Map();
    pool.forEach(([i], k) => {
      const key = this.typeKey(i);
      let l = ladders.get(key);
      if (!l) ladders.set(key, l = []);
      l.push(k);
    });
    for (const l of ladders.values()) {
      l.sort((a, z) => c.lvl[a] - c.lvl[z]);
      l.forEach((k, p) => {
        if (p + 1 < l.length) c.next[k] = c.lvl[l[p + 1]];
      });
    }
    this.compiledCache.set(pageKey, c);
    return c;
  }
  /** same modifier type (all its tiers share this key) */
  typeKey(i) {
    const m = this.mods[i];
    return m.g + "|" + m.f.join(",") + "|" + this.norm(i);
  }
  normCache = [];
  /** mod text with every number replaced by '#': "35% increased Movement Speed" and "10% increased..." are tiers of the same modifier */
  norm(i) {
    return this.normCache[i] ??= this.mods[i].t.replace(/\{\d+\}|\d+(?:\.\d+)?/g, "#").replace(/#-#/g, "#");
  }
  icon(name) {
    const p = this.raw.icons[name];
    if (!p) return void 0;
    return p.startsWith("icons/") ? ICON_BASE + p : CDN + p;
  }
  baseIcon(baseIdx) {
    const ic = this.bases[baseIdx].ic;
    return ic ? CDN + ic + ".webp" : void 0;
  }
  /** weight of a mod on a page (0 if it cannot roll there) */
  weight(pageKey, modIdx) {
    let m = this.weightCache.get(pageKey);
    if (!m) {
      m = /* @__PURE__ */ new Map();
      for (const [i, w] of this.raw.pages[pageKey].pool) m.set(i, w);
      this.weightCache.set(pageKey, m);
    }
    return m.get(modIdx) ?? 0;
  }
  /** Tier of a mod within its family ladder on this page (1 = best). */
  tier(pageKey, modIdx) {
    let cache2 = this.tierCache.get(pageKey);
    if (!cache2) {
      cache2 = /* @__PURE__ */ new Map();
      const page = this.raw.pages[pageKey];
      const ladders = /* @__PURE__ */ new Map();
      for (const [i] of [...page.pool, ...page.des]) {
        const m = this.mods[i];
        void m;
        const key = this.typeKey(i);
        let l = ladders.get(key);
        if (!l) ladders.set(key, l = []);
        if (!l.includes(i)) l.push(i);
      }
      for (const l of ladders.values()) {
        l.sort((a, b) => this.mods[b].l - this.mods[a].l);
        l.forEach((i, k) => cache2.set(i, { tier: k + 1, of: l.length }));
      }
      this.tierCache.set(pageKey, cache2);
    }
    return cache2.get(modIdx);
  }
  findBase(name) {
    return this.baseByName.get(name.trim().toLowerCase());
  }
};
var _cached;
function loadGameDataFromUrl(url) {
  if (!_cached) _cached = fetch(url).then((r) => r.json()).then((j) => new GameData(j));
  return _cached;
}

// vendor/crafted-exile/src/item.ts
var FORGEMARK_NAMES = ["", "Forgemark", "Greater Forgemark", "Perfect Forgemark", "Bloodmark", "Upgrading Forgemark"];
var isPlaceholder = (r) => !!r.un || !!r.fm && r.fm < 5;
function cloneItem(it) {
  return {
    ...it,
    implicits: it.implicits.map((r) => ({ ...r, v: [...r.v] })),
    mods: it.mods.map((r) => ({ ...r, v: [...r.v] })),
    enchants: it.enchants.map((r) => ({ ...r, v: [...r.v] })),
    runes: it.runes ? [...it.runes] : void 0
  };
}
var TWO_HAND = /* @__PURE__ */ new Set(["Bow", "Crossbow", "Warstaff", "Staff", "Two Hand Sword", "Two Hand Axe", "Two Hand Mace", "Talisman"]);
var NO_SOCKET = /* @__PURE__ */ new Set(["Sceptre", "TrapTool", "Quiver"]);
function maxSockets(gd, it) {
  const b = gd.bases[it.base];
  if (b.cat !== "weapon" && b.cat !== "armour") return 0;
  if (NO_SOCKET.has(b.c)) return 0;
  if (TWO_HAND.has(b.c) || b.c === "Body Armour") return 2;
  return 1;
}
function catalystMult(gd, it, r) {
  if (!it.qtype || !it.quality || r.un || r.m < 0) return 1;
  const tg = gd.mods[r.m]?.tg ?? [];
  const match = it.qtype === "defences" ? tg.some((t) => t === "defences" || t === "armour" || t === "evasion" || t === "energy_shield") : tg.includes(it.qtype);
  return match ? 1 + it.quality / 100 : 1;
}
function newItem(gd, base, ilvl, rng) {
  const b = gd.bases[base];
  return {
    base,
    ilvl,
    rarity: "normal",
    quality: 0,
    implicits: b.im.map((m) => rollValues(gd, m, rng, true)),
    mods: [],
    enchants: []
  };
}
function sideOf(gd, r) {
  if (isPlaceholder(r)) return r.side ?? 0;
  const g = gd.mods[r.m]?.g;
  return g === "prefix" ? 0 : g === "suffix" ? 1 : -1;
}
function maxAffixes(gd, it) {
  const cat = gd.bases[it.base].cat;
  if (it.rarity === "magic" || cat === "flask" || cat === "charm") return it.rarity === "normal" ? [0, 0] : [1, 1];
  if (it.rarity === "rare") return cat === "jewel" ? [2, 2] : [3, 3];
  return [0, 0];
}
function counts(gd, it) {
  let p = 0, s = 0;
  for (const r of it.mods) {
    const sd = sideOf(gd, r);
    if (sd === 0) p++;
    else if (sd === 1) s++;
  }
  return [p, s];
}
function openSides(gd, it) {
  const [mp, ms] = maxAffixes(gd, it);
  const [p, s] = counts(gd, it);
  const out = [];
  if (p < mp) out.push(0);
  if (s < ms) out.push(1);
  return out;
}
function familiesOn(gd, it) {
  const f = /* @__PURE__ */ new Set();
  for (const r of it.mods) if (r.m >= 0) for (const x of gd.mods[r.m].f) f.add(x);
  return f;
}
function tagsOn(gd, it) {
  const t = /* @__PURE__ */ new Set();
  for (const r of it.mods) if (r.m >= 0) for (const x of gd.mods[r.m].tg) t.add(x);
  return t;
}
function roundTo(v, dec) {
  const p = Math.pow(10, dec);
  return Math.round(v * p) / p;
}
function rollToken(lo, hi, dec, rng) {
  if (!rng) return hi;
  const step = Math.pow(10, -dec);
  const n = Math.round((hi - lo) / step);
  return roundTo(lo + rng.int(n + 1) * step, dec);
}
function rollValues(gd, m, rng, max = false) {
  const mod = gd.mods[m];
  return { m, v: mod.r.map(([lo, hi, dec]) => max || !rng ? hi : rollToken(lo, hi, dec, rng)) };
}
function modLines(gd, r, mult = 1) {
  if (r.un) return [r.side === 1 ? "Unrevealed Desecrated Suffix" : "Unrevealed Desecrated Prefix"];
  if (r.fm && r.fm < 5) return [`${FORGEMARK_NAMES[r.fm]} (${r.side === 1 ? "Suffix" : "Prefix"})`];
  const mod = gd.mods[r.m];
  if (!mod) return ["<unknown modifier>"];
  const vals = mult === 1 ? r.v : r.v.map((v, k) => {
    const dec = mod.r[k]?.[2] ?? 0;
    const p = Math.pow(10, dec);
    return Math.trunc(v * mult * p) / p;
  });
  return renderTemplate(mod, vals).split("\n").filter((l) => l.trim().length);
}
function renderTemplate(mod, vals) {
  return mod.t.replace(/\{(\d+)\}/g, (_, k) => {
    const v = vals[+k];
    const [lo, hi, dec] = mod.r[+k] ?? [0, 0, 0];
    const val = v ?? hi;
    return dec ? val.toFixed(dec) : String(val);
  });
}
function rangeText(mod) {
  return mod.t.replace(/\{(\d+)\}/g, (_, k) => {
    const [lo, hi] = mod.r[+k] ?? [0, 0];
    return lo === hi ? String(lo) : `(${lo}-${hi})`;
  });
}
function statValues(gd, r) {
  const out = {};
  if (r.un || r.m < 0) return out;
  const mod = gd.mods[r.m];
  if (!mod.s) return out;
  const fromToken = /* @__PURE__ */ new Map();
  mod.ts?.forEach((si, k) => si >= 0 && fromToken.set(si, k));
  mod.s.forEach(([id, slo, shi], si) => {
    let sv = shi;
    const k = fromToken.get(si);
    if (k !== void 0 && mod.r[k]) {
      const [tlo, thi] = mod.r[k];
      const v = r.v[k];
      const lo = Math.min(slo, shi), hi = Math.max(slo, shi);
      if (thi === tlo) sv = hi;
      else if (Math.abs(lo) === Math.abs(tlo) && Math.abs(hi) === Math.abs(thi)) sv = lo < 0 ? -Math.abs(v) : Math.abs(v);
      else sv = lo + (v - tlo) / (thi - tlo) * (hi - lo);
    }
    out[id] = (out[id] ?? 0) + sv;
  });
  return out;
}
function rollQuality(gd, r) {
  if (r.un || r.m < 0) return 0;
  const mod = gd.mods[r.m];
  if (!mod.r.length) return 1;
  let s = 0;
  mod.r.forEach(([lo, hi], k) => s += hi === lo ? 1 : (r.v[k] - lo) / (hi - lo));
  return s / mod.r.length;
}
var NAME_A = ["Agony", "Apocalypse", "Armageddon", "Beast", "Behemoth", "Blight", "Blood", "Bramble", "Brimstone", "Brood", "Carrion", "Cataclysm", "Chimeric", "Corpse", "Corruption", "Damnation", "Death", "Demon", "Dire", "Dragon", "Dread", "Doom", "Dusk", "Eagle", "Empyrean", "Fate", "Foe", "Gale", "Ghoul", "Gloom", "Glyph", "Golem", "Grim", "Hate", "Havoc", "Honour", "Horror", "Hypnotic", "Kraken", "Loath", "Maelstrom", "Mind", "Miracle", "Morbid", "Oblivion", "Onslaught", "Pain", "Pandemonium", "Phoenix", "Plague", "Rage", "Rapture", "Rune", "Skull", "Sol", "Soul", "Sorrow", "Spirit", "Storm", "Tempest", "Torment", "Vengeance", "Victory", "Viper", "Vortex", "Woe", "Wrath"];
var NAME_B = {
  weapon: ["Bane", "Bite", "Edge", "Fang", "Gutter", "Hunger", "Impaler", "Kiss", "Mangler", "Mar", "Razor", "Reaver", "Rend", "Roar", "Scratch", "Sever", "Slicer", "Song", "Spike", "Stinger", "Thirst", "Toll", "Wand", "Wail", "Cry", "Spire", "Branch"],
  armour: ["Carapace", "Cloak", "Coat", "Curtain", "Guardian", "Hide", "Jack", "Keep", "Mantle", "Pelt", "Shell", "Shelter", "Shroud", "Skin", "Wrap", "Grasp", "Hold", "Fist", "Paw", "Trail", "Track", "Stride", "Crown", "Visage", "Brow", "Dome", "Bastion", "Ward", "Tower"],
  jewellery: ["Band", "Circle", "Coil", "Eye", "Finger", "Grasp", "Hold", "Knot", "Loop", "Nail", "Spiral", "Turn", "Twirl", "Whorl", "Beads", "Charm", "Collar", "Gorget", "Heart", "Locket", "Medallion", "Noose", "Pendant", "Rosary", "Torc", "Bind", "Buckle", "Clasp", "Cord", "Girdle", "Lash", "Strap"],
  quiver: ["Arrow", "Barb", "Bite", "Fletch", "Flight", "Hail", "Point", "Quill", "Rain", "Sting", "Strike", "Wind"],
  jewel: ["Bliss", "Charm", "Delight", "Eye", "Gleam", "Glimmer", "Gaze", "Hope", "Joy", "Prize", "Splendour", "Twinkle"],
  flask: ["Draught"],
  charm: ["Token"]
};
function rareName(gd, it, rng) {
  const cat = gd.bases[it.base].cat;
  return `${rng.pick(NAME_A)} ${rng.pick(NAME_B[cat] ?? NAME_B.armour)}`;
}
function displayName(gd, it) {
  const b = gd.bases[it.base];
  if (it.rarity === "rare" || it.rarity === "unique") return [it.name ?? "Unknown", b.n];
  if (it.rarity === "magic") {
    let pre = "", suf = "";
    for (const r of it.mods) {
      if (r.un || r.m < 0) continue;
      const m = gd.mods[r.m];
      if (m.g === "prefix") pre = m.n + " ";
      else if (m.g === "suffix") suf = " " + m.n;
    }
    return [`${pre}${b.n}${suf}`];
  }
  return [b.n];
}

// vendor/crafted-exile/src/crafting.ts
var famStamp = null;
var famGen = 1;
function markBlocked(gd, it, extra) {
  if (!famStamp || famStamp.length < gd.famId.size) famStamp = new Int32Array(gd.famId.size + 16);
  const g = ++famGen;
  for (const r of it.mods) if (r.m >= 0) for (const f of gd.modFams[r.m]) famStamp[f] = g;
  if (extra) for (const f of extra) {
    const id = gd.famId.get(f);
    if (id !== void 0) famStamp[id] = g;
  }
  return g;
}
function scanEligible(gd, it, o, cb) {
  const open = o.sides ?? openSides(gd, it);
  const okP = open.includes(0), okS = open.includes(1);
  if (!okP && !okS) return 0;
  const g = markBlocked(gd, it, o.extraFamilies);
  const st = famStamp;
  const minL = o.minLevel ?? 0, maxL = Math.min(o.maxLevel ?? 999, it.ilvl);
  let total = 0;
  if (o.pool) {
    for (const [i, w] of o.pool) {
      const m = gd.mods[i];
      const side = m.g === "prefix" ? 0 : m.g === "suffix" ? 1 : -1;
      if (side < 0 || (side === 0 ? !okP : !okS) || m.l > maxL || m.l < minL) continue;
      if (gd.modFams[i].some((f) => st[f] === g)) continue;
      if (o.tags && !m.tg.some((t) => o.tags.has(t))) continue;
      total += w;
      if (cb && cb(i, w)) break;
    }
    return total;
  }
  const c = gd.compiled(gd.bases[it.base].p);
  outer: for (let k = 0; k < c.n; k++) {
    const lv = c.lvl[k];
    if (lv > maxL || lv < minL && c.next[k] <= maxL) continue;
    if (c.side[k] === 0 ? !okP : !okS) continue;
    const fs = c.fam[k];
    for (let j = 0; j < fs.length; j++) if (st[fs[j]] === g) continue outer;
    if (o.tags && !gd.mods[c.idx[k]].tg.some((t) => o.tags.has(t))) continue;
    total += c.w[k];
    if (cb && cb(c.idx[k], c.w[k])) break;
  }
  return total;
}
function eligibleMods(gd, it, o = {}) {
  const out = [];
  scanEligible(gd, it, o, (i, w) => {
    out.push([i, w]);
  });
  return out;
}
function hasEligible(gd, it, o = {}) {
  let found = false;
  scanEligible(gd, it, o, () => found = true);
  return found;
}
function addRandomMod(gd, it, rng, o = {}) {
  const open = openSides(gd, it);
  const sides = (o.sides ?? [0, 1]).filter((s) => open.includes(s));
  if (!sides.length) return null;
  const oo = { ...o, sides };
  const total = scanEligible(gd, it, oo);
  if (total <= 0) return null;
  let r = rng.next() * total;
  let pick = -1;
  scanEligible(gd, it, oo, (i, w) => {
    r -= w;
    if (r < 0) {
      pick = i;
      return true;
    }
    pick = i;
  });
  if (pick < 0) return null;
  const roll = rollValues(gd, pick, rng);
  it.mods.push(roll);
  return roll;
}
function sortMods(gd, it) {
  it.mods.sort((a, b) => {
    const sa = sideOf(gd, a), sb = sideOf(gd, b);
    if (sa !== sb) return sa - sb;
    return 0;
  });
}
function removable(gd, it, side, onlyDesecrated = false) {
  const out = [];
  it.mods.forEach((r, i) => {
    if (r.fr) return;
    if (side !== void 0 && sideOf(gd, r) !== side) return;
    if (onlyDesecrated && !r.ds && !r.un) return;
    out.push(i);
  });
  return out;
}
function removeAt(it, idx) {
  const set = new Set(idx);
  it.mods = it.mods.filter((_, i) => !set.has(i));
}
function omenSide(ctx, sin, dex) {
  if (ctx.omens.has(sin) && !ctx.omens.has(dex)) return 0;
  if (ctx.omens.has(dex) && !ctx.omens.has(sin)) return 1;
  return void 0;
}
function use(ctx, ...omens) {
  for (const o of omens) if (ctx.omens.has(o) && !ctx.used.includes(o)) ctx.used.push(o);
}
function modifiable(it) {
  if (it.mirrored) return "Mirrored items cannot be modified";
  if (it.sanctified) return "Sanctified items cannot be modified";
  if (it.corrupted) return "Corrupted items cannot be modified";
  return null;
}
function transmute(id, name, minLevel, group) {
  return {
    id,
    name,
    group,
    desc: `Upgrades a Normal item to a Magic item with 1 modifier${minLevel ? ` (min modifier level ${minLevel})` : ""}`,
    check(gd, it) {
      return modifiable(it) ?? (it.rarity !== "normal" ? "Requires a Normal item" : null);
    },
    apply(gd, it, ctx, rng) {
      it.rarity = "magic";
      if (!addRandomMod(gd, it, rng, { minLevel })) ctx.log.push("No eligible modifier");
      sortMods(gd, it);
    }
  };
}
function augment(id, name, minLevel, group) {
  return {
    id,
    name,
    group,
    desc: `Augments a Magic item with a new random modifier${minLevel ? ` (min modifier level ${minLevel})` : ""}`,
    check(gd, it) {
      const m = modifiable(it);
      if (m) return m;
      if (it.rarity !== "magic") return "Requires a Magic item";
      if (!openSides(gd, it).length) return "Item has no open affix";
      if (!hasEligible(gd, it, { minLevel })) return "No eligible modifiers";
      return null;
    },
    apply(gd, it, ctx, rng) {
      addRandomMod(gd, it, rng, { minLevel });
      sortMods(gd, it);
    }
  };
}
function regal(id, name, minLevel, group) {
  return {
    id,
    name,
    group,
    omens: ["sinistral_coronation", "dextral_coronation", "homogenising_coronation"],
    desc: `Upgrades a Magic item to a Rare item, adding 1 modifier${minLevel ? ` (min modifier level ${minLevel})` : ""}`,
    check(gd, it, ctx) {
      const m = modifiable(it);
      if (m) return m;
      if (it.rarity !== "magic") return "Requires a Magic item";
      const side = omenSide(ctx, "sinistral_coronation", "dextral_coronation");
      const tmp = { ...it, rarity: "rare" };
      const tags = ctx.omens.has("homogenising_coronation") ? tagsOn(gd, it) : void 0;
      if (!hasEligible(gd, tmp, { minLevel, sides: side !== void 0 ? [side] : void 0, tags })) return "No eligible modifiers";
      return null;
    },
    apply(gd, it, ctx, rng) {
      const side = omenSide(ctx, "sinistral_coronation", "dextral_coronation");
      const tags = ctx.omens.has("homogenising_coronation") ? tagsOn(gd, it) : void 0;
      it.rarity = "rare";
      it.name = rareName(gd, it, rng);
      addRandomMod(gd, it, rng, { minLevel, sides: side !== void 0 ? [side] : void 0, tags });
      use(ctx, "sinistral_coronation", "dextral_coronation", "homogenising_coronation");
      sortMods(gd, it);
    }
  };
}
function exalt(id, name, minLevel, group) {
  return {
    id,
    name,
    group,
    omens: ["greater_exaltation", "sinistral_exaltation", "dextral_exaltation", "homogenising_exaltation"],
    desc: `Augments a Rare item with a new random modifier${minLevel ? ` (min modifier level ${minLevel})` : ""}`,
    check(gd, it, ctx) {
      const m = modifiable(it);
      if (m) return m;
      if (it.rarity !== "rare") return "Requires a Rare item";
      const side = omenSide(ctx, "sinistral_exaltation", "dextral_exaltation");
      const open = openSides(gd, it).filter((s) => side === void 0 || s === side);
      if (!open.length) return side === void 0 ? "Item has no open affix" : `No open ${side ? "suffix" : "prefix"}`;
      const tags = ctx.omens.has("homogenising_exaltation") ? tagsOn(gd, it) : void 0;
      if (!hasEligible(gd, it, { minLevel, sides: open, tags })) return "No eligible modifiers";
      return null;
    },
    apply(gd, it, ctx, rng) {
      const side = omenSide(ctx, "sinistral_exaltation", "dextral_exaltation");
      const tags = ctx.omens.has("homogenising_exaltation") ? tagsOn(gd, it) : void 0;
      const n = ctx.omens.has("greater_exaltation") ? 2 : 1;
      for (let i = 0; i < n; i++) addRandomMod(gd, it, rng, { minLevel, sides: side !== void 0 ? [side] : void 0, tags });
      use(ctx, "greater_exaltation", "sinistral_exaltation", "dextral_exaltation", "homogenising_exaltation");
      sortMods(gd, it);
    }
  };
}
function chaos(id, name, minLevel, group) {
  return {
    id,
    name,
    group,
    omens: ["whittling", "sinistral_erasure", "dextral_erasure"],
    desc: `Removes a random modifier and augments a Rare item with a new random modifier${minLevel ? ` (min modifier level ${minLevel})` : ""}`,
    check(gd, it, ctx) {
      const m = modifiable(it);
      if (m) return m;
      if (it.rarity !== "rare") return "Requires a Rare item";
      const side = omenSide(ctx, "sinistral_erasure", "dextral_erasure");
      if (!removable(gd, it, side).length) return "No removable modifier";
      return null;
    },
    apply(gd, it, ctx, rng) {
      const side = omenSide(ctx, "sinistral_erasure", "dextral_erasure");
      let cand = removable(gd, it, side);
      if (ctx.omens.has("whittling")) {
        const lvl = (i) => isPlaceholder(it.mods[i]) ? 0 : gd.mods[it.mods[i].m].l;
        const lo = Math.min(...cand.map(lvl));
        cand = cand.filter((i) => lvl(i) === lo);
      }
      const victim = rng.pick(cand);
      removeAt(it, [victim]);
      addRandomMod(gd, it, rng, { minLevel });
      use(ctx, "whittling", "sinistral_erasure", "dextral_erasure");
      sortMods(gd, it);
    }
  };
}
var CORRUPTED_ESSENCES = /* @__PURE__ */ new Set(["Essence of Hysteria", "Essence of Delirium", "Essence of Horror", "Essence of Insanity", "Essence of the Abyss", "Essence of the Breach"]);
function essenceKind(name) {
  if (name.startsWith("Perfect ") || CORRUPTED_ESSENCES.has(name) || name.includes("Alloy")) return "rare";
  return "magic";
}
function essence(name) {
  const kind = essenceKind(name);
  const alloy = name.includes("Alloy");
  return {
    id: "ess:" + name,
    name,
    group: alloy ? "alloy" : "essence",
    omens: kind === "rare" ? ["sinistral_crystallisation", "dextral_crystallisation"] : void 0,
    desc: kind === "magic" ? "Upgrades a Magic item to a Rare item, adding a guaranteed modifier" : "Removes a random modifier and augments a Rare item with a new guaranteed modifier",
    check(gd, it, ctx) {
      const m = modifiable(it);
      if (m) return m;
      const mi = gd.page(it.base).ess[name];
      if (mi === void 0) return "Cannot be used on this item class";
      const mod = gd.mods[mi];
      if (mod.l > it.ilvl && kind === "magic") {
      }
      const fams = familiesOn(gd, it);
      if (mod.f.some((f) => fams.has(f))) return "Item already has a modifier of this type";
      const side = mod.g === "prefix" ? 0 : 1;
      if (kind === "magic") {
        if (it.rarity !== "magic") return "Requires a Magic item";
        const [p2, s2] = counts(gd, it);
        if ((side === 0 ? p2 : s2) >= 3) return "No room";
        return null;
      }
      if (it.rarity !== "rare") return "Requires a Rare item";
      const rs = omenSide(ctx, "sinistral_crystallisation", "dextral_crystallisation");
      const [mp, ms] = maxAffixes(gd, it);
      const [p, s] = counts(gd, it);
      const full = side === 0 ? p >= mp : s >= ms;
      let cand = removable(gd, it, rs);
      if (full) cand = cand.filter((i) => sideOf(gd, it.mods[i]) === side);
      if (!cand.length && it.mods.length) return "No removable modifier";
      return null;
    },
    apply(gd, it, ctx, rng) {
      const mi = gd.page(it.base).ess[name];
      const mod = gd.mods[mi];
      const side = mod.g === "prefix" ? 0 : 1;
      if (kind === "magic") {
        it.rarity = "rare";
        it.name = rareName(gd, it, rng);
      } else {
        const rs = omenSide(ctx, "sinistral_crystallisation", "dextral_crystallisation");
        const [mp, ms] = maxAffixes(gd, it);
        const [p, s] = counts(gd, it);
        const full = side === 0 ? p >= mp : s >= ms;
        let cand = removable(gd, it, rs);
        if (full) cand = cand.filter((i) => sideOf(gd, it.mods[i]) === side);
        if (cand.length) removeAt(it, [rng.pick(cand)]);
        use(ctx, "sinistral_crystallisation", "dextral_crystallisation");
      }
      it.mods.push(rollValues(gd, mi, rng));
      sortMods(gd, it);
    }
  };
}
var LORDS = { sovereign: "Ulaman", liege: "Amanamu", blackblooded: "Kurgal" };
function bone(id, name, cats, opts) {
  return {
    id,
    name,
    group: "desecration",
    omens: ["sinistral_necromancy", "dextral_necromancy", "sovereign", "liege", "blackblooded", "putrefaction"],
    desc: `Desecrates a Rare ${cats.join("/")}: adds an Unrevealed modifier, revealed at the Well of Souls${opts.maxIlvl ? ` (max item level ${opts.maxIlvl})` : ""}${opts.minLevel ? ` (min modifier level ${opts.minLevel})` : ""}`,
    check(gd, it, ctx) {
      const m = modifiable(it);
      if (m) return m;
      if (!cats.includes(gd.bases[it.base].cat)) return `Only for ${cats.join("/")}`;
      if (it.rarity !== "rare") return "Requires a Rare item";
      if (opts.maxIlvl && it.ilvl > opts.maxIlvl) return `Item level must be ${opts.maxIlvl} or lower`;
      if (ctx.omens.has("putrefaction")) return null;
      if (it.mods.some((r) => r.ds || r.un)) return "Item already has a Desecrated modifier";
      const side = omenSide(ctx, "sinistral_necromancy", "dextral_necromancy");
      const open = openSides(gd, it).filter((s) => side === void 0 || s === side);
      if (!open.length && !removable(gd, it, side).length) return "No removable modifier";
      return null;
    },
    apply(gd, it, ctx, rng) {
      const lordOmen = Object.keys(LORDS).find((k) => ctx.omens.has(k));
      const lord = lordOmen && ["weapon", "jewellery", "quiver"].includes(gd.bases[it.base].cat) ? LORDS[lordOmen] : void 0;
      if (lordOmen) use(ctx, lordOmen);
      if (ctx.omens.has("putrefaction")) {
        use(ctx, "putrefaction");
        it.mods = it.mods.filter((r) => r.fr);
        const n = 4 + rng.int(3);
        let [p, s] = counts(gd, it);
        const [mp, ms] = maxAffixes(gd, it);
        for (let i = 0; i < n; i++) {
          const sides = [];
          if (p < mp) sides.push(0);
          if (s < ms) sides.push(1);
          if (!sides.length) break;
          const sd = rng.pick(sides);
          it.mods.push({ m: -1, v: [], un: 1, side: sd, ml: opts.minLevel });
          sd ? s++ : p++;
        }
        it.corrupted = true;
        sortMods(gd, it);
        return;
      }
      const side = omenSide(ctx, "sinistral_necromancy", "dextral_necromancy");
      let open = openSides(gd, it).filter((s) => side === void 0 || s === side);
      if (!open.length) {
        removeAt(it, [rng.pick(removable(gd, it, side))]);
        open = openSides(gd, it).filter((s) => side === void 0 || s === side);
        ctx.log.push("Item was full: a random modifier was removed");
      }
      use(ctx, "sinistral_necromancy", "dextral_necromancy");
      it.mods.push({ m: -1, v: [], un: 1, side: rng.pick(open), ml: opts.minLevel, lord });
      sortMods(gd, it);
    }
  };
}
function revealOptions(gd, it, rng) {
  const idx = it.mods.findIndex((r) => r.un);
  if (idx < 0) return [];
  const u = it.mods[idx];
  const page = gd.page(it.base);
  const fams = familiesOn(gd, it);
  const side = u.side ?? 0;
  const g = side ? "suffix" : "prefix";
  const DES_WEIGHT = 600;
  const cand = [];
  for (const [i, w] of page.pool) cand.push([i, w]);
  for (const [i] of page.des) cand.push([i, DES_WEIGHT]);
  const ok = cand.filter(([i]) => {
    const m = gd.mods[i];
    return m.g === g && m.l <= it.ilvl && (!u.ml || m.l >= u.ml) && !m.f.some((f) => fams.has(f));
  });
  const out = [];
  const used = /* @__PURE__ */ new Set();
  const pickOne = (list) => {
    const avail = list.filter(([i]) => !gd.mods[i].f.some((f) => used.has(f)));
    const p = rng.weighted(avail, (e) => e[1]);
    if (!p) return;
    out.push(p[0]);
    gd.mods[p[0]].f.forEach((f) => used.add(f));
  };
  if (u.lord) pickOne(ok.filter(([i]) => gd.mods[i].id.includes(u.lord)));
  while (out.length < 3) {
    const before = out.length;
    pickOne(ok);
    if (out.length === before) break;
  }
  return out;
}
var reveal = {
  id: "reveal",
  name: "Well of Souls",
  group: "desecration",
  interactive: "reveal",
  omens: ["abyssal_echoes"],
  desc: "Reveal an Unrevealed Desecrated modifier: choose 1 of 3 options",
  check(gd, it) {
    if (it.mirrored || it.sanctified) return "Item cannot be modified";
    if (!it.mods.some((r) => r.un)) return "No Unrevealed modifier";
    return null;
  },
  apply(gd, it, ctx, rng) {
    let opts = revealOptions(gd, it, rng);
    if (ctx.reroll && ctx.omens.has("abyssal_echoes")) {
      use(ctx, "abyssal_echoes");
      opts = revealOptions(gd, it, rng);
    }
    const pick = opts[Math.min(ctx.pick ?? 0, opts.length - 1)];
    const idx = it.mods.findIndex((r2) => r2.un);
    if (pick === void 0) {
      it.mods.splice(idx, 1);
      return;
    }
    const r = rollValues(gd, pick, rng);
    r.ds = 1;
    it.mods[idx] = r;
    sortMods(gd, it);
  }
};
var alchemy = {
  id: "alch",
  name: "Orb of Alchemy",
  group: "basic",
  omens: ["sinistral_alchemy", "dextral_alchemy"],
  desc: "Upgrades a Normal or Magic item to a Rare item with 4 random modifiers (current modifiers are not retained)",
  check(gd, it) {
    const m = modifiable(it);
    if (m) return m;
    if (it.rarity !== "normal" && it.rarity !== "magic") return "Requires a Normal or Magic item";
    return null;
  },
  apply(gd, it, ctx, rng) {
    it.mods = [];
    it.rarity = "rare";
    it.name = rareName(gd, it, rng);
    const side = omenSide(ctx, "sinistral_alchemy", "dextral_alchemy");
    use(ctx, "sinistral_alchemy", "dextral_alchemy");
    const [mp] = maxAffixes(gd, it);
    if (side !== void 0) {
      for (let i = 0; i < mp; i++) addRandomMod(gd, it, rng, { sides: [side] });
      while (it.mods.length < 4 && addRandomMod(gd, it, rng, { sides: [side ? 0 : 1] })) ;
    }
    const target = gd.bases[it.base].cat === "jewel" ? 4 : 4;
    while (it.mods.length < target && addRandomMod(gd, it, rng)) ;
    sortMods(gd, it);
  }
};
var annul = {
  id: "annul",
  name: "Orb of Annulment",
  group: "basic",
  omens: ["greater_annulment", "sinistral_annulment", "dextral_annulment", "light"],
  desc: "Removes a random modifier from an item",
  check(gd, it, ctx) {
    const m = modifiable(it);
    if (m) return m;
    if (it.rarity !== "magic" && it.rarity !== "rare") return "Requires a Magic or Rare item";
    const side = omenSide(ctx, "sinistral_annulment", "dextral_annulment");
    if (!removable(gd, it, side, ctx.omens.has("light")).length) return "No removable modifier";
    return null;
  },
  apply(gd, it, ctx, rng) {
    const side = omenSide(ctx, "sinistral_annulment", "dextral_annulment");
    const n = ctx.omens.has("greater_annulment") ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const cand = removable(gd, it, side, ctx.omens.has("light"));
      if (!cand.length) break;
      removeAt(it, [rng.pick(cand)]);
    }
    use(ctx, "greater_annulment", "sinistral_annulment", "dextral_annulment", "light");
  }
};
function rerollValues(gd, list, rng, skipFractured = true) {
  for (const r of list) {
    if (r.un || r.m < 0 || skipFractured && r.fr) continue;
    r.v = rollValues(gd, r.m, rng).v;
  }
}
var divine = {
  id: "divine",
  name: "Divine Orb",
  group: "basic",
  omens: ["blessed", "sanctification"],
  desc: "Randomises the numeric values of modifiers on an item",
  check(gd, it, ctx) {
    const m = modifiable(it);
    if (m) return m;
    if (ctx.omens.has("blessed")) return it.implicits.some((r) => gd.mods[r.m]?.r.length) ? null : "No implicit modifiers with values";
    if (it.rarity === "normal") return "Item has no modifiers";
    if (!it.mods.some((r) => !r.un && !r.fr && gd.mods[r.m].r.some(([a, b]) => a !== b))) return "No modifiers with ranges";
    return null;
  },
  apply(gd, it, ctx, rng) {
    if (ctx.omens.has("blessed")) {
      use(ctx, "blessed");
      rerollValues(gd, it.implicits, rng);
      return;
    }
    rerollValues(gd, it.mods, rng);
    if (ctx.omens.has("sanctification") && it.rarity === "rare") {
      use(ctx, "sanctification");
      for (const r of it.mods) {
        if (r.un || r.m < 0) continue;
        const mod = gd.mods[r.m];
        const f = 0.8 + rng.next() * 0.4;
        r.v = r.v.map((v, k) => {
          const dec = mod.r[k]?.[2] ?? 0;
          const p = Math.pow(10, dec);
          return Math.round(v * f * p) / p;
        });
      }
      it.sanctified = true;
      ctx.log.push("Sanctified");
    }
  }
};
var vaal = {
  id: "vaal",
  name: "Vaal Orb",
  group: "corruption",
  omens: ["corruption"],
  desc: "Modifies an item unpredictably and Corrupts it",
  check(gd, it) {
    return modifiable(it);
  },
  apply(gd, it, ctx, rng) {
    const forced = ctx.omens.has("corruption");
    use(ctx, "corruption");
    const outcomes = forced ? ["enchant", "values", "socket"] : ["none", "enchant", "values", "socket"];
    const o = rng.pick(outcomes);
    const page = gd.page(it.base);
    if (o === "enchant" && page.cor.length) {
      const pick = rng.weighted(page.cor.filter(([i]) => gd.mods[i].l <= it.ilvl), (e) => e[1]);
      if (pick) it.enchants = [rollValues(gd, pick[0], rng)];
      ctx.log.push("Corruption enchantment added");
    } else if (o === "values") {
      rerollValues(gd, it.mods, rng);
      rerollValues(gd, it.implicits, rng);
      ctx.log.push("Modifier values rerolled");
    } else if (o === "socket" && maxSockets(gd, it) > 0) {
      it.sockets = (it.sockets ?? 0) + 1;
      ctx.log.push("Gained an Augment socket");
    } else {
      ctx.log.push("No change");
    }
    it.corrupted = true;
  }
};
var fracture = {
  id: "fracture",
  name: "Fracturing Orb",
  group: "special",
  desc: "Fracture a random modifier on a rare item with at least 4 modifiers, locking it in place",
  check(gd, it) {
    const m = modifiable(it);
    if (m) return m;
    if (it.rarity !== "rare") return "Requires a Rare item";
    if (it.mods.some((r) => r.fr)) return "Item already has a Fractured modifier";
    if (it.mods.filter((r) => !isPlaceholder(r) && !r.ds).length < 4) return "Requires at least 4 fracturable modifiers";
    return null;
  },
  apply(gd, it, ctx, rng) {
    const cand = it.mods.map((r, i) => i).filter((i) => !isPlaceholder(it.mods[i]) && !it.mods[i].ds);
    it.mods[rng.pick(cand)].fr = 1;
  }
};
var hinekora = {
  id: "hinekora",
  name: "Hinekora's Lock",
  group: "special",
  desc: "Allows an item to foresee the result of the next Currency item used on it (hover a currency to preview it)",
  check(gd, it) {
    const m = modifiable(it);
    if (m) return m;
    if (it.foresee) return "Item already foresees";
    return null;
  },
  apply(gd, it) {
    it.foresee = true;
  }
};
function qualityGain(it) {
  return it.rarity === "normal" ? 5 : it.rarity === "magic" ? 2 : 1;
}
var CASTER_WEAPONS = /* @__PURE__ */ new Set(["Wand", "Staff", "Sceptre"]);
function qualityCurrency(id, name, desc, ok, what) {
  return {
    id,
    name,
    group: "quality",
    desc,
    check(gd, it) {
      const m = modifiable(it);
      if (m) return m;
      if (!ok(gd, it)) return `Only for ${what}`;
      if (it.quality >= 20) return "Item is already at 20% quality";
      return null;
    },
    apply(gd, it) {
      it.quality = Math.min(20, it.quality + qualityGain(it));
    }
  };
}
var CATALYSTS = [
  ["Flesh", "life", "Life"],
  ["Neural", "mana", "Mana"],
  ["Carapace", "defences", "Defence"],
  ["Uul-Netol's", "physical", "Physical"],
  ["Xoph's", "fire", "Fire"],
  ["Tul's", "cold", "Cold"],
  ["Esh's", "lightning", "Lightning"],
  ["Chayula's", "chaos", "Chaos"],
  ["Reaver", "attack", "Attack"],
  ["Sibilant", "caster", "Caster"],
  ["Skittering", "speed", "Speed"],
  ["Adaptive", "attribute", "Attribute"],
  ["Necrotic", "minion", "Minion"]
];
var QTYPE_LABEL = new Map(CATALYSTS.map(([, t, l]) => [t, l]));
function catalyst(prefix, tag, label, refined) {
  const name = `${refined ? "Refined " : ""}${prefix} Catalyst`;
  return {
    id: "cat:" + name,
    name,
    group: "catalyst",
    desc: `Adds quality that enhances ${label} modifiers on a ${refined ? "jewel" : "ring or amulet"}. Replaces other quality types`,
    check(gd, it) {
      const m = modifiable(it);
      if (m) return m;
      const c = gd.bases[it.base].c;
      if (refined ? c !== "Jewel" : c !== "Ring" && c !== "Amulet") return `Only for ${refined ? "jewels" : "rings and amulets"}`;
      if (it.qtype === tag && it.quality >= 20) return "Item is already at 20% quality";
      return null;
    },
    apply(gd, it) {
      if (it.qtype !== tag) {
        it.qtype = tag;
        it.quality = 0;
      }
      it.quality = Math.min(20, it.quality + qualityGain(it));
    }
  };
}
var artificer = {
  id: "artificer",
  name: "Artificer's Orb",
  group: "quality",
  desc: "Adds an Augment Socket to a Martial Weapon, wand, staff or Armour",
  check(gd, it) {
    const m = modifiable(it);
    if (m) return m;
    const max = maxSockets(gd, it);
    if (!max) return "This item class cannot have sockets";
    if ((it.sockets ?? 0) >= max) return `Item already has the maximum of ${max} socket${max > 1 ? "s" : ""}`;
    return null;
  },
  apply(gd, it) {
    it.sockets = (it.sockets ?? 0) + 1;
  }
};
function augmentItem(name) {
  return {
    id: "sock:" + name,
    name,
    group: "augment",
    desc: "Socket into an empty Augment Socket",
    check(gd, it) {
      if (it.mirrored) return "Mirrored items cannot be modified";
      const txt = gd.page(it.base).sock?.[name];
      if (txt === void 0) return "Cannot be socketed into this item class";
      if (!it.sockets) return "Item has no sockets \u2014 use an Artificer's Orb";
      if ((it.runes?.length ?? 0) >= it.sockets) return "All sockets are filled";
      return null;
    },
    apply(gd, it) {
      it.runes = [...it.runes ?? [], name];
    }
  };
}
var isCls = (...cls) => (gd, it) => cls.includes(gd.bases[it.base].c);
var isCat = (...cat) => (gd, it) => cat.includes(gd.bases[it.base].cat);
var anyOf = (...f) => (gd, it) => f.some((x) => x(gd, it));
var MIN_LVL = [0, 0, 35, 50];
function forgemark(id, name, kind, fits, what) {
  const verb = kind === 4 ? "a Bloodmark in place of a suffix modifier" : kind === 5 ? "an Upgrading Forgemark to a modifier" : `a${kind === 1 ? "" : kind === 2 ? " Greater" : " Perfect"} Forgemark in place of a modifier`;
  const targetOk = (gd, it, idx) => {
    const r = it.mods[idx];
    if (!r) return "Choose a modifier";
    if (isPlaceholder(r) || r.fm) return "That modifier is already marked";
    if (kind === 4 && sideOf(gd, r) !== 1) return "Bloodmarks replace a suffix";
    if (kind === 5) {
      const t = gd.tier(gd.bases[it.base].p, r.m);
      if (!t || t.tier <= 1) return "Already the highest tier";
    }
    return null;
  };
  return {
    id,
    name,
    group: "forgemark",
    desc: `Applies ${verb} of your choice on ${what}${kind < 5 ? ". Reveal at the Reforging Bench" : " (item level 35 or lower)"}`,
    interactiveMod: targetOk,
    check(gd, it) {
      const m = modifiable(it);
      if (m) return m;
      if (!fits(gd, it)) return `Only for ${what}`;
      if (it.rarity !== "magic" && it.rarity !== "rare") return "Requires a Magic or Rare item";
      if (it.mods.some((r) => r.fr)) return "Cannot Forgemark an item with a Fractured modifier";
      if (kind === 4 && it.mods.some((r) => r.fm === 4)) return "An item may only have a single Bloodmark";
      if (kind === 1 && it.ilvl > 64) return "Item level must be 64 or lower";
      if (kind === 4 && !(gd.page(it.base).blood ?? []).some(([k]) => gd.mods[k].l <= it.ilvl)) return "Needs a higher item level (Bloodforged modifiers start at 65)";
      if (kind === 5 && it.ilvl > 35) return "Only for items of level 35 or lower";
      if (!it.mods.some((_, i) => !targetOk(gd, it, i))) return kind === 4 ? "No suffix to mark" : "No modifier to mark";
      return null;
    },
    apply(gd, it, ctx) {
      const idx = ctx.pick ?? it.mods.findIndex((_, i) => !targetOk(gd, it, i));
      const why = targetOk(gd, it, idx);
      if (why) throw new Error(why);
      const r = it.mods[idx];
      it.mods[idx] = kind === 5 ? { ...r, fm: 5 } : { m: -1, v: [], fm: kind, side: sideOf(gd, r) };
      ctx.log.push(`${FORGEMARK_NAMES[kind]} applied`);
    }
  };
}
var reforge = {
  id: "reforge",
  name: "Reforging Bench",
  group: "forgemark",
  desc: "Reveal every Forgemark: each becomes a new Fractured modifier (Bloodmarks become Bloodforged modifiers, Upgrading Forgemarks raise the tier)",
  check(gd, it) {
    if (it.mirrored || it.sanctified) return "Item cannot be modified";
    if (!it.mods.some((r) => r.fm)) return "No Forgemarks on this item";
    return null;
  },
  apply(gd, it, ctx, rng) {
    const page = gd.page(it.base);
    const pageKey = gd.bases[it.base].p;
    for (let i = 0; i < it.mods.length; i++) {
      const r = it.mods[i];
      if (!r.fm) continue;
      if (r.fm === 5) {
        const m = gd.mods[r.m];
        const ladder = [...page.pool.map(([k]) => k)].filter((k) => {
          const x = gd.mods[k];
          return gd.typeKey(k) === gd.typeKey(r.m) && x.l > m.l && x.l <= it.ilvl;
        }).sort((a, b) => gd.mods[a].l - gd.mods[b].l);
        it.mods[i] = ladder.length ? rollValues(gd, ladder[0], rng) : { m: r.m, v: r.v };
        void pageKey;
        continue;
      }
      const side = r.side ?? 0;
      it.mods.splice(i, 1);
      let pick;
      if (r.fm === 4) {
        const fams = familiesOn(gd, it);
        pick = rng.weighted((page.blood ?? []).filter(([k]) => gd.mods[k].l <= it.ilvl && !gd.mods[k].f.some((f) => fams.has(f))), (e) => e[1]);
      } else {
        pick = rng.weighted(eligibleMods(gd, it, { sides: [side], minLevel: MIN_LVL[r.fm] }), (e) => e[1]);
      }
      if (pick) {
        const nr = rollValues(gd, pick[0], rng);
        nr.fr = 1;
        it.mods.splice(i, 0, nr);
      } else {
        i--;
        ctx.log.push("A Forgemark had no eligible modifier");
      }
    }
    sortMods(gd, it);
  }
};
var rebase = {
  id: "rebase",
  name: "Fresh base",
  group: "special",
  desc: "Throw this item away and start again on a fresh normal base of the same type and item level",
  check() {
    return null;
  },
  apply(gd, it) {
    const b = gd.bases[it.base];
    it.rarity = "normal";
    it.name = void 0;
    it.mods = [];
    it.enchants = [];
    it.quality = 0;
    it.qtype = void 0;
    it.corrupted = false;
    it.sanctified = false;
    it.foresee = false;
    it.sockets = void 0;
    it.runes = void 0;
    it.implicits = b.im.map((m) => rollValues(gd, m));
  }
};
var OMENS = [
  { id: "whittling", name: "Omen of Whittling", for: "Chaos", desc: "Next Chaos Orb removes the lowest level modifier" },
  { id: "sinistral_erasure", name: "Omen of Sinistral Erasure", for: "Chaos", desc: "Next Chaos Orb removes only prefixes" },
  { id: "dextral_erasure", name: "Omen of Dextral Erasure", for: "Chaos", desc: "Next Chaos Orb removes only suffixes" },
  { id: "greater_exaltation", name: "Omen of Greater Exaltation", for: "Exalt", desc: "Next Exalted Orb adds two modifiers" },
  { id: "sinistral_exaltation", name: "Omen of Sinistral Exaltation", for: "Exalt", desc: "Next Exalted Orb adds only prefixes" },
  { id: "dextral_exaltation", name: "Omen of Dextral Exaltation", for: "Exalt", desc: "Next Exalted Orb adds only suffixes" },
  { id: "homogenising_exaltation", name: "Omen of Homogenising Exaltation", for: "Exalt", desc: "Next Exalted Orb adds a modifier of the same type as an existing one" },
  { id: "sinistral_coronation", name: "Omen of Sinistral Coronation", for: "Regal", desc: "Next Regal Orb adds only prefixes" },
  { id: "dextral_coronation", name: "Omen of Dextral Coronation", for: "Regal", desc: "Next Regal Orb adds only suffixes" },
  { id: "homogenising_coronation", name: "Omen of Homogenising Coronation", for: "Regal", desc: "Next Regal Orb adds a modifier of the same type as an existing one" },
  { id: "sinistral_alchemy", name: "Omen of Sinistral Alchemy", for: "Alchemy", desc: "Next Orb of Alchemy results in max prefixes" },
  { id: "dextral_alchemy", name: "Omen of Dextral Alchemy", for: "Alchemy", desc: "Next Orb of Alchemy results in max suffixes" },
  { id: "greater_annulment", name: "Omen of Greater Annulment", for: "Annul", desc: "Next Orb of Annulment removes two modifiers" },
  { id: "sinistral_annulment", name: "Omen of Sinistral Annulment", for: "Annul", desc: "Next Orb of Annulment removes only prefixes" },
  { id: "dextral_annulment", name: "Omen of Dextral Annulment", for: "Annul", desc: "Next Orb of Annulment removes only suffixes" },
  { id: "light", name: "Omen of Light", for: "Annul", desc: "Next Orb of Annulment removes only Desecrated modifiers" },
  { id: "sinistral_crystallisation", name: "Omen of Sinistral Crystallisation", for: "Essence", desc: "Next Alloy, Perfect or Corrupted Essence removes only prefixes" },
  { id: "dextral_crystallisation", name: "Omen of Dextral Crystallisation", for: "Essence", desc: "Next Alloy, Perfect or Corrupted Essence removes only suffixes" },
  { id: "blessed", name: "Omen of the Blessed", for: "Divine", desc: "Next Divine Orb only rerolls implicit modifiers" },
  { id: "sanctification", name: "Omen of Sanctification", for: "Divine", desc: "Next Divine Orb used on a Rare item will Sanctify it" },
  { id: "corruption", name: "Omen of Corruption", for: "Vaal", desc: "Next Vaal Orb always results in change" },
  { id: "sinistral_necromancy", name: "Omen of Sinistral Necromancy", for: "Bones", desc: "Next Desecration adds only prefixes" },
  { id: "dextral_necromancy", name: "Omen of Dextral Necromancy", for: "Bones", desc: "Next Desecration adds only suffixes" },
  { id: "sovereign", name: "Omen of the Sovereign", for: "Bones", desc: "Next Weapon/Jewellery Desecration guarantees an Ulaman modifier" },
  { id: "liege", name: "Omen of the Liege", for: "Bones", desc: "Next Weapon/Jewellery Desecration guarantees an Amanamu modifier" },
  { id: "blackblooded", name: "Omen of the Blackblooded", for: "Bones", desc: "Next Weapon/Jewellery Desecration guarantees a Kurgal modifier" },
  { id: "putrefaction", name: "Omen of Putrefaction", for: "Bones", desc: "Next Desecration replaces all modifiers with up to 6 Unrevealed modifiers and Corrupts the item" },
  { id: "abyssal_echoes", name: "Omen of Abyssal Echoes", for: "Reveal", desc: "Next reveal can reroll the options once" }
];
var OMEN_BY_ID = new Map(OMENS.map((o) => [o.id, o]));
function buildCurrencies(gd) {
  const list = [
    transmute("transmute", "Orb of Transmutation", 0, "basic"),
    augment("aug", "Orb of Augmentation", 0, "basic"),
    regal("regal", "Regal Orb", 0, "basic"),
    alchemy,
    exalt("exalt", "Exalted Orb", 0, "basic"),
    chaos("chaos", "Chaos Orb", 0, "basic"),
    annul,
    divine,
    transmute("gtransmute", "Greater Orb of Transmutation", 44, "greater"),
    augment("gaug", "Greater Orb of Augmentation", 44, "greater"),
    regal("gregal", "Greater Regal Orb", 35, "greater"),
    exalt("gexalt", "Greater Exalted Orb", 35, "greater"),
    chaos("gchaos", "Greater Chaos Orb", 35, "greater"),
    transmute("ptransmute", "Perfect Orb of Transmutation", 70, "perfect"),
    augment("paug", "Perfect Orb of Augmentation", 70, "perfect"),
    regal("pregal", "Perfect Regal Orb", 50, "perfect"),
    exalt("pexalt", "Perfect Exalted Orb", 50, "perfect"),
    chaos("pchaos", "Perfect Chaos Orb", 50, "perfect"),
    fracture,
    hinekora,
    vaal,
    bone("gnawed_jawbone", "Gnawed Jawbone", ["weapon", "quiver"], { maxIlvl: 64 }),
    bone("preserved_jawbone", "Preserved Jawbone", ["weapon", "quiver"], {}),
    bone("ancient_jawbone", "Ancient Jawbone", ["weapon", "quiver"], { minLevel: 40 }),
    bone("gnawed_rib", "Gnawed Rib", ["armour"], { maxIlvl: 64 }),
    bone("preserved_rib", "Preserved Rib", ["armour"], {}),
    bone("ancient_rib", "Ancient Rib", ["armour"], { minLevel: 40 }),
    bone("gnawed_collarbone", "Gnawed Collarbone", ["jewellery"], { maxIlvl: 64 }),
    bone("preserved_collarbone", "Preserved Collarbone", ["jewellery"], {}),
    bone("ancient_collarbone", "Ancient Collarbone", ["jewellery"], { minLevel: 40 }),
    bone("preserved_cranium", "Preserved Cranium", ["jewel"], {}),
    reveal,
    rebase,
    qualityCurrency("scrap", "Armourer's Scrap", "Improves the quality of an armour", (gd2, it) => gd2.bases[it.base].cat === "armour", "armour"),
    qualityCurrency(
      "whetstone",
      "Blacksmith's Whetstone",
      "Improves the quality of a martial weapon",
      (gd2, it) => gd2.bases[it.base].cat === "weapon" && !CASTER_WEAPONS.has(gd2.bases[it.base].c) && gd2.bases[it.base].c !== "TrapTool",
      "martial weapons"
    ),
    qualityCurrency("etcher", "Arcanist's Etcher", "Improves the quality of a wand, staff or sceptre", (gd2, it) => CASTER_WEAPONS.has(gd2.bases[it.base].c), "wands, staves and sceptres"),
    qualityCurrency("bauble", "Glassblower's Bauble", "Improves the quality of a flask", (gd2, it) => ["flask", "charm"].includes(gd2.bases[it.base].cat), "flasks and charms"),
    artificer,
    forgemark("crimson_iron", "Crimson Iron", 1, isCat("weapon", "quiver"), "a Weapon or Quiver"),
    forgemark("sanguine_iron", "Sanguine Iron", 2, isCat("weapon", "quiver"), "a Weapon or Quiver"),
    forgemark("sovereign_iron", "Sovereign Iron", 3, isCat("weapon", "quiver"), "a Weapon or Quiver"),
    forgemark("scarlet_hide", "Scarlet Hide", 1, anyOf(isCat("armour"), isCls("Belt")), "an Armour or Belt"),
    forgemark("incurable_hide", "Incurable Hide", 2, anyOf(isCat("armour"), isCls("Belt")), "an Armour or Belt"),
    forgemark("undying_hide", "Undying Hide", 3, anyOf(isCat("armour"), isCls("Belt")), "an Armour or Belt"),
    forgemark("vermilion_gold", "Vermilion Gold", 1, isCls("Ring", "Amulet"), "an Amulet or Ring"),
    forgemark("auric_gold", "Auric Gold", 2, isCls("Ring", "Amulet"), "an Amulet or Ring"),
    forgemark("eternal_gold", "Eternal Gold", 3, isCls("Ring", "Amulet"), "an Amulet or Ring"),
    forgemark("raw_bloodstone", "Raw Bloodstone", 1, isCls("Jewel"), "a Jewel"),
    forgemark("bloodvial_komaki", "Bloodvial of Komaki", 4, isCat("weapon"), "a Weapon"),
    forgemark("bloodvial_eldra", "Bloodvial of Eldra", 4, isCat("armour"), "an Armour item"),
    forgemark("bloodvial_rithva", "Bloodvial of Rithva", 4, isCls("Ring", "Amulet"), "an Amulet or Ring"),
    forgemark("bloodvial_sevira", "Bloodvial of Sevira", 4, isCls("Amulet", "Belt"), "an Amulet or Belt"),
    forgemark("sanguar_resin", "Sanguar Resin", 5, isCat("weapon", "quiver"), "a Weapon or Quiver"),
    forgemark("sanguar_thread", "Sanguar Thread", 5, anyOf(isCat("armour"), isCls("Belt")), "an Armour or Belt"),
    forgemark("sanguar_oil", "Sanguar Oil", 5, isCls("Ring", "Amulet"), "an Amulet or Ring"),
    reforge
  ];
  for (const [p, t, l] of CATALYSTS) list.push(catalyst(p, t, l, false));
  for (const [p, t, l] of CATALYSTS) list.push(catalyst(p, t, l, true));
  for (const e of gd.raw.essences) list.push(essence(e));
  const socks = /* @__PURE__ */ new Set();
  for (const pg of Object.values(gd.raw.pages)) for (const n of Object.keys(pg.sock ?? {})) socks.add(n);
  for (const n of [...socks].sort()) list.push(augmentItem(n));
  return list;
}

// vendor/crafted-exile/src/rng.ts
function mix32(a, b) {
  let h = (a ^ 2654435769) >>> 0;
  h = Math.imul(h ^ h >>> 16, 2246822507) >>> 0;
  h = (h ^ b) >>> 0;
  h = Math.imul(h ^ h >>> 13, 3266489909) >>> 0;
  h = (h ^ h >>> 16) >>> 0;
  return h;
}
function makeRng(seed, nonce = 0, stream = 0) {
  let a = mix32(seed, 19088743 + nonce);
  let b = mix32(nonce, seed ^ 3735928559);
  let c = mix32(stream, a);
  let d = 1;
  const nextU32 = () => {
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    const t = a + b | 0;
    a = b ^ b >>> 9;
    b = c + (c << 3) | 0;
    c = c << 21 | c >>> 11;
    d = d + 1 | 0;
    const r = t + d | 0;
    c = c + r | 0;
    return r >>> 0;
  };
  for (let i = 0; i < 12; i++) nextU32();
  const rng = {
    next: () => nextU32() / 4294967296,
    int: (n) => Math.floor(nextU32() / 4294967296 * n),
    pick: (arr) => arr[Math.floor(nextU32() / 4294967296 * arr.length)],
    weighted(items, weight) {
      let total = 0;
      for (const it of items) total += Math.max(0, weight(it));
      if (total <= 0) return void 0;
      let r = rng.next() * total;
      for (const it of items) {
        r -= Math.max(0, weight(it));
        if (r < 0) return it;
      }
      return items[items.length - 1];
    }
  };
  return rng;
}
function randomSeed() {
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0];
  }
  return Math.random() * 4294967296 >>> 0;
}

// vendor/crafted-exile/src/session.ts
var CraftEngine = class {
  gd;
  currencies;
  byId;
  constructor(gd) {
    this.gd = gd;
    this.currencies = buildCurrencies(gd);
    this.byId = new Map(this.currencies.map((c) => [c.id, c]));
  }
  check(item, cid, omens = []) {
    const c = this.byId.get(cid);
    if (!c) return "Unknown currency";
    return c.check(this.gd, item, { omens: new Set(omens), used: [], log: [] });
  }
  /** Apply an action to a copy of the item. Throws if not applicable. */
  run(item, a, seed) {
    const c = this.byId.get(a.c);
    if (!c) throw new Error("Unknown currency " + a.c);
    const ctx = { omens: new Set(a.o ?? []), used: [], log: [], pick: a.p, reroll: !!a.rr };
    const why = c.check(this.gd, item, ctx);
    if (why) throw new Error(`${c.name}: ${why}`);
    const out = cloneItem(item);
    const wasForesee = out.foresee;
    c.apply(this.gd, out, ctx, makeRng(seed, a.n));
    if (wasForesee && c.id !== "hinekora") out.foresee = false;
    return { item: out, ctx };
  }
  revealChoices(item, seed, nonce, reroll = false) {
    const rng = makeRng(seed, nonce);
    let opts = revealOptions(this.gd, item, rng);
    if (reroll) opts = revealOptions(this.gd, item, rng);
    return opts;
  }
};
function diffMods(a, b) {
  const key = (r) => `${r.m}|${r.un ? "u" + r.side : ""}|${r.fm ?? ""}|${r.fr ?? ""}`;
  const am = /* @__PURE__ */ new Map(), bm = /* @__PURE__ */ new Map();
  for (const r of a.mods) am.set(key(r), (am.get(key(r)) ?? 0) + 1);
  for (const r of b.mods) bm.set(key(r), (bm.get(key(r)) ?? 0) + 1);
  const added = [], removed = [];
  for (const r of b.mods) {
    const k = key(r);
    if ((am.get(k) ?? 0) > 0) am.set(k, am.get(k) - 1);
    else added.push(r);
  }
  for (const r of a.mods) {
    const k = key(r);
    if ((bm.get(k) ?? 0) > 0) bm.set(k, bm.get(k) - 1);
    else removed.push(r);
  }
  return { added, removed };
}
var CraftSession = class _CraftSession {
  eng;
  seed;
  nonce = 0;
  start;
  steps = [];
  redoStack = [];
  spent = {};
  // everything ever consumed, incl. undone steps
  fast = false;
  // headless sims: skip per-step mod diffs
  constructor(eng, start, seed = randomSeed()) {
    this.eng = eng;
    this.start = start;
    this.seed = seed;
  }
  static fresh(eng, base, ilvl, seed) {
    return new _CraftSession(eng, newItem(eng.gd, base, ilvl), seed);
  }
  get item() {
    return this.steps.length ? this.steps[this.steps.length - 1].item : this.start;
  }
  check(cid, omens = []) {
    return this.eng.check(this.item, cid, omens);
  }
  /** Relevant omens: only those this currency cares about are attached to the action. */
  relevantOmens(cid, omens) {
    const c = this.eng.byId.get(cid);
    return omens.filter((o) => c?.omens?.includes(o)).sort();
  }
  preview(cid, omens = [], extra = {}) {
    try {
      return this.eng.run(this.item, { c: cid, o: this.relevantOmens(cid, omens), n: this.nonce, ...extra }, this.seed).item;
    } catch {
      return null;
    }
  }
  revealChoices(reroll = false) {
    return this.eng.revealChoices(this.item, this.seed, this.nonce, reroll);
  }
  apply(cid, omens = [], extra = {}) {
    const a = { c: cid, n: this.nonce, ...extra };
    const o = this.relevantOmens(cid, omens);
    if (o.length) a.o = o;
    return this.applyAction(a);
  }
  applyAction(a) {
    const before = this.item;
    const { item, ctx } = this.eng.run(before, a, this.seed);
    this.nonce = Math.max(this.nonce, a.n) + 1;
    const c = this.eng.byId.get(a.c);
    const used = c.id === "reveal" ? [] : [c.name];
    for (const o of ctx.used) used.push(OMEN_BY_ID.get(o)?.name ?? o);
    for (const u of used) this.spent[u] = (this.spent[u] ?? 0) + 1;
    const { added, removed } = this.fast ? { added: [], removed: [] } : diffMods(before, item);
    const step = { a, item, used, added, removed, log: ctx.log };
    this.steps.push(step);
    this.redoStack = [];
    return step;
  }
  undo() {
    const s = this.steps.pop();
    if (!s) return false;
    this.redoStack.push(s);
    return true;
  }
  redo() {
    const s = this.redoStack.pop();
    if (!s) return false;
    this.steps.push(s);
    return true;
  }
  /** Go back to the state after step i (-1 = start) */
  jumpTo(i) {
    while (this.steps.length - 1 > i) this.undo();
  }
  /** Consumed currency along the current path (what the item "cost") */
  pathCost() {
    const out = {};
    for (const s of this.steps) for (const u of s.used) out[u] = (out[u] ?? 0) + 1;
    return out;
  }
};

// vendor/crafted-exile/src/share.ts
var FL = { fr: 1, ds: 2, un: 4, side: 8 };
function encRoll(gd, r) {
  const f = (r.fr ? FL.fr : 0) | (r.ds ? FL.ds : 0) | (r.un ? FL.un : 0) | (r.side ? FL.side : 0) | (r.fm ?? 0) << 4;
  const id = r.un ? (r.ml ? "ml" + r.ml : "") + (r.lord ? "|" + r.lord : "") : r.m < 0 ? "" : gd.mods[r.m].id;
  return f ? [id, r.v, f] : [id, r.v];
}
function decRoll(gd, c) {
  const f = c[2] ?? 0;
  if (f & FL.un) {
    const [ml, lord] = c[0].split("|");
    const r2 = { m: -1, v: [], un: 1, side: f & FL.side ? 1 : 0 };
    if (ml?.startsWith("ml")) r2.ml = +ml.slice(2);
    if (lord) r2.lord = lord;
    return r2;
  }
  const fm = f >> 4 & 7;
  if (fm && fm < 5) return { m: -1, v: [], fm, side: f & FL.side ? 1 : 0 };
  const m = gd.modById.get(c[0]);
  if (m === void 0) throw new Error("Unknown modifier " + c[0] + " (game data changed?)");
  const r = { m, v: c[1] };
  if (f & FL.fr) r.fr = 1;
  if (f & FL.ds) r.ds = 1;
  if (fm) r.fm = fm;
  return r;
}
function encodeItem(gd, it) {
  const c = { b: gd.bases[it.base].id, l: it.ilvl, r: it.rarity[0] };
  if (it.name) c.n = it.name;
  if (it.quality) c.q = it.quality;
  if (it.implicits.length) c.i = it.implicits.map((r) => encRoll(gd, r));
  if (it.mods.length) c.m = it.mods.map((r) => encRoll(gd, r));
  if (it.enchants.length) c.e = it.enchants.map((r) => encRoll(gd, r));
  if (it.corrupted) c.c = 1;
  if (it.sockets) c.s = it.sockets;
  if (it.runes?.length) c.k = it.runes;
  if (it.qtype) c.qt = it.qtype;
  if (it.sanctified) c.x = 1;
  return c;
}
function decodeItem(gd, c) {
  const base = gd.baseById.get(c.b);
  if (base === void 0) throw new Error("Unknown base " + c.b);
  const rar = { n: "normal", m: "magic", r: "rare", u: "unique" }[c.r] ?? "normal";
  return {
    base,
    ilvl: c.l,
    rarity: rar,
    name: c.n,
    quality: c.q ?? 0,
    implicits: (c.i ?? []).map((r) => decRoll(gd, r)),
    mods: (c.m ?? []).map((r) => decRoll(gd, r)),
    enchants: (c.e ?? []).map((r) => decRoll(gd, r)),
    corrupted: !!c.c,
    sockets: c.s,
    sanctified: !!c.x,
    runes: c.k,
    qtype: c.qt
  };
}
function toPayload(s, title) {
  let last = -1;
  const a = s.steps.map((st) => {
    const x = [st.a.c, st.a.n - last - 1];
    last = st.a.n;
    if (st.a.o?.length || st.a.p !== void 0 || st.a.rr) x.push(st.a.o ?? []);
    if (st.a.p !== void 0 || st.a.rr) x.push(st.a.p ?? 0);
    if (st.a.rr) x.push(1);
    return x;
  });
  const p = { v: 1, d: s.eng.gd.version, s: s.seed, i: encodeItem(s.eng.gd, s.start), a };
  if (title) p.t = title;
  return p;
}
function fromPayload(eng, p) {
  const s = new CraftSession(eng, decodeItem(eng.gd, p.i), p.s);
  let last = -1;
  for (const x of p.a) {
    const n = last + 1 + x[1];
    last = n;
    const a = { c: x[0], n };
    if (Array.isArray(x[2]) && x[2].length) a.o = x[2];
    if (x[3] !== void 0) a.p = x[3];
    if (x[4]) a.rr = 1;
    s.applyAction(a);
  }
  s.spent = s.pathCost();
  return s;
}
function b64url(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(s) {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}
async function pipe(data, t) {
  const stream = new Blob([data]).stream().pipeThrough(t);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function encodeShare(p) {
  const json = new TextEncoder().encode(JSON.stringify(p));
  return b64url(await pipe(json, new CompressionStream("deflate-raw")));
}
async function decodeShare(code) {
  const raw = await pipe(unb64url(code), new DecompressionStream("deflate-raw"));
  return JSON.parse(new TextDecoder().decode(raw));
}

// vendor/crafted-exile/src/parser.ts
var SEP = /^-{4,}$/;
var NUM = "(-?\\d+(?:\\.\\d+)?)";
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
var reCache = /* @__PURE__ */ new Map();
function modRegexes(gd, mi) {
  let r = reCache.get(mi);
  if (r) return r;
  const mod = gd.mods[mi];
  r = mod.t.split("\n").filter((l) => l.trim()).map((line) => {
    const parts = line.split(/\{\d+\}/);
    return new RegExp("^" + parts.map((p) => escapeRe(p).replace(/^\\\+/, "\\+?")).join(NUM) + "$", "i");
  });
  reCache.set(mi, r);
  return r;
}
function lineTokens(mod) {
  return mod.t.split("\n").filter((l) => l.trim()).map((l) => [...l.matchAll(/\{(\d+)\}/g)].map((m) => +m[1]));
}
function cleanLine(l) {
  const tags = [];
  let t = l.trim();
  let m;
  while (m = t.match(/\s*\((implicit|enchant|rune|fractured|desecrated|crafted|augmented|unmet|sanctified|mutated)\)$/i)) {
    tags.push(m[1].toLowerCase());
    t = t.slice(0, m.index).trim();
  }
  t = t.replace(/(\d+(?:\.\d+)?)\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g, "$1");
  return { text: t, tags };
}
function candidateMods(gd, base, includeAll = false) {
  const page = gd.page(base);
  const set = /* @__PURE__ */ new Set();
  for (const [i] of page.pool) set.add(i);
  for (const [i] of page.des) set.add(i);
  for (const i of Object.values(page.ess)) set.add(i);
  if (includeAll) gd.mods.forEach((m, i) => (m.g === "prefix" || m.g === "suffix") && set.add(i));
  return [...set];
}
function fitScore(mod, vals) {
  let s = 0;
  mod.r.forEach(([lo, hi], k) => {
    const v = Math.abs(vals[k] ?? hi);
    const a = Math.min(Math.abs(lo), Math.abs(hi)), b = Math.max(Math.abs(lo), Math.abs(hi));
    if (v < a) s += (a - v) / (b - a + 1);
    else if (v > b) s += (v - b) / (b - a + 1);
  });
  return s;
}
function tryMatch(gd, mi, lines, i) {
  const res = modRegexes(gd, mi);
  if (!res.length || i + res.length > lines.length) return null;
  const mod = gd.mods[mi];
  const toks = lineTokens(mod);
  const vals = new Array(mod.r.length);
  for (let k = 0; k < res.length; k++) {
    const m = lines[i + k].match(res[k]);
    if (!m) return null;
    toks[k].forEach((ti, j) => {
      let v = parseFloat(m[j + 1]);
      const [lo, hi] = mod.r[ti];
      if (lo < 0 && hi <= 0 && v > 0) v = -v;
      vals[ti] = v;
    });
  }
  return vals;
}
function parseItemText(gd, text) {
  const warnings = [];
  const rawLines = text.replace(/\r/g, "").split("\n").map((l) => l.trimEnd());
  const sections = [[]];
  for (const l of rawLines) {
    if (SEP.test(l.trim())) sections.push([]);
    else if (l.trim()) sections[sections.length - 1].push(l.trim());
  }
  const head = sections[0];
  let rarity = "normal";
  const names = [];
  for (const l of head) {
    const m = l.match(/^Rarity:\s*(\w+)/i);
    if (m) {
      rarity = m[1].toLowerCase();
      continue;
    }
    if (/^Item Class:/i.test(l)) continue;
    names.push(l);
  }
  if (!["normal", "magic", "rare", "unique"].includes(rarity)) rarity = "normal";
  let base;
  const tryName = (n) => gd.findBase(n);
  for (const n of [...names].reverse()) {
    base = tryName(n);
    if (base !== void 0) break;
  }
  if (base === void 0) {
    const joined = names.join(" ").toLowerCase();
    let best = -1, bestLen = 0;
    gd.bases.forEach((b2, i2) => {
      const n = b2.n.toLowerCase();
      if (n.length > bestLen && joined.includes(n)) {
        best = i2;
        bestLen = n.length;
      }
    });
    if (best >= 0) base = best;
  }
  if (base === void 0) throw new Error(`Unknown or unsupported base type: ${names.join(" / ") || "(empty)"}`);
  let ilvl = 82, quality = 0, corrupted = false, sanctified = false, mirrored = false, sockets = 0;
  let qtype;
  for (const sec of sections) for (const l of sec) {
    let m;
    if (m = l.match(/^Item Level:\s*(\d+)/i)) ilvl = +m[1];
    if (m = l.match(/^Quality(?: \(([^)]*)\))?:\s*\+?(\d+)%/i)) {
      quality = +m[2];
      if (m[1]) {
        const w = m[1].replace(/ Modifiers?$/i, "").toLowerCase();
        for (const [t, lbl] of QTYPE_LABEL) if (lbl.toLowerCase() === w || w.startsWith("defence") && t === "defences") qtype = t;
      }
    }
    if (m = l.match(/^Sockets:\s*(.+)$/i)) sockets = m[1].trim().split(/\s+/).length;
    if (/^Corrupted$/i.test(l)) corrupted = true;
    if (/^Sanctified$/i.test(l)) sanctified = true;
    if (/^Mirrored$/i.test(l)) mirrored = true;
  }
  const ilvlSec = sections.findIndex((s) => s.some((l) => /^Item Level:/i.test(l)));
  const modSecs = sections.slice(ilvlSec >= 0 ? ilvlSec + 1 : 1);
  const implicitLines = [];
  const runeLines = [];
  const explicit = [];
  const isNoise = (l) => /^(Corrupted|Mirrored|Sanctified|Unidentified|Note:|Split|Unmodifiable)/i.test(l) || /^[A-Z][\w' ]+:\s/.test(l) && !/^Grants Skill:/i.test(l);
  for (const sec of modSecs) {
    let header;
    for (const l of sec) {
      if (l.startsWith("{")) {
        header = l;
        if (/Implicit/i.test(l)) header = "implicit";
        continue;
      }
      if (isNoise(l)) continue;
      const c = cleanLine(l);
      if (c.tags.includes("rune")) {
        runeLines.push(c.text);
        continue;
      }
      if (c.tags.includes("enchant") || c.tags.includes("augmented")) continue;
      if (c.tags.includes("implicit") || header === "implicit") {
        implicitLines.push(c.text);
        continue;
      }
      explicit.push({ ...c, header });
    }
  }
  const cands = candidateMods(gd, base);
  const mods = [];
  const lines = explicit.map((e) => e.text);
  let i = 0;
  while (i < lines.length) {
    const ln = lines[i];
    const un = ln.match(/^Unrevealed .*?(Prefix|Suffix)/i);
    if (un) {
      mods.push({ m: -1, v: [], un: 1, side: /suffix/i.test(un[1]) ? 1 : 0 });
      i++;
      continue;
    }
    const hdr = explicit[i].header;
    const hdrName = hdr?.match(/"([^"]+)"/)?.[1];
    const hdrSide = hdr ? /Prefix/i.test(hdr) ? "prefix" : /Suffix/i.test(hdr) ? "suffix" : void 0 : void 0;
    let best = null;
    const consider = (list) => {
      for (const mi of list) {
        const mod = gd.mods[mi];
        if (hdrSide && mod.g !== hdrSide) continue;
        const vals = tryMatch(gd, mi, lines, i);
        if (!vals) continue;
        const nl = modRegexes(gd, mi).length;
        let score = fitScore(mod, vals) * 10 - nl * 0.5;
        if (hdrName && mod.n === hdrName) score -= 100;
        if (mod.l > ilvl) score += 5;
        if (!best || score < best.score) best = { mi, vals, score, nl };
      }
    };
    consider(cands);
    if (!best) consider(candidateMods(gd, base, true));
    if (!best) {
      warnings.push(`Unrecognised modifier: "${ln}"`);
      i++;
      continue;
    }
    const b2 = best;
    const r = rollValues(gd, b2.mi);
    r.v = b2.vals.map((v, k) => v === void 0 ? r.v[k] : v);
    const tags = explicit.slice(i, i + b2.nl).flatMap((e) => e.tags);
    if (tags.includes("fractured") || /Fractured/i.test(hdr ?? "")) r.fr = 1;
    if (tags.includes("desecrated") || /Desecrated/i.test(hdr ?? "")) r.ds = 1;
    mods.push(r);
    i += b2.nl;
  }
  const b = gd.bases[base];
  const implicits = b.im.map((mi) => {
    const r = rollValues(gd, mi);
    for (const l of implicitLines) {
      const v = tryMatch(gd, mi, [l], 0);
      if (v) {
        r.v = v.map((x, k) => x === void 0 ? r.v[k] : x);
        break;
      }
    }
    return r;
  });
  const sock = gd.page(base).sock ?? {};
  const runes = [];
  let rl = [...runeLines];
  const entries = Object.entries(sock).sort((a, b2) => b2[1].length - a[1].length);
  while (rl.length) {
    const hit = entries.find(([, t]) => {
      const ls = t.split("\n");
      return ls.every((x, k) => rl[k]?.toLowerCase() === x.toLowerCase());
    });
    if (!hit) {
      warnings.push(`Unrecognised rune line: "${rl[0]}"`);
      rl = rl.slice(1);
      continue;
    }
    runes.push(hit[0]);
    rl = rl.slice(hit[1].split("\n").length);
  }
  if (rarity === "unique") warnings.push("Unique items are shown but uniques cannot be crafted on");
  const item = {
    base,
    ilvl,
    rarity,
    quality,
    implicits,
    mods,
    enchants: [],
    name: rarity === "rare" || rarity === "unique" ? names[0] : void 0,
    corrupted,
    sanctified,
    mirrored,
    sockets: Math.max(sockets, runes.length) || void 0,
    runes: runes.length ? runes : void 0,
    qtype
  };
  const pre = mods.filter((r) => r.un ? r.side === 0 : gd.mods[r.m].g === "prefix").length;
  const suf = mods.length - pre;
  if (rarity === "magic" && (pre > 1 || suf > 1)) warnings.push("More affixes than a Magic item can have \u2014 some lines were probably merged in the tooltip. Use Ctrl+Alt+C for exact parsing.");
  if (rarity === "rare" && (pre > 3 || suf > 3)) warnings.push("More than 3 prefixes or suffixes were detected. Use Ctrl+Alt+C in game for exact modifier parsing.");
  return { item, warnings };
}

// vendor/crafted-exile/src/prices.ts
var DEFAULT_PRICES = {
  league: "fallback",
  updated: "",
  source: "built-in estimates (no live data loaded)",
  ex: {
    "Exalted Orb": 1,
    "Chaos Orb": 8,
    "Divine Orb": 230,
    "Orb of Transmutation": 0.05,
    "Orb of Augmentation": 0.07,
    "Regal Orb": 0.4,
    "Orb of Alchemy": 0.3,
    "Orb of Annulment": 15,
    "Vaal Orb": 2.6,
    "Fracturing Orb": 60,
    "Hinekora's Lock": 300,
    "Greater Orb of Transmutation": 0.3,
    "Greater Orb of Augmentation": 0.5,
    "Greater Regal Orb": 1,
    "Greater Exalted Orb": 5,
    "Greater Chaos Orb": 35,
    "Perfect Orb of Transmutation": 2,
    "Perfect Orb of Augmentation": 3,
    "Perfect Regal Orb": 8,
    "Perfect Exalted Orb": 60,
    "Perfect Chaos Orb": 230,
    "Fresh base": 1
  }
};
var ALIASES = {
  "Orb of Alchemy": "alch",
  "Orb of Annulment": "annul",
  "Orb of Augmentation": "aug",
  "Orb of Transmutation": "transmute",
  "Regal Orb": "regal",
  "Vaal Orb": "vaal",
  "Orb of Chance": "chance",
  "Mirror of Kalandra": "mirror",
  "Scroll of Wisdom": "wisdom",
  "Artificer's Orb": "artificers",
  "Glassblower's Bauble": "bauble",
  "Gemcutter's Prism": "gcp",
  "Armourer's Scrap": "scrap",
  "Blacksmith's Whetstone": "whetstone",
  "Arcanist's Etcher": "etcher",
  "Exalted Orb": "exalted",
  "Chaos Orb": "chaos",
  "Divine Orb": "divine"
};
function slug(name) {
  return name.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
function priceOf(p, name) {
  if (name === "Reforging Bench" || name === "Well of Souls") return 0;
  if (name === "Fresh base" && p.ex[name] === void 0) return 1;
  return p.ex[name] ?? p.ex[slug(name)] ?? (ALIASES[name] ? p.ex[ALIASES[name]] : void 0);
}
function convert(p, ex, unit) {
  const u = priceOf(p, unit) ?? DEFAULT_PRICES.ex[unit] ?? 1;
  return ex / u;
}
function totalCost(p, counts2) {
  let ex = 0;
  const missing = [];
  for (const [k, n] of Object.entries(counts2)) {
    const v = priceOf(p, k);
    if (v === void 0) missing.push(k);
    else ex += v * n;
  }
  return { ex, missing };
}
function fmt(v) {
  if (!isFinite(v)) return "\u221E";
  if (v >= 100) return Math.round(v).toLocaleString();
  if (v >= 10) return v.toFixed(1);
  if (v >= 1) return v.toFixed(2);
  return v.toPrecision(2);
}

// vendor/crafted-exile/src/sim.ts
var inRange = (v, c) => c === void 0 || (Array.isArray(c) ? v >= c[0] && v <= c[1] : v === c);
function modMatches(gd, it, idx, c) {
  const r = it.mods[idx];
  if (r.un || r.m < 0) return false;
  if (c.any) return c.any.some((x) => modMatches(gd, it, idx, x)); // Codex: "um destes serve"
  const m = gd.mods[r.m];
  if (c.family && !m.f.includes(c.family)) return false;
  if (c.id && !m.id.startsWith(c.id)) return false;
  if (c.norm !== void 0 && gd.norm(r.m) !== c.norm) return false;
  if (c.text && !m.t.toLowerCase().includes(c.text.toLowerCase())) return false;
  if (c.side && m.g !== c.side) return false;
  if (c.minLevel && m.l < c.minLevel) return false;
  if (c.minTier) {
    const t = gd.tier(gd.bases[it.base].p, r.m);
    if (!t || t.tier > c.minTier) return false;
  }
  if (c.min !== void 0 && Math.abs(r.v[0] ?? 0) < c.min) return false;
  return true;
}
function satisfies(gd, it, t) {
  const idx = it.mods.map((_, i) => i);
  const used = /* @__PURE__ */ new Set();
  for (const c of t.all ?? []) {
    const i = idx.find((k) => !used.has(k) && modMatches(gd, it, k, c));
    if (i === void 0) return false;
    used.add(i);
  }
  if (t.any?.length) {
    const n = t.any.filter((c) => idx.some((k) => !used.has(k) && modMatches(gd, it, k, c))).length;
    if (n < (t.atLeast ?? 1)) return false;
  }
  for (const c of t.none ?? []) if (idx.some((k) => modMatches(gd, it, k, c))) return false;
  return true;
}
function condMatches(gd, it, c) {
  if (!c) return true;
  if (c.rarity && !(Array.isArray(c.rarity) ? c.rarity : [c.rarity]).includes(it.rarity)) return false;
  const [p, s] = counts(gd, it);
  const [mp, ms] = maxAffixes(gd, it);
  if (!inRange(it.mods.length, c.mods)) return false;
  if (!inRange(p, c.prefixes)) return false;
  if (!inRange(s, c.suffixes)) return false;
  if (c.openPrefix !== void 0 && p < mp !== c.openPrefix) return false;
  if (c.openSuffix !== void 0 && s < ms !== c.openSuffix) return false;
  if (c.has && !satisfies(gd, it, c.has)) return false;
  if (c.lacks && satisfies(gd, it, c.lacks)) return false;
  if (c.unrevealed !== void 0 && it.mods.some((r) => r.un) !== c.unrevealed) return false;
  if (c.not && condMatches(gd, it, c.not)) return false;
  return true;
}
function startItem(eng, s) {
  if (s.start) return parseItemText(eng.gd, s.start).item;
  const b = eng.gd.findBase(s.base);
  if (b === void 0) throw new Error("Unknown base: " + s.base);
  return newItem(eng.gd, b, s.ilvl ?? 82);
}
function runOnce(eng, s, seed, start) {
  const ses = new CraftSession(eng, start ?? startItem(eng, s), seed);
  ses.fast = true;
  const max = s.maxActions ?? 1e3;
  for (let k = 0; k < max; k++) {
    if (satisfies(eng.gd, ses.item, s.target)) return { session: ses, success: true };
    const rule = s.rules.find((r) => condMatches(eng.gd, ses.item, r.if) && !ses.check(r.use, r.omens ?? []));
    if (!rule) break;
    const extra = {};
    if (rule.use === "reveal") {
      const opts = ses.revealChoices();
      let pick = typeof rule.pick === "number" ? rule.pick : 0;
      if (rule.pick === "best" || rule.pick === void 0) {
        let bestScore = -1;
        opts.forEach((mi, i) => {
          const tmp = ses.preview("reveal", rule.omens ?? [], { p: i });
          if (!tmp) return;
          const sc = scoreTarget(eng.gd, tmp, s.target);
          if (sc > bestScore) {
            bestScore = sc;
            pick = i;
          }
          void mi;
        });
      }
      extra.p = pick;
    }
    const cdef = eng.byId.get(rule.use);
    if (cdef?.interactiveMod) {
      const it = ses.item;
      const conds = [...s.target.all ?? [], ...s.target.any ?? []];
      let best = -1, bestScore = Infinity;
      it.mods.forEach((_, i) => {
        if (cdef.interactiveMod(eng.gd, it, i)) return;
        const useful = conds.some((c) => modMatches(eng.gd, it, i, c));
        const t = eng.gd.tier(eng.gd.bases[it.base].p, it.mods[i].m)?.tier ?? 9;
        const sc = (useful ? 1e3 : 0) - t;
        if (sc < bestScore) {
          bestScore = sc;
          best = i;
        }
      });
      extra.p = typeof rule.pick === "number" ? rule.pick : best;
    }
    ses.apply(rule.use, rule.omens ?? [], extra);
  }
  return { session: ses, success: satisfies(eng.gd, ses.item, s.target) };
}
function scoreTarget(gd, it, t) {
  const conds = [...t.all ?? [], ...t.any ?? []];
  if (!conds.length) return 0;
  let n = 0;
  for (const c of conds) if (it.mods.some((_, i) => modMatches(gd, it, i, c))) n++;
  return n / conds.length;
}
function runStrategy(eng, s, opts = {}) {
  const runs = opts.runs ?? 1e3;
  const prices = opts.prices ?? DEFAULT_PRICES;
  const master = makeRng(opts.seed ?? 1, 0, 7);
  const start = startItem(eng, s);
  let succ = 0, actions = 0, spent = 0;
  const costs = [];
  const usage = {};
  const examples = [];
  for (let r = 0; r < runs; r++) {
    const { session, success } = runOnce(eng, s, master.next() * 2 ** 32 >>> 0, start);
    const pc = session.pathCost();
    for (const [k, v] of Object.entries(pc)) usage[k] = (usage[k] ?? 0) + v;
    const c = totalCost(prices, pc).ex;
    costs.push(c);
    spent += c;
    actions += session.steps.length;
    if (success) {
      succ++;
      if (examples.length < (opts.keepExamples ?? 3)) examples.push(session.item);
    }
  }
  costs.sort((a, b) => a - b);
  for (const k of Object.keys(usage)) usage[k] /= runs;
  return {
    runs,
    successes: succ,
    successRate: succ / runs,
    avgActions: actions / runs,
    avgCostEx: spent / runs,
    costPerSuccessEx: succ ? spent / succ : Infinity,
    p50CostEx: costs[Math.floor(runs * 0.5)] ?? 0,
    p90CostEx: costs[Math.floor(runs * 0.9)] ?? 0,
    avgUsage: usage,
    examples
  };
}

// vendor/crafted-exile/src/probability.ts
function addChances(gd, it, o = {}) {
  const sides = o.sides ?? openSides(gd, it);
  const el = eligibleMods(gd, it, { ...o, sides });
  const total = el.reduce((s, [, w]) => s + w, 0);
  return el.map(([mod, weight]) => ({ mod, weight, chance: total ? weight / total : 0, side: gd.mods[mod].g === "prefix" ? 0 : 1 })).sort((a, b) => b.chance - a.chance);
}
function fullPool(gd, it, minLevel = 0) {
  const page = gd.page(it.base);
  const fams = /* @__PURE__ */ new Set();
  for (const r of it.mods) if (r.m >= 0) gd.mods[r.m].f.forEach((f) => fams.add(f));
  const rows = [];
  let tp = 0, ts = 0;
  for (const [i, w] of page.pool) {
    const m = gd.mods[i];
    if (m.l > it.ilvl || m.l < minLevel) continue;
    if (m.g !== "prefix" && m.g !== "suffix") continue;
    const side = m.g === "prefix" ? 0 : 1;
    rows.push({ mod: i, weight: w, chance: 0, side });
    if (!m.f.some((f) => fams.has(f))) side ? ts += w : tp += w;
  }
  for (const r of rows) {
    const blocked = gd.mods[r.mod].f.some((f) => fams.has(f));
    r.chance = blocked ? 0 : r.weight / ((r.side ? ts : tp) + 0 || 1);
  }
  return rows;
}

// vendor/crafted-exile/src/runes.ts
var cache = /* @__PURE__ */ new Map();
var localCands = /* @__PURE__ */ new WeakMap();
function candidates(gd, pageKey) {
  const page = gd.raw.pages[pageKey];
  const own = [...new Set(page.pool.map(([i]) => i))];
  let loc = localCands.get(gd);
  if (!loc) {
    loc = [];
    gd.mods.forEach((m, i) => {
      if (m.s?.some(([id]) => id.startsWith("local_"))) loc.push(i);
    });
    localCands.set(gd, loc);
  }
  return [own, loc];
}
function runeRolls(gd, pageKey, rune) {
  const key = pageKey + "|" + rune;
  const hit = cache.get(key);
  if (hit) return hit;
  const text = gd.raw.pages[pageKey]?.sock?.[rune] ?? "";
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const out = [];
  const [own, loc] = candidates(gd, pageKey);
  let i = 0;
  while (i < lines.length) {
    let found = null;
    for (const list of [own, loc]) {
      for (const m of list) {
        const n = gd.mods[m].t.split("\n").filter((l) => l.trim()).length;
        if (!n) continue;
        const v = tryMatch(gd, m, lines, i);
        if (!v) continue;
        if (!found || n > found.n) found = { m, v, n };
      }
      if (found) break;
    }
    if (found) {
      out.push({ m: found.m, v: found.v.map((x, k) => x ?? gd.mods[found.m].r[k]?.[1] ?? 0) });
      i += found.n;
    } else i++;
  }
  cache.set(key, out);
  return out;
}
function socketedRolls(gd, it) {
  const p = gd.bases[it.base].p;
  return (it.runes ?? []).flatMap((r) => runeRolls(gd, p, r));
}

// vendor/crafted-exile/src/props.ts
function computeProps(gd, it) {
  const b = gd.bases[it.base];
  const pr = b.pr ?? {};
  const st = {};
  for (const r of [...it.implicits, ...it.mods, ...it.enchants]) {
    for (const [k, v] of Object.entries(statValues(gd, r))) st[k] = (st[k] ?? 0) + v;
  }
  const sockMult = 1 + (st["local_socketed_items_effect_+%"] ?? 0) / 100;
  for (const r of socketedRolls(gd, it)) {
    for (const [k, v] of Object.entries(statValues(gd, r))) st[k] = (st[k] ?? 0) + v * sockMult;
  }
  const props = [];
  const q = it.quality || 0;
  const cat = b.cat;
  const val = (o) => typeof o === "object" && o ? o.max ?? o.min ?? 0 : o ?? 0;
  const defInc = (k) => (st[k] ?? 0) + (st["local_armour_and_evasion_+%"] && (k.includes("physical") || k.includes("evasion")) ? st["local_armour_and_evasion_+%"] : 0) + (st["local_armour_and_energy_shield_+%"] && (k.includes("physical") || k.includes("energy")) ? st["local_armour_and_energy_shield_+%"] : 0) + (st["local_evasion_and_energy_shield_+%"] && (k.includes("evasion") || k.includes("energy")) ? st["local_evasion_and_energy_shield_+%"] : 0) + (st["local_armour_and_evasion_and_energy_shield_+%"] ?? 0);
  const def = (label, baseV, flatK, incK) => {
    if (!baseV) return;
    const flat = st[flatK] ?? 0;
    const inc = defInc(incK) + (cat === "armour" ? q : 0);
    const v = Math.round((baseV + flat) * (1 + inc / 100));
    props.push({ label, value: String(v), aug: v !== baseV });
  };
  if (pr.block) props.push({ label: "Block chance", value: `${pr.block + (st["local_additional_block_chance_%"] ?? 0)}%`, aug: !!st["local_additional_block_chance_%"] });
  def("Armour", val(pr.armour), "local_base_physical_damage_reduction_rating", "local_physical_damage_reduction_rating_+%");
  def("Evasion Rating", val(pr.evasion), "local_base_evasion_rating", "local_evasion_rating_+%");
  def("Energy Shield", val(pr.energy_shield), "local_energy_shield", "local_energy_shield_+%");
  if (val(pr.ward)) def("Runic Ward", val(pr.ward), "local_ward", "local_ward_+%");
  if (pr.movement_speed) props.push({ label: "Movement Speed", value: `${pr.movement_speed / 100}%`, aug: false });
  if (pr.physical_damage_max) {
    const inc = (st["local_physical_damage_+%"] ?? 0) + q;
    const lo = Math.round((pr.physical_damage_min + (st["local_minimum_added_physical_damage"] ?? 0)) * (1 + inc / 100));
    const hi = Math.round((pr.physical_damage_max + (st["local_maximum_added_physical_damage"] ?? 0)) * (1 + inc / 100));
    props.push({ label: "Physical Damage", value: `${lo}-${hi}`, aug: lo !== pr.physical_damage_min || hi !== pr.physical_damage_max });
    const ele = [];
    for (const [el, col] of [["fire", "#d9532b"], ["cold", "#3f88d9"], ["lightning", "#e6d24a"]]) {
      const a = st[`local_minimum_added_${el}_damage`], z = st[`local_maximum_added_${el}_damage`];
      if (a || z) ele.push([`${Math.round(a ?? 0)}-${Math.round(z ?? 0)}`, col]);
    }
    if (ele.length) props.push({ label: "Elemental Damage", value: ele.map((e) => e[0]).join(", "), aug: true, color: ele.length === 1 ? ele[0][1] : void 0 });
    const ca = st["local_minimum_added_chaos_damage"], cz = st["local_maximum_added_chaos_damage"];
    if (ca || cz) props.push({ label: "Chaos Damage", value: `${Math.round(ca)}-${Math.round(cz)}`, aug: true, color: "#d02090" });
    const crit = (pr.critical_strike_chance ?? 0) / 100 + (st["local_critical_strike_chance"] ?? 0) / 100;
    if (crit) props.push({ label: "Critical Hit Chance", value: `${crit.toFixed(2)}%`, aug: !!st["local_critical_strike_chance"] });
    if (pr.attack_time) {
      const aps = 1e3 / pr.attack_time * (1 + (st["local_attack_speed_+%"] ?? 0) / 100);
      props.push({ label: "Attacks per Second", value: aps.toFixed(2), aug: !!st["local_attack_speed_+%"] });
    }
    if (pr.reload_time) props.push({ label: "Reload Time", value: (pr.reload_time / 1e3).toFixed(2), aug: false });
  }
  if (pr.life_per_use) props.push({ label: "Recovers", value: `${pr.life_per_use} Life over ${(pr.duration / 10).toFixed(2)} seconds`, aug: false });
  if (pr.mana_per_use) props.push({ label: "Recovers", value: `${pr.mana_per_use} Mana over ${(pr.duration / 10).toFixed(2)} seconds`, aug: false });
  if (pr.charges_per_use) props.push({ label: "Consumes", value: `${pr.charges_per_use} of ${pr.charges_max} Charges on use`, aug: false });
  const rq = b.rq ?? {};
  let lvl = rq.level ?? 0;
  for (const r of it.mods) if (r.m >= 0) lvl = Math.max(lvl, Math.floor(gd.mods[r.m].l * 0.8));
  const parts = [];
  if (lvl) parts.push(`Level ${lvl}`);
  const attrMul = 1 + (st["local_attribute_requirements_+%"] ?? 0) / 100;
  if (rq.strength) parts.push(`${Math.round(rq.strength * attrMul)} Str`);
  if (rq.dexterity) parts.push(`${Math.round(rq.dexterity * attrMul)} Dex`);
  if (rq.intelligence) parts.push(`${Math.round(rq.intelligence * attrMul)} Int`);
  return { props, reqs: parts.length ? "Requires: " + parts.join(", ") : "" };
}

// vendor/crafted-exile/src/optimizer.ts
function modSatisfies(gd, base, mi, c) {
  const it = { base, ilvl: 100, rarity: "rare", quality: 0, implicits: [], mods: [{ m: mi, v: gd.mods[mi].r.map((r) => r[1]) }], enchants: [] };
  return modMatches(gd, it, 0, c);
}
function analyseTarget(gd, base, ilvl, t) {
  const page = gd.page(base);
  const problems = [];
  const sideW = [0, 0];
  for (const [i, w] of page.pool) if (gd.mods[i].l <= ilvl) sideW[gd.mods[i].g === "prefix" ? 0 : 1] += w;
  const infos = t.conds.map((cond) => {
    const fromPool = page.pool.filter(([i]) => gd.mods[i].l <= ilvl && modSatisfies(gd, base, i, cond));
    const fromDes = page.des.filter(([i]) => gd.mods[i].l <= ilvl && modSatisfies(gd, base, i, cond));
    const mods = [...fromPool.map(([i]) => i), ...fromDes.map(([i]) => i)];
    const sides = new Set(mods.map((i) => gd.mods[i].g === "prefix" ? 0 : 1));
    const side = sides.size === 1 ? [...sides][0] : -1;
    const ess = Object.entries(page.ess).filter(([, mi]) => modSatisfies(gd, base, mi, cond)).map(([n]) => n);
    const w = fromPool.reduce((s, [, x]) => s + x, 0);
    if (!mods.length) problems.push(`Nothing on this base/item level can roll: ${describeCond(gd, cond)}`);
    return {
      cond,
      side,
      mods,
      desecratedOnly: !fromPool.length && fromDes.length > 0,
      magicEss: ess.filter((n) => essenceKind(n) === "magic"),
      rareEss: ess.filter((n) => essenceKind(n) === "rare"),
      chance: side >= 0 ? w / (sideW[side] || 1) : 0
    };
  });
  const [mp, ms] = gd.bases[base].cat === "jewel" ? [2, 2] : [3, 3];
  if (infos.filter((x) => x.side === 0).length > mp) problems.push(`Target needs more than ${mp} prefixes`);
  if (infos.filter((x) => x.side === 1).length > ms) problems.push(`Target needs more than ${ms} suffixes`);
  return { infos, problems };
}
function resolveText(gd, base, text, minTier) {
  const q = text.toLowerCase();
  let best = null;
  for (const [i] of gd.page(base).pool) {
    const m = gd.mods[i];
    if (!m.t.toLowerCase().includes(q)) continue;
    if (!best || m.t.length < best.t.length) best = { t: m.t, f: m.f[0], g: m.g, i };
  }
  if (!best) return { text, minTier };
  return { family: best.f, norm: gd.norm(best.i), side: best.g === "prefix" ? "prefix" : "suffix", minTier };
}
function describeCond(gd, c) {
  if (c.any) return c.any.map((x) => describeCond(gd, x)).join(" / ");
  const what = (c.text ?? c.norm ?? c.family ?? c.id ?? "modifier").replace(/\{\d+\}/g, "#").replace(/\n/g, " / ");
  return `${what}${c.minTier ? ` (tier ${c.minTier} or better)` : ""}`;
}
function targetFromItem(gd, it, tierSlack = 0) {
  const page = gd.bases[it.base].p;
  const conds = [];
  for (const r of it.mods) {
    if (r.m < 0) continue;
    const m = gd.mods[r.m];
    const t = gd.tier(page, r.m);
    conds.push({
      family: m.f[0],
      norm: gd.norm(r.m),
      side: m.g === "prefix" ? "prefix" : m.g === "suffix" ? "suffix" : void 0,
      minTier: t ? Math.min(t.of, t.tier + tierSlack) : void 0
    });
  }
  return { conds };
}
function assign(gd, it, infos) {
  const good = /* @__PURE__ */ new Set();
  const unmet = [];
  for (const ci of [...infos].sort((a, b) => a.mods.length - b.mods.length)) {
    const i = it.mods.findIndex((r, k) => !good.has(k) && !r.un && r.m >= 0 && modMatches(gd, it, k, ci.cond));
    if (i >= 0) good.add(i);
    else unmet.push(ci);
  }
  return { good, unmet };
}
var SIDE_OMEN = {
  exalt: ["sinistral_exaltation", "dextral_exaltation"],
  regal: ["sinistral_coronation", "dextral_coronation"],
  annul: ["sinistral_annulment", "dextral_annulment"],
  chaos: ["sinistral_erasure", "dextral_erasure"],
  ess: ["sinistral_crystallisation", "dextral_crystallisation"],
  bone: ["sinistral_necromancy", "dextral_necromancy"]
};
var BONES = { weapon: "preserved_jawbone", quiver: "preserved_jawbone", armour: "preserved_rib", jewellery: "preserved_collarbone", jewel: "preserved_cranium" };
function forgeMaterial(gd, base, kind) {
  const b = gd.bases[base];
  if (b.c === "Jewel") return "raw_bloodstone";
  if (b.c === "Ring" || b.c === "Amulet") return ["vermilion_gold", "auric_gold", "eternal_gold"][kind - 1];
  if (b.cat === "armour" || b.c === "Belt") return ["scarlet_hide", "incurable_hide", "undying_hide"][kind - 1];
  return ["crimson_iron", "sanguine_iron", "sovereign_iron"][kind - 1];
}
// Codex: P.own = item que a pessoa só tem um. Descartar não é uma opção: o plano para ali.
// P.safe = também para antes de qualquer moeda que possa tirar um mod do alvo que já está no item.
function nextAction(eng, it, infos, P) {
  if (P.own && P.frac && it.mods.some((r) => r.fr)) P = { ...P, frac: 0 }; // já travou um: segue sem tentar outro
  // o mod do osso veio ruim: tira ele com Omen of Light antes de gastar outro espaço
  if (P.own && P.lightFirst && P.light && P.bone && it.rarity === "rare" && it.mods.some((r) => r.ds && !r.un && !r.fr)) {
    const { good, unmet } = assign(eng.gd, it, infos);
    if (unmet.length && it.mods.some((r, i) => r.ds && !r.un && !good.has(i)) && !eng.check(it, "annul", ["light"])) return { c: "annul", o: ["light"] };
  }
  const a = pickAction(eng, it, infos, P);
  if (P.own && a?.c === "rebase") return null;
  return P.safe && a && riskOf(eng.gd, it, infos, a) > 0 ? null : a;
}
// Chance de a moeda tirar um mod do alvo que já está no item.
function riskOf(gd, it, infos, a) {
  const kind = a.c.replace(/^[gp](?=chaos$)/, "");
  const rareEss = a.c.startsWith("ess:") && it.rarity === "rare";
  if (kind !== "chaos" && kind !== "annul" && !rareEss) return 0;
  const { good } = assign(gd, it, infos), o = a.o ?? [];
  let c = it.mods.map((_, i) => i).filter((i) => !it.mods[i].fr);
  if (o.includes("light")) return 0;
  const side = o.some((x) => x.startsWith("sinistral")) ? 0 : o.some((x) => x.startsWith("dextral")) ? 1 : -1;
  if (side >= 0) c = c.filter((i) => sideOf(gd, it.mods[i]) === side);
  if (o.includes("whittling")) { const lv = (i) => it.mods[i].m >= 0 ? gd.mods[it.mods[i].m].l : 0, lo = Math.min(...c.map(lv)); c = c.filter((i) => lv(i) === lo); }
  return c.length ? c.filter((i) => good.has(i)).length / c.length : 0;
}
function pickAction(eng, it, infos, P) {
  const gd = eng.gd;
  if (it.corrupted || it.sanctified || it.mirrored) return null;
  const { good, unmet } = assign(gd, it, infos);
  if (!unmet.length) return null;
  const ok = (a) => {
    if (a.o && P.ban?.length) {
      const o = a.o.filter((x) => !P.ban.includes(x));
      a = { ...a, o: o.length ? o : void 0 };
    }
    return eng.check(it, a.c, a.o ?? []) ? null : a;
  };
  const t = P.tier;
  const junkIdx = it.mods.map((_, i) => i).filter((i) => !good.has(i) && !it.mods[i].fr);
  const sideOfIdx = (i) => sideOf(gd, it.mods[i]);
  if (it.rarity === "normal") {
    if (P.start === "alch") return ok({ c: "alch" });
    if (P.start.startsWith("ess:")) return ok({ c: "transmute" });
    return ok({ c: P.start });
  }
  if (it.rarity === "magic") {
    const essName = P.start.startsWith("ess:") ? P.start.slice(4) : null;
    if (essName) {
      const em = gd.page(it.base).ess[essName];
      const ef = em !== void 0 ? gd.mods[em].f : [];
      it.mods.forEach((r, i) => {
        if (r.m >= 0 && gd.mods[r.m].f.some((f) => ef.includes(f)) && !junkIdx.includes(i)) {
          junkIdx.push(i);
          good.delete(i);
        }
      });
    }
    if (junkIdx.length && P.rebase) {
      if (!P.aug1) return { c: "rebase" };
      if (it.mods.length === 1) return ok({ c: t + "aug" }) ?? ok({ c: "aug" }) ?? { c: "rebase" };
      if (good.size < P.magicGood) return { c: "rebase" };
      junkIdx.length = 0;
    }
    if (junkIdx.length) {
      const js = sideOfIdx(junkIdx[0]);
      const o2 = P.omRem && good.size > 0 && js >= 0 ? [SIDE_OMEN.annul[js]] : void 0;
      if (good.size === 0 && it.mods.length === 1 && !essName) return ok({ c: t + "aug" }) ?? ok({ c: "annul" });
      return ok({ c: "annul", o: o2 });
    }
    if (it.mods.length < 2 && good.size < P.magicGood && unmet.some((u2) => u2.side === -1 || openSideMagic(gd, it, u2.side))) return ok({ c: t + "aug" }) ?? ok({ c: "aug" });
    if (essName) {
      const a = ok({ c: "ess:" + essName });
      if (a) return a;
    }
    const needSides = new Set(unmet.map((u2) => u2.side));
    let o;
    if (P.omens && needSides.size === 1 && !needSides.has(-1)) o = [SIDE_OMEN.regal[[...needSides][0]]];
    return ok({ c: t + "regal", o }) ?? ok({ c: "regal", o }) ?? ok({ c: "regal" });
  }
  if (it.rarity !== "rare") return null;
  if (P.start === "alch" && P.rebase && good.size < P.alchKeep && it.mods.length === 4 && !it.mods.some((r) => r.fr)) return { c: "rebase" };
  const [mp, ms] = maxAffixes(gd, it);
  const [p, s] = counts(gd, it);
  const open = [p < mp, s < ms];
  if (it.mods.some((r) => r.un)) return ok({ c: "reveal", p: -1 });
  if (P.frac && it.mods.some((r, i) => r.fr && !r.fm && !good.has(i))) return { c: "rebase" };
  if (P.frac && good.size >= P.frac && !it.mods.some((r) => r.fr)) {
    const a = ok({ c: "fracture" });
    if (a) return a;
  }
  const marked = it.mods.some((r) => r.fm && r.fm < 4);
  if (P.forge && !it.mods.some((r) => r.fr) && (marked || unmet.length <= P.forgeAt)) {
    const mat = forgeMaterial(gd, it.base, P.forge);
    const need = new Set(unmet.filter((u2) => !u2.desecratedOnly).map((u2) => u2.side));
    const j = junkIdx.find((i) => it.mods[i].m >= 0 && !it.mods[i].fm && (need.has(-1) || need.has(sideOfIdx(i))));
    if (j !== void 0 && need.size) {
      const a = ok({ c: mat, p: j });
      if (a) return { ...a, p: j };
    }
    if (marked) return ok({ c: "reforge" });
  }
  const addable = unmet.filter((u2) => u2.side === -1 ? open[0] || open[1] : open[u2.side]);
  if (addable.length) {
    const u2 = addable[0];
    if (u2.desecratedOnly) {
      const bone2 = BONES[gd.bases[it.base].cat];
      if (bone2 && !it.mods.some((r) => r.ds)) {
        const o2 = P.omens && u2.side >= 0 && open[0] && open[1] ? [SIDE_OMEN.bone[u2.side]] : void 0;
        const a = ok({ c: bone2, o: o2 });
        if (a) return a;
      }
    }
    if (P.bone && unmet.length <= (P.boneAt ?? 1) && !it.mods.some((r) => r.ds)) {
      const base = BONES[gd.bases[it.base].cat], id = base && (P.bone === "ancient" ? base.replace("preserved", "ancient") : base);
      const steer = P.boneOm && u2.side >= 0 && open[0] && open[1] && !unmet.some((x) => x.side !== u2.side);
      const a = id && eng.byId.has(id) ? ok({ c: id, o: steer ? [SIDE_OMEN.bone[u2.side]] : void 0 }) : null;
      if (a) return a;
    }
    const otherOpen = u2.side >= 0 && open[u2.side === 1 ? 0 : 1];
    const otherNeeds = unmet.some((x) => x !== u2 && x.side !== u2.side);
    const o = P.omens && u2.side >= 0 && otherOpen && !otherNeeds ? [SIDE_OMEN.exalt[u2.side]] : void 0;
    if (P.rareEss && u2.rareEss.length && junkIdx.length) {
      const js = sideOfIdx(junkIdx[0]);
      const allJunkOneSide = js >= 0 && junkIdx.every((i) => sideOfIdx(i) === js) && ![...good].some((i) => sideOfIdx(i) === js);
      const a = ok({ c: "ess:" + u2.rareEss[0], o: P.omRem && allJunkOneSide ? [SIDE_OMEN.ess[js]] : void 0 });
      if (a) return a;
    }
    return ok({ c: t + "exalt", o }) ?? ok({ c: "exalt", o }) ?? ok({ c: "exalt" });
  }
  const u = unmet[0];
  const sideNeeded = u.side === -1 ? junkIdx.length ? sideOfIdx(junkIdx[0]) : 0 : u.side;
  const junkHere = junkIdx.filter((i) => sideOfIdx(i) === sideNeeded);
  if (!junkHere.length) return P.scrap || P.forge ? { c: "rebase" } : null;
  const goodHere = [...good].some((i) => sideOfIdx(i) === sideNeeded);
  if (P.scrap && good.size < P.scrap) return { c: "rebase" };
  if (P.light && P.bone && junkHere.some((i) => it.mods[i].ds)) {
    const a = ok({ c: "annul", o: ["light"] });
    if (a?.o) return a;
  }
  const so = P.omRem ? sideNeeded : void 0;
  if (P.rareEss && u.rareEss.length) {
    const a = ok({ c: "ess:" + u.rareEss[0], o: so !== void 0 ? [SIDE_OMEN.ess[so]] : void 0 });
    if (a) return a;
  }
  if (P.remove === "whittle") {
    const cand = it.mods.map((_, i) => i).filter((i) => !it.mods[i].fr && sideOfIdx(i) === sideNeeded);
    const lvl = (i) => it.mods[i].m >= 0 ? gd.mods[it.mods[i].m].l : 0;
    const lo = Math.min(...cand.map(lvl));
    if (cand.filter((i) => lvl(i) === lo).every((i) => !good.has(i))) {
      const o = ["whittling", ...so !== void 0 ? [SIDE_OMEN.chaos[so]] : []];
      const a = ok({ c: P.chaosTier + "chaos", o }) ?? ok({ c: "chaos", o });
      if (a) return a;
    }
  }
  if (P.remove === "annul" || P.remove === "whittle" && goodHere) {
    return ok({ c: "annul", o: so !== void 0 ? [SIDE_OMEN.annul[so]] : void 0 }) ?? ok({ c: "annul" });
  }
  return ok({ c: P.chaosTier + "chaos", o: so !== void 0 ? [SIDE_OMEN.chaos[so]] : void 0 }) ?? ok({ c: "chaos" });
}
function openSideMagic(gd, it, side) {
  const [p, s] = counts(gd, it);
  return side === 0 ? p < 1 : s < 1;
}
function runPlan(eng, start, infos, P, seed, maxActions = 1500, prices, costCap = Infinity, fast = true) {
  const ses = new CraftSession(eng, start, seed);
  ses.fast = fast;
  let cost = 0;
  const priceCache = /* @__PURE__ */ new Map();
  const pr = (n) => {
    let v = priceCache.get(n);
    if (v === void 0) {
      v = prices ? priceOf(prices, n) ?? 0 : 0;
      priceCache.set(n, v);
    }
    return v;
  };
  for (let k = 0; k < maxActions; k++) {
    if (cost > costCap) break;
    const a = nextAction(eng, ses.item, infos, P);
    if (!a) break;
    const extra = {};
    if (a.p !== void 0 && a.c !== "reveal") extra.p = a.p;
    if (a.c === "reveal") {
      const opts = ses.revealChoices();
      const { unmet } = assign(eng.gd, ses.item, infos);
      let pick = 0;
      opts.forEach((mi, i) => {
        if (unmet.some((u) => u.mods.includes(mi))) pick = i;
      });
      extra.p = pick;
    }
    try {
      const st = ses.apply(a.c, a.o ?? [], extra);
      if (prices) for (const u of st.used) cost += pr(u);
    } catch {
      break;
    }
  }
  const success = assign(eng.gd, ses.item, infos).unmet.length === 0;
  return { session: ses, success };
}
function evaluate(eng, start, infos, P, runs, seed, prices, maxActions = 1500, costCap = Infinity) {
  const rng = makeRng(seed, 0, 99);
  let succ = 0, spent = 0, actions = 0;
  const costs = [];
  const usage = {};
  const missing = /* @__PURE__ */ new Set();
  let sampleSeed;
  const basePrice = start.rarity === "normal" ? priceOf(prices, "Fresh base") ?? 0 : 0;
  for (let r = 0; r < runs; r++) {
    const sd = rng.next() * 2 ** 32 >>> 0;
    const { session, success } = runPlan(eng, start, infos, P, sd, maxActions, prices, costCap);
    const pc = session.pathCost();
    const tc = totalCost(prices, pc);
    for (const k of tc.missing) missing.add(k);
    const c = tc.ex + basePrice;
    spent += c;
    actions += session.steps.length;
    for (const [k, v] of Object.entries(pc)) usage[k] = (usage[k] ?? 0) + v;
    if (success) {
      succ++;
      costs.push(c);
      if (sampleSeed === void 0) sampleSeed = sd;
    }
  }
  costs.sort((a, b) => a - b);
  const per = succ ? 1 / succ : 0;
  for (const k of Object.keys(usage)) usage[k] *= per;
  return {
    params: P,
    label: labelFor(eng.gd, P),
    steps: describePlan(eng.gd, P, infos),
    runs,
    successRate: succ / runs,
    costPerSuccessEx: succ ? spent / succ : Infinity,
    medianEx: costs[Math.floor(costs.length / 2)] ?? Infinity,
    p90Ex: costs[Math.floor(costs.length * 0.9)] ?? Infinity,
    avgActions: actions / runs,
    avgUsage: usage,
    sampleSeed,
    costs,
    spent,
    missing: [...missing]
  };
}
function candidates2(gd, base, info, quick = false, prices, ilvl = 82) {
  const priced = (n2) => !prices || priceOf(prices, n2) !== void 0;
  const ban = Object.values(SIDE_OMEN).flat().filter((o) => !priced(OMEN_BY_ID.get(o).name));
  if (!priced("Omen of Whittling")) ban.push("whittling");
  const n = info.infos.length;
  const starts = ["transmute", "alch"];
  const essSeen = /* @__PURE__ */ new Set();
  for (const ci of info.infos) for (const e of ci.magicEss) if (!essSeen.has(e) && priced(e)) {
    essSeen.add(e);
    starts.push(`ess:${e}`);
  }
  if (!quick) starts.push("ptransmute");
  const anyRareEss = info.infos.some((ci) => ci.rareEss.some(priced));
  const canWhittle = !ban.includes("whittling");
  const forges = [[0, 0]];
  const cls = gd.bases[base];
  if (cls.cat !== "flask" && cls.cat !== "charm" && info.infos.some((c) => !c.desecratedOnly)) {
    for (const k of [1, 2, 3]) {
      if (k === 1 && ilvl > 64) continue;
      if (cls.c === "Jewel" && k > 1) continue;
      const def = forgeMaterial(gd, base, k);
      const nm = FORGE_NAME[def];
      if (!priced(nm)) continue;
      forges.push([k, 1]);
      if (n > 1) forges.push([k, 2]);
      if (n > 2 && k === 1) forges.push([k, 3]);
    }
  }
  const scraps = [.../* @__PURE__ */ new Set([0, n, Math.max(1, n - 1)])];
  const out = [];
  const omenSets = [[true, false], [false, false], [true, true]];
  for (const start of starts) for (const tier of quick ? ["", "g"] : ["", "g", "p"]) {
    if (tier && !priced(tier === "g" ? "Greater Exalted Orb" : "Perfect Exalted Orb")) continue;
    for (const [omens, omRem] of omenSets) for (const [forge, forgeAt] of forges) for (const scrap of scraps) {
      const removals = scrap >= n ? [["annul", ""]] : [["annul", ""], ["chaos", ""]];
      if (scrap < n && canWhittle && !quick) removals.push(["whittle", ""]);
      if (scrap < n && tier && !quick) removals.push(["chaos", tier]);
      if (scrap >= n && omRem) continue;
      const keeps = start === "alch" ? [[1, false, 1], [1, true, 1], ...n > 1 ? [[1, true, 2]] : []] : [[1, true, 1], ...n > 1 ? [[2, true, 1]] : [], ...quick ? [] : [[1, false, 1]]];
      for (const [remove, chaosTier] of removals) for (const [magicGood, rebase2, alchKeep] of keeps) for (const rareEss of anyRareEss ? [false, true] : [false]) {
        out.push({ start, tier, chaosTier, omens, omRem, ban, remove, magicGood, rareEss, rebase: rebase2, alchKeep, scrap, forge, forgeAt });
      }
    }
  }
  return out;
}
var FORGE_NAME = {
  raw_bloodstone: "Raw Bloodstone",
  vermilion_gold: "Vermilion Gold",
  auric_gold: "Auric Gold",
  eternal_gold: "Eternal Gold",
  scarlet_hide: "Scarlet Hide",
  incurable_hide: "Incurable Hide",
  undying_hide: "Undying Hide",
  crimson_iron: "Crimson Iron",
  sanguine_iron: "Sanguine Iron",
  sovereign_iron: "Sovereign Iron"
};
function* optimiseSteps(eng, req) {
  const gd = eng.gd;
  const prices = req.prices ?? DEFAULT_PRICES;
  const info = analyseTarget(gd, req.base, req.ilvl, req.target);
  if (info.problems.length) throw new Error(info.problems.join("\n"));
  const start = req.start ?? newItem(gd, req.base, req.ilvl);
  let pool = candidates2(gd, req.base, info, req.quick, prices, req.ilvl).map((params) => ({ params, res: null }));
  const rounds = req.quick ? [12, 80] : [16, 80, 400];
  const keep = [0.2, 0.25, 1];
  const total = pool.length + Math.ceil(pool.length * keep[0]) + Math.ceil(pool.length * keep[0] * keep[1]);
  let done = 0;
  let bestCost = Infinity;
  for (let r = 0; r < rounds.length; r++) {
    for (const c of pool) {
      const cap = isFinite(bestCost) && r < rounds.length - 1 ? bestCost * 12 : Infinity;
      c.res = evaluate(eng, start, info.infos, c.params, rounds[r], (req.seed ?? 1) + r * 7919, prices, 2500, cap);
      if (r > 0 || c.res.successRate >= 0.5) bestCost = Math.min(bestCost, c.res.costPerSuccessEx);
      done++;
      if (done % 4 === 0) yield { done, total, best: rank(pool.map((x) => x.res).filter(Boolean)).slice(0, 5) };
    }
    pool = rank(pool.map((x) => x.res)).map((res) => ({ params: res.params, res }));
    if (r < rounds.length - 1) pool = pool.slice(0, Math.max(3, Math.ceil(pool.length * keep[r])));
  }
  return dedupe(rank(pool.map((x) => x.res)));
}
var ROUNDS = { full: { runs: [16, 80, 400], keep: [0.2, 0.25] }, quick: { runs: [12, 80], keep: [0.2] } };
function rankResults(list) {
  return dedupe(rank(list));
}
function optimise(eng, req) {
  const g = optimiseSteps(eng, req);
  for (; ; ) {
    const n = g.next();
    if (n.done) return n.value;
  }
}
function complexity(P) {
  return (P.omens ? 4 : 0) + (P.omRem ? 4 : 0) + (P.forge ? 2 : 0) + (P.scrap ? 0.2 : 0) + (P.tier ? 2 : 0) + (P.chaosTier ? 2 : 0) + (P.rareEss ? 1 : 0) + (P.remove === "whittle" ? 1 : P.remove === "chaos" ? 0.5 : 0) + (P.magicGood - 1) * 0.5;
}
function rank(list) {
  return [...list].sort((a, b) => (a.missing.length ? 1 : 0) - (b.missing.length ? 1 : 0) || a.costPerSuccessEx - b.costPerSuccessEx || b.successRate - a.successRate || complexity(a.params) - complexity(b.params));
}
function dedupe(list) {
  const seen = /* @__PURE__ */ new Set();
  return list.filter((r) => {
    const k = `${r.costPerSuccessEx.toFixed(3)}|${r.successRate}|${r.avgActions.toFixed(2)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
var TIER_NAME = { "": "", g: "Greater ", p: "Perfect " };
function labelFor(gd, P) {
  const s = P.start === "alch" ? "Alchemy" : P.start.startsWith("ess:") ? P.start.slice(4) : P.start === "transmute" ? "Transmute" : P.start === "gtransmute" ? "Greater Transmute" : "Perfect Transmute";
  const rem = P.remove === "annul" ? "annul" : `${TIER_NAME[P.chaosTier].toLowerCase()}${P.remove === "chaos" ? "chaos" : "whittle-chaos"}`;
  void gd;
  const keep = P.start === "alch" ? P.rebase ? ` \xB7 reroll base unless ${P.alchKeep}+ hits` : "" : ` \xB7 ${P.magicGood} on magic${P.rebase ? " (new base when bad)" : ""}`;
  return `${s} \u2192 ${TIER_NAME[P.tier]}exalt${P.omens ? " + omens" : ""} \u2192 ${rem}${P.rareEss ? " + perfect essences" : ""}${keep}`;
}
function describePlan(gd, P, infos) {
  const T = TIER_NAME[P.tier];
  const steps = [];
  const omen = P.omens;
  if (P.start === "alch") {
    steps.push(`Orb of Alchemy on the normal base${P.rebase ? `; if it doesn't roll at least ${P.alchKeep} target modifier${P.alchKeep > 1 ? "s" : ""}, start over on a fresh base` : ""}.`);
  } else {
    const tr = P.start === "gtransmute" ? "Greater Orb of Transmutation" : P.start === "ptransmute" ? "Perfect Orb of Transmutation" : "Orb of Transmutation";
    steps.push(`${tr} on the normal base.`);
    steps.push(P.rebase ? `Make the magic item hold ${P.magicGood === 2 ? "two target modifiers" : "a target modifier"}: ${T}Orb of Augmentation into the empty slot; if anything unwanted rolls, throw it away and transmute a fresh base.` : `Make the magic item hold ${P.magicGood === 2 ? "two target modifiers" : "a target modifier"}: ${T}Orb of Augmentation into empty slots, Orb of Annulment on anything you don't want${omen ? " (Sinistral/Dextral Annulment to hit only the bad side once you have a keeper)" : ""}.`);
    if (P.start.startsWith("ess:")) steps.push(`${P.start.slice(4)} to upgrade to rare with its guaranteed modifier.`);
    else steps.push(`${T}Regal Orb${omen ? " (Sinistral/Dextral Coronation towards the side that still needs a mod)" : ""}.`);
  }
  steps.push(`While a side that needs a mod has room: ${T}Exalted Orb${omen ? " with Sinistral/Dextral Exaltation so nothing lands on the other side" : ""}.`);
  if (P.rareEss) steps.push("If a missing mod comes from a Perfect/Corrupted Essence or Alloy, use it instead (it removes one mod and adds the guaranteed one).");
  const rm = P.remove === "annul" ? `Orb of Annulment${omen ? " with Sinistral/Dextral Annulment on that side" : ""}` : P.remove === "chaos" ? `${TIER_NAME[P.chaosTier]}Chaos Orb${omen ? " with Sinistral/Dextral Erasure on that side" : ""}` : `${TIER_NAME[P.chaosTier]}Chaos Orb with Omen of Whittling when the lowest-level mod is junk${omen ? " (+ Erasure for the side)" : ""}, otherwise annul`;
  steps.push(`When that side is full of unwanted mods: ${rm}, then go back to exalting.`);
  if (infos.some((i) => i.desecratedOnly)) steps.push("Desecrated-only targets: Preserved bone on the rare, reveal at the Well of Souls choosing the target mod.");
  return steps;
}
export {
  riskOf, CATALYSTS,
  CDN,
  CraftEngine,
  CraftSession,
  DEFAULT_PRICES,
  FORGEMARK_NAMES,
  GameData,
  ICON_BASE,
  OMENS,
  OMEN_BY_ID,
  QTYPE_LABEL,
  ROUNDS,
  addChances,
  addRandomMod,
  analyseTarget,
  assign,
  buildCurrencies,
  candidates2 as candidates,
  catalystMult,
  cloneItem,
  computeProps,
  condMatches,
  convert,
  counts,
  decodeItem,
  decodeShare,
  describeCond,
  describePlan,
  displayName,
  eligibleMods,
  encodeItem,
  encodeShare,
  essenceKind,
  evaluate,
  familiesOn,
  fmt,
  forgeMaterial,
  fromPayload,
  fullPool,
  hasEligible,
  isPlaceholder,
  labelFor,
  loadGameDataFromUrl,
  makeRng,
  maxAffixes,
  maxSockets,
  mix32,
  modLines,
  modMatches,
  newItem,
  nextAction,
  openSides,
  optimise,
  optimiseSteps,
  parseItemText,
  priceOf,
  qualityGain,
  randomSeed,
  rangeText,
  rankResults,
  rareName,
  renderTemplate,
  resolveText,
  revealOptions,
  rollQuality,
  rollToken,
  rollValues,
  roundTo,
  runOnce,
  runPlan,
  runStrategy,
  runeRolls,
  satisfies,
  scoreTarget,
  setIconBase,
  sideOf,
  slug,
  socketedRolls,
  startItem,
  statValues,
  tagsOn,
  targetFromItem,
  toPayload,
  totalCost,
  tryMatch
};
