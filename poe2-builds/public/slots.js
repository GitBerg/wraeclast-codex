// Nome de cada espaço de equipamento na tela. Vale pro Codex e pro overlay.
const hand = (n) => (n ? ` (set ${n})` : "");
export const SLOT_PT = {
  ...Object.fromEntries([["", ""], [" Swap", "II"], [" Set 3", "III"]].flatMap(([k, n]) => [[`Weapon 1${k}`, `Arma${hand(n)}`], [`Weapon 2${k}`, `Mão secundária${hand(n)}`]])),
  Helmet: "Elmo", "Body Armour": "Peitoral", Gloves: "Luvas", Boots: "Botas", Amulet: "Amuleto", "Ring 1": "Anel 1", "Ring 2": "Anel 2", "Ring 3": "Anel 3", Belt: "Cinto",
  "Flask 1": "Frasco de vida", "Flask 2": "Frasco de mana", ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`Charm ${n}`, `Talismã ${n}`])),
  "Prospero's Coin 1": "Moeda de Prospero 1", "Prospero's Coin 2": "Moeda de Prospero 2", "Arm 1": "Braço direito", "Arm 2": "Braço esquerdo", "Leg 1": "Perna direita", "Leg 2": "Perna esquerda",
};
export const ROMAN = ["", "I", "II", "III"];
export const SET_SUFFIX = ["", "", " Swap", " Set 3"];
export const BODY_RUNE_PT = { "Helmet Rune #1": "Cabeça", "Body Armour Rune #1": "Peito", "Body Armour Rune #2": "Peito", "Gloves Rune #1": "Mãos", "Boots Rune #1": "Pés" };
