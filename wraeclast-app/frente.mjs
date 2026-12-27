// Diz se o Path of Exile está na frente. Um LuaJIT à parte pergunta ao Windows qual é a janela ativa e lê só o título dela.
// Não abre o processo do jogo, não lê a memória dele e não manda nada. Se não funcionar neste PC, vale "o jogo está aberto".
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { gameOpen } from "./lugar.mjs";

export const LUA = `
local ffi = require("ffi")
ffi.cdef[[
  void* __stdcall GetForegroundWindow(void);
  int __stdcall GetWindowTextA(void* hWnd, char* text, int max);
  void __stdcall Sleep(uint32_t ms);
  uint32_t __stdcall GetClipboardSequenceNumber(void);
]]
local user = ffi.load("user32")
local C = ffi.C
local buf = ffi.new("char[256]")
io.stdout:setvbuf("no")
local said, n
local function copies() local ok, q = pcall(function() return tonumber(user.GetClipboardSequenceNumber()) end); return ok and q or 0 end
local seq = copies()
while true do
  local w = user.GetForegroundWindow()
  -- no meio da troca de janela não há nenhuma ativa: fica como estava
  if w ~= nil then
    local len = user.GetWindowTextA(w, buf, 256)
    local t = ffi.string(buf, len)
    if t:sub(1, 13) ~= "Codex overlay" then
      local now = (t == "Path of Exile 2" or t == "Path of Exile") and "1" or "0"
      if now ~= said then said, n = now, 0; if not io.write(now, "\\n") then break end end
    end
  end
  -- só o número de cópias que o Windows conta: serve pra saber que você copiou de novo, mesmo que seja o mesmo item
  local q = copies()
  if q ~= seq then seq = q; if not io.write("c\\n") then break end end
  n = (n or 0) + 1
  -- o Codex fechou: o cano quebra e este processo termina sozinho
  if n >= 10 then n = 0; if not io.write((said or "0"), "\\n") then break end end
  C.Sleep(200)
end
`;
// roda de uma cópia: usar o da pasta do motor impediria o motor de ser atualizado
export function ownCopy(from, to) {
  mkdirSync(to, { recursive: true });
  for (const f of ["luajit.exe", "lua51.dll"]) {
    const a = join(from, f), b = join(to, f);
    if (existsSync(a) && (!existsSync(b) || statSync(a).size !== statSync(b).size)) copyFileSync(a, b);
  }
  return join(to, "luajit.exe");
}
export function watchFront({ exe, onChange, onCopy = null, log, prelude = "", poll = gameOpen, every = 10000 }) {
  let p = null, bad = 0, on = false, now = null, timer = null, retry = null;
  const say = (v) => { if (v !== now) { now = v; onChange(v, !!p); } };
  const slow = () => { if (timer || !on) return; const look = async () => { const v = await poll(); if (on && !p) say(v); }; look(); timer = setInterval(look, every); };
  function run() {
    if (p || !on) return;
    if (bad >= 3) return slow();
    let me, path;
    try { path = exe(); me = p = spawn(path, ["-"], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] }); } catch (e) { p = null; bad = 3; log(`janela ativa: ${e.message}`); return slow(); }
    let ended = false;
    const fail = (t) => { if (ended || p !== me) return; ended = true; p = null; bad++; log(`janela ativa: ${t}`); clearTimeout(retry); retry = setTimeout(run, 300); };
    me.on("error", (e) => fail(e.message));
    me.on("exit", (code) => fail(`saiu (${code})`));
    me.stderr.on("data", (d) => log(`janela ativa: ${d}`));
    me.stdout.on("data", (d) => { if (p !== me) return; for (const v of String(d).split(/\s+/)) { if (v === "c") onCopy?.(); else if (v === "0" || v === "1") { bad = 0; say(v === "1"); } } });
    me.stdin.on("error", () => {});
    me.stdin.end(prelude + LUA);
  }
  return {
    set(v) {
      if (v === on) return;
      on = v;
      if (on) { now = null; run(); return; }
      clearInterval(timer); clearTimeout(retry); timer = null;
      const old = p; p = null; old?.kill();
    },
  };
}
