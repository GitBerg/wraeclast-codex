local realOut = io.stdout
dofile("HeadlessWrapper.lua")
local json = require("dkjson")

local function send(t)
	realOut:write("@@CODEX ", json.encode(t), "\n")
	realOut:flush()
end

local KEYS = {
	"Life", "LifeUnreserved", "EnergyShield", "Mana", "ManaUnreserved", "Spirit", "SpiritUnreserved", "Ward",
	"Armour", "Evasion", "EvadeChance", "MeleeEvadeChance", "ProjectileEvadeChance", "DeflectChance", "DeflectEffect",
	"BlockChance", "SpellBlockChance", "SuppressionChance",
	"FireResist", "ColdResist", "LightningResist", "ChaosResist", "FireResistOverCap", "ColdResistOverCap", "LightningResistOverCap", "ChaosResistOverCap",
	"FireResistTotal", "ColdResistTotal", "LightningResistTotal", "ChaosResistTotal",
	"PhysicalDamageReduction", "TotalEHP", "SecondMinimalMaximumHitTaken",
	"PhysicalMaximumHitTaken", "FireMaximumHitTaken", "ColdMaximumHitTaken", "LightningMaximumHitTaken", "ChaosMaximumHitTaken",
	"LifeRegenRecovery", "LifeLeechGainRate", "LifeOnHitRate", "LifeRecoupRecoveryMax", "EnergyShieldRegenRecovery", "EnergyShieldRecharge", "EnergyShieldRechargeDelay", "ManaRegenRecovery", "NetLifeRegen", "NetManaRegen",
	"StunThreshold", "StunAvoidChance", "AilmentThreshold",
	"EffectiveMovementSpeedMod", "Str", "Dex", "Int", "ReqStr", "ReqDex", "ReqInt",
	"TotalDPS", "CombinedDPS", "FullDPS", "TotalDot", "BleedDPS", "IgniteDPS", "PoisonDPS", "WithDotDPS", "AverageHit", "AverageDamage", "Speed", "HitChance",
	"CritChance", "CritMultiplier", "PreEffectiveCritChance", "ManaCost", "ManaPerSecondCost", "LifeCost",
	"AreaOfEffectRadius", "AreaOfEffectRadiusMetres", "ProjectileCount", "ChainMax", "PierceCount", "ForkCount", "Duration",
	"LifeFlaskRecovery", "LifeRecoup", "LifeRecovery", "LifeRegen", "DeflectionRating", "EHPSurvivalTime", "MovementSpeedMod", "EffectiveSpellBlockChance", "EffectiveBlockChance", "ProjectileNotHitChance",
}
local MINION_KEYS = { "TotalDPS", "CombinedDPS", "FullDPS", "Life", "TotalEHP" }

local function num(v)
	return type(v) == "number" and v == v and v ~= math.huge and v ~= -math.huge
end

local function pick(o)
	local r = {}
	if not o then return r end
	for _, k in ipairs(KEYS) do
		if num(o[k]) then r[k] = o[k] end
	end
	if type(o.Minion) == "table" then
		for _, k in ipairs(MINION_KEYS) do
			if num(o.Minion[k]) then r["Minion" .. k] = o.Minion[k] end
		end
	end
	return r
end

