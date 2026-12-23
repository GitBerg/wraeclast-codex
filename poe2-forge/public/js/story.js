import { IntroSection } from "./sections/intro.js";
import { SkillSection } from "./sections/skill.js";
import { AscendancySection } from "./sections/ascendancy.js";
import { TreeSection } from "./sections/tree.js";
import { LevelSection } from "./sections/leveling.js";
import { ForkSection } from "./sections/fork.js";
import { ItemsSection } from "./sections/items.js";
import { BossSection } from "./sections/boss.js";
import { KitSection } from "./sections/kit.js";
import { OutroSection } from "./sections/outro.js";

export function createStory(ctx) {
  const { build } = ctx;
  const defs = [
    ["intro", "Visão geral", IntroSection],
    ["skill-clear", "Limpar mapa", SkillSection, "clear"],
    ["skill-boss", "Dano no boss", SkillSection, "boss"],
    ...(build.skills?.combo?.length || build.skills?.spirit?.gems?.length || build.skills?.utility?.length ? [["kit", "Kit de skills", KitSection]] : []),
    ["ascendancy", "Ascendência", AscendancySection],
    ["tree", "Árvore", TreeSection],
    ...(build.leveling || []).map((lv, i) => [`level-${i}`, `Nível ${lv.range[0]}–${lv.range[1]}`, LevelSection, i]),
    ["fork", "Variantes", ForkSection],
    ["items", "Itens", ItemsSection],
    ["boss", "Luta de boss", BossSection],
    ["outro", "Levar pro jogo", OutroSection],
  ];
  const sections = defs.map(([key, label, Cls, arg], index) => new Cls(ctx, { index, total: defs.length, key, label }, arg));
  for (const s of sections) {
    s.build();
    s.layout();
  }
  return sections;
}
