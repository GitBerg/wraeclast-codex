// Onde fica cada coisa. Rodando do código-fonte, tudo mora na pasta do projeto (como sempre foi).
// No aplicativo instalado, o programa é só leitura e o que é seu fica em CODEX_HOME (%APPDATA%\Wraeclast Codex).
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const HOME = process.env.CODEX_HOME || ROOT;
export const INSTALLED = !!process.env.CODEX_HOME;
export const DATA = join(ROOT, "data");
export const USER_DATA = process.env.CODEX_DATA || join(HOME, "data");
export const CONFIG_FILE = join(INSTALLED ? USER_DATA : DATA, "config.json");
export const CACHE_DIR = join(HOME, "data", "cache");
export const ICONS_FILE = join(HOME, "data", "icons.json");
export const WALLPAPERS = INSTALLED ? join(HOME, "wallpapers") : join(ROOT, "public", "wallpapers");
mkdirSync(USER_DATA, { recursive: true });