local function skillInfo()
	local env = build.calcsTab.mainEnv
	local s = env and env.player and env.player.mainSkill
	if not s then return nil end
	local eff = s.activeEffect
	local flags = {}
	for k, v in pairs(s.skillFlags or {}) do
		if v and type(k) == "string" then flags[#flags + 1] = k end
	end
	local types = {}
	for name, id in pairs(SkillType or {}) do
		if s.skillTypes and s.skillTypes[id] then types[#types + 1] = name end
	end
	local supports = {}
	for _, e in ipairs(s.effectList or {}) do
		if e ~= eff and e.grantedEffect and e.grantedEffect.name then supports[#supports + 1] = e.grantedEffect.name end
	end
	return { name = eff and eff.grantedEffect and eff.grantedEffect.name or "", level = eff and eff.level or nil, quality = eff and eff.quality or nil, flags = flags, types = types, supports = supports }
end

local function groups()
	local out = {}
	for i, g in ipairs(build.skillsTab.socketGroupList or {}) do
		local gems = {}
		for _, gi in ipairs(g.gemList or {}) do
			gems[#gems + 1] = { name = gi.nameSpec, level = gi.level, quality = gi.quality, enabled = gi.enabled ~= false, found = gi.gemData ~= nil }
		end
		out[#out + 1] = { index = i, label = g.displayLabel or g.label or "", enabled = g.enabled ~= false, main = build.mainSocketGroup == i, gems = gems }
	end
	return out
end

local function warnings()
	local w = {}
	for _, slot in pairs(build.itemsTab.slots or {}) do
		local item = slot.selItemId and build.itemsTab.items[slot.selItemId]
		if item and not item.base then w[#w + 1] = "item sem base: " .. tostring(slot.slotName) end
	end
	return w
end

-- Do PoB2 0.27 em diante as recompensas de missão são nós da árvore. Quem veio de um arquivo sem elas
-- (guia, .build, export antigo) recebe as fixas da campanha até o nível do personagem; as de escolha e as
-- de Expedition ficam de fora, porque não dá pra saber.
local QUEST = {
	QuestFlagRewardPassiveCroneDropUsed = 5, QuestFlagRewardPassiveSpiritDraught1Used = 11, QuestFlagRewardPassiveManorGargoyleUsed = 15,
	["QuestFlagRewardPassiveKinarhaShrineActivated"] = 28, QuestFlagRewardPassiveSpiritDraught2Used = 40, QuestFlagRewardPassiveSoulCoreConsumableUsed = 40,
	["QuestFlagRewardPassiveWaterWheelVial-TitansHeadUsed"] = 60, QuestFlagRewardPassiveNavaliCorpseActivated = 55, QuestFlagRewardPassiveGemcrustSkullUsed = 62,
}
local function addQuests()
	local spec, todo = build.spec, {}
	for _, node in pairs(spec and spec.nodes or {}) do
		if node.isQuestReward then
			if node.alloc then return end
			local lv = QUEST[node.stringId or ""]
			if lv and (build.characterLevel or 1) >= lv then todo[#todo + 1] = node end
		end
	end
	if #todo == 0 then return end
	for _, node in ipairs(todo) do spec:AllocNode(node) end
	build.buildFlag = true
	runCallback("OnFrame")
end

-- Quem usa mais de um conjunto de armas (o Master at Arms tem três) bate com a skill principal em um deles.
-- O PoB já descarta os conjuntos em que a skill não roda; quando sobra mais de um, vale o que dá mais dano.
local SUFFIX = { "", " Swap", " Set 3" }
local chosenSet = 1
local function setDps()
	local o = build.calcsTab.mainOutput or {}
	local m = type(o.Minion) == "table" and o.Minion or {}
	return math.max(o.CombinedDPS or 0, o.TotalDPS or 0, m.CombinedDPS or 0, m.TotalDPS or 0)
end
local function usedSet()
	local env, as = build.calcsTab.mainEnv, build.itemsTab.activeItemSet
	return env and env.weaponSet or as and as.weaponSet or 1
end
local function bestSet()
	local tab = build.itemsTab
	local as = tab.activeItemSet
	local function use(n)
		as.weaponSet = n
		build.buildFlag = true
		runCallback("OnFrame")
	end
	local start = as.weaponSet or 1
	local best, top, last = start, setDps(), start
	local tried = { [usedSet()] = true }
	for n = 1, tab.GetWeaponSetCount and tab:GetWeaponSetCount() or 2 do
		local full = false
		for _, h in ipairs({ "Weapon 1", "Weapon 2" }) do
			local s = tab.slots[h .. SUFFIX[n]]
			if s and s.selItemId and s.selItemId ~= 0 then full = true end
		end
		if full and not tried[n] then
			use(n)
			last = n
			tried[usedSet()] = true
			local v = setDps()
			if v > top * 1.001 then best, top = n, v end
		end
	end
	if last ~= best then use(best) end
	chosenSet = usedSet()
end
-- "Weapon 1" quer dizer a mão do conjunto em uso; quem pede " Swap" ou " Set 3" fala daquele conjunto
local function handSlot(slot)
	return (type(slot) == "string" and slot:match("^Weapon %d$")) and slot .. SUFFIX[chosenSet] or slot
end

local loadedHash = nil

local handlers = {}

local function ensure(req)
	if req.xml and not (req.hash and req.hash == loadedHash) then
		loadBuildFromXML(req.xml, "codex")
		runCallback("OnFrame")
		pcall(addQuests)
		if not pcall(bestSet) then chosenSet = usedSet() end
		loadedHash = req.hash
	end
end

function handlers.load(req)
	ensure(req)
	local res = { stats = pick(build.calcsTab.mainOutput), skill = skillInfo(), groups = groups(), warnings = warnings(), set = chosenSet }
	if req.all then
		local all = {}
		for k, v in pairs(build.calcsTab.mainOutput) do
			if num(v) then all[k] = v end
		end
		res.all = all
	end
	return res
end

function handlers.swap(req)
	ensure(req)
	local calcFunc, base = build.calcsTab:GetMiscCalculator()
	local results = {}
	for i, text in ipairs(req.items or {}) do
		local ok, res = pcall(function()
			local item = new("Item"):Item(text)
			if not item.base then return { error = "base desconhecida" } end
			local slot = req.slot
			if req.slots and req.slots[i] then slot = req.slots[i] end
			return { stats = pick(calcFunc({ repSlotName = handSlot(slot), repItem = item })) }
		end)
		results[i] = ok and res or { error = tostring(res) }
	end
	return { base = pick(base), results = results }
end

-- Troca vários itens de verdade, um depois do outro (o calculador de comparação só aceita um por vez).
-- Mexe na build carregada, então a próxima chamada recarrega do zero.
function handlers.set(req)
	ensure(req)
	local base = pick(build.calcsTab.mainOutput)
	loadedHash = nil
	local steps = {}
	for i, text in ipairs(req.items or {}) do
		local ok, err = pcall(function()
			local item = new("Item"):Item(text)
			if not item.base then error("base desconhecida") end
			local slot = build.itemsTab.slots[handSlot(req.slots[i])]
			if not slot then error("slot desconhecido") end
			build.itemsTab:AddItem(item, true)
			slot:SetSelItemId(item.id)
			build.buildFlag = true
			runCallback("OnFrame")
		end)
		steps[i] = ok and { stats = pick(build.calcsTab.mainOutput) } or { error = tostring(err) }
	end
	return { base = base, steps = steps }
end

function handlers.nodes(req)
	ensure(req)
	local calcFunc, base = build.calcsTab:GetMiscCalculator()
	local results = {}
	for _, id in ipairs(req.ids or {}) do
		local node = build.spec.nodes[id]
		if node and not node.alloc then
			local ok, out = pcall(calcFunc, { addNodes = { [node] = true } })
			if ok then results[tostring(id)] = pick(out) end
		end
	end
	return { base = pick(base), results = results }
end

function handlers.ping()
	return { pong = true }
end

send({ ready = true })

while true do
	local line = io.read("*l")
	if not line then break end
	local req = json.decode(line)
	if type(req) == "table" then
		local h = handlers[req.cmd]
		if not h then
			send({ id = req.id, error = "comando desconhecido: " .. tostring(req.cmd) })
		else
			local ok, res = xpcall(function() return h(req) end, debug.traceback)
			if ok then
				res.id = req.id
				send(res)
			else
				send({ id = req.id, error = tostring(res) })
			end
		end
	end
end
