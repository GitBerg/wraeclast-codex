import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bringData, findOldData } from "../migrate.mjs";

const make = () => {
  const root = mkdtempSync(join(tmpdir(), "codex-"));
  const put = (f, v) => (mkdirSync(join(root, f, ".."), { recursive: true }), writeFileSync(join(root, f), typeof v === "string" ? v : JSON.stringify(v)));
  put("Downloads/app poe/poe2-builds/data/builds/a.json", { id: "a" });
  put("Downloads/app poe/poe2-builds/data/me.json", { level: 9 });
  put("Downloads/app poe/poe2-builds/data/config.json", "\uFEFF" + JSON.stringify({ port: 5000, poesessid: "0123456789abcdef0123456789abcdef", forjaDir: "x", pobBuildsDir: "D:/PoB" }));
  put("Downloads/app poe/poe2-forge/data/builds/gerada-x.json", {});
  put("Downloads/app poe/poe2-forge/data/builds/exemplo.json", {});
  return root;
};
test("acha e copia os dados antigos sem mexer neles", () => {
  const root = make();
  const old = findOldData({ local: join(root, "nada"), downloads: join(root, "Downloads"), documents: join(root, "Documents") });
  assert.equal(old.builds, 1);
  const home = join(root, "home");
  mkdirSync(join(home, "data", "builds"), { recursive: true });
  writeFileSync(join(home, "data", "me.json"), "NOVO");
  const r = bringData(old.dir, { home, forja: join(home, "forja") });
  assert.deepEqual([r.builds, r.forja, r.me], [1, 1, false]);
  assert.equal(readFileSync(join(home, "data", "me.json"), "utf8"), "NOVO", "não substitui o que já existe");
  assert.ok(!existsSync(join(home, "forja", "builds", "exemplo.json")));
  const cfg = JSON.parse(readFileSync(join(home, "data", "config.json"), "utf8"));
  assert.equal(cfg.poesessid, "", "a sessão não fica em texto no arquivo novo");
  assert.equal(cfg.pobBuildsDir, "D:/PoB");
  assert.equal(cfg.port, undefined);
  assert.equal(r.session.length, 32);
  assert.ok(readFileSync(join(old.dir, "data", "config.json"), "utf8").includes("5000"), "pasta antiga intacta");
});
test("pasta errada não quebra", () => assert.equal(bringData(mkdtempSync(join(tmpdir(), "vazio-")), { home: tmpdir(), forja: tmpdir() }), null));
