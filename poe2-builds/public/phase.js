// Em que parte do jogo a pessoa está. Na campanha o Codex mostra só o que serve pra subir de nível; no endgame, tudo.
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
export const phase = () => (["campaign", "endgame"].includes(read("codexFase")) ? read("codexFase") : null);
export const inCampaign = () => phase() === "campaign";
/** O mercado do jogo só abre no Ato 4. Antes dele, nada de preço nem de compra. */
export const marketOpen = () => !inCampaign() || read("codexMercado") === "1";
export const setPhase = (p) => write("codexFase", p);
export const setMarket = (on) => write("codexMercado", on ? "1" : "0");
export const guessPhase = (level) => (level == null ? null : level < 65 ? "campaign" : "endgame");
export const VIEWS = { campaign: ["season", "browse", "build", "tools"], endgame: ["season", "browse", "build", "craft", "juice", "tools"] };
export const canView = (v) => !inCampaign() || VIEWS.campaign.includes(v);
/** Abas do overlay que fazem sentido agora. */
export const overlayKinds = () => (!inCampaign() ? ["item", "craft", "temple", "genesis", "search", "build", "farm"] : marketOpen() ? ["item", "search", "build"] : ["item", "build"]);
