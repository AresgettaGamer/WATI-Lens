import { EntityComponentTypes, EquipmentSlot, system, world } from "@minecraft/server";
import { visibilityAllows } from "./settings.js";

const MAX_FLOAT = 3.4028234663852886e+38;
const NO_HEALTH = "yyyyyyyyyyyyyyyyyyyy";
const NO_ARMOR = "dddddddddd";
const NO_TAGS = ":zz,z;zz,z:";
const INACTIVE_EFFECT = "d00:00p0";
const MAX_EFFECTS = 4;
const EXTRA_VANILLA_EFFECTS = Object.freeze(new Set());

// Fixed order matches the WAILA v5.1.1 MIT renderer bundled/adapted in the RP.
const EFFECT_ORDER = Object.freeze([
  "speed", "slowness", "haste", "mining_fatigue", "strength", "instant_health",
  "instant_damage", "jump_boost", "nausea", "regeneration", "resistance",
  "fire_resistance", "water_breathing", "invisibility", "blindness", "night_vision",
  "hunger", "weakness", "poison", "wither", "health_boost", "absorption",
  "saturation", "levitation", "fatal_poison", "slow_falling", "conduit_power",
  "bad_omen", "village_hero", "darkness", "wind_charged", "weaving", "oozing", "infested",
  "trial_omen", "raid_omen", "breath_of_the_nautilus"
]);

// Vanilla values used by the MIT WAILA reference. We prefer slot inspection because
// totalArmor is not consistently useful on every mob in Bedrock builds/add-ons.
const ARMOR_POINTS = Object.freeze({
  "minecraft:turtle_helmet": 2,
  "minecraft:leather_helmet": 1,
  "minecraft:leather_chestplate": 3,
  "minecraft:leather_leggings": 2,
  "minecraft:leather_boots": 1,
  "minecraft:golden_helmet": 2,
  "minecraft:golden_chestplate": 5,
  "minecraft:golden_leggings": 3,
  "minecraft:golden_boots": 1,
  "minecraft:chainmail_helmet": 2,
  "minecraft:chainmail_chestplate": 5,
  "minecraft:chainmail_leggings": 4,
  "minecraft:chainmail_boots": 1,
  "minecraft:iron_helmet": 2,
  "minecraft:iron_chestplate": 6,
  "minecraft:iron_leggings": 5,
  "minecraft:iron_boots": 2,
  "minecraft:diamond_helmet": 3,
  "minecraft:diamond_chestplate": 8,
  "minecraft:diamond_leggings": 6,
  "minecraft:diamond_boots": 3,
  "minecraft:netherite_helmet": 3,
  "minecraft:netherite_chestplate": 8,
  "minecraft:netherite_leggings": 6,
  "minecraft:netherite_boots": 3
});



function armorPointsFor(typeId, knowledge) {
  try {
    const value = Number(knowledge?.facts?.("item", typeId)?.equipment?.armorPoints);
    if (Number.isFinite(value) && value >= 0) return value;
  } catch {}
  const fallback = ARMOR_POINTS[typeId];
  return typeof fallback === "number" ? fallback : 0;
}

// Experimental fallback for mobs whose visible armor is driven by minecraft:equipment
// but whose EntityEquippableComponent is not exposed to Script API. This uses the
// Bedrock selector hasitem + slot.armor.* only for the entity the player is looking at,
// and caches the result for 5 seconds. It is intentionally a fallback, not a world scan.
const ARMOR_PROBE_TTL = 100;
const armorProbeCache = new Map();
const ARMOR_PROBE_SLOTS = Object.freeze([
  ["head", [
    "minecraft:netherite_helmet", "minecraft:diamond_helmet", "minecraft:iron_helmet",
    "minecraft:chainmail_helmet", "minecraft:golden_helmet", "minecraft:copper_helmet",
    "minecraft:leather_helmet", "minecraft:turtle_helmet"
  ]],
  ["chest", [
    "minecraft:netherite_chestplate", "minecraft:diamond_chestplate", "minecraft:iron_chestplate",
    "minecraft:chainmail_chestplate", "minecraft:golden_chestplate", "minecraft:copper_chestplate",
    "minecraft:leather_chestplate"
  ]],
  ["legs", [
    "minecraft:netherite_leggings", "minecraft:diamond_leggings", "minecraft:iron_leggings",
    "minecraft:chainmail_leggings", "minecraft:golden_leggings", "minecraft:copper_leggings",
    "minecraft:leather_leggings"
  ]],
  ["feet", [
    "minecraft:netherite_boots", "minecraft:diamond_boots", "minecraft:iron_boots",
    "minecraft:chainmail_boots", "minecraft:golden_boots", "minecraft:copper_boots",
    "minecraft:leather_boots"
  ]]
]);

function probeArmorByHasItem(entity, force = false, knowledge = undefined) {
  let id;
  try { id = entity.id; } catch { return { supported: false, points: 0, slots: [] }; }
  if (!id) return { supported: false, points: 0, slots: [] };
  const hit = armorProbeCache.get(id);
  if (!force && hit && system.currentTick - hit.tick < ARMOR_PROBE_TTL) {
    if (hit.result.supported !== true) return hit.result;
    const slots = hit.result.slots.map(slot => ({ ...slot, points: armorPointsFor(slot.typeId, knowledge) }));
    const points = Math.min(20, slots.reduce((total, slot) => total + (Number(slot.points) || 0), 0));
    return Object.freeze({ supported: true, points, slots: Object.freeze(slots) });
  }

  // First verify that commands can run at all in this context. /testfor requires
  // Game Directors + cheats; if unavailable, back off instead of throwing every scan.
  try { entity.runCommand("testfor @s"); }
  catch {
    const result = Object.freeze({ supported: false, points: 0, slots: [] });
    armorProbeCache.set(id, { tick: system.currentTick, result });
    return result;
  }

  const slots = [];
  let points = 0;
  for (const [slot, candidates] of ARMOR_PROBE_SLOTS) {
    let found;
    for (const itemId of candidates) {
      try {
        const result = entity.runCommand(`testfor @s[hasitem={item=${itemId},location=slot.armor.${slot}}]`);
        if (Number(result?.successCount) > 0) { found = itemId; break; }
      } catch {
        // A non-match can surface as command failure on some builds. Continue through
        // the known-valid candidate list; the baseline test above already proved that
        // this command family is available in the current context.
      }
    }
    if (found) {
      const piecePoints = armorPointsFor(found, knowledge);
      if (typeof piecePoints === "number") points += piecePoints;
      slots.push({ slot, typeId: found, via: "hasitem", points: typeof piecePoints === "number" ? piecePoints : 0 });
    }
  }
  const result = Object.freeze({ supported: true, points: Math.min(20, points), slots: Object.freeze(slots) });
  armorProbeCache.set(id, { tick: system.currentTick, result });
  return result;
}

const VANILLA_RIDEABLE = Object.freeze(new Set([
  "minecraft:boat", "minecraft:chest_boat", "minecraft:camel", "minecraft:donkey",
  "minecraft:horse", "minecraft:skeleton_horse", "minecraft:zombie_horse",
  "minecraft:minecart", "minecraft:chest_minecart", "minecraft:hopper_minecart",
  "minecraft:tnt_minecart", "minecraft:command_block_minecart", "minecraft:mule",
  "minecraft:pig", "minecraft:strider"
]));

const PORTRAIT_IGNORED = Object.freeze([
  "area_effect_cloud", "fireball", "minecart", "potion", "minecraft:arrow",
  "minecraft:boat", "minecraft:chest_boat", "minecraft:egg",
  "minecraft:eye_of_ender_signal", "minecraft:item", "minecraft:snowball",
  "minecraft:tnt", "minecraft:wind_charge_projectile"
]);

function finiteHealth(entity) {
  try {
    const health = entity.getComponent("minecraft:health");
    if (!health || !Number.isFinite(health.currentValue)) return undefined;
    const max = health.effectiveMax;
    if (!Number.isFinite(max) || max <= 0 || max >= MAX_FLOAT / 2) return undefined;
    return { current: Math.max(0, Math.floor(health.currentValue)), max: Math.max(0, Math.floor(max)) };
  } catch { return undefined; }
}

function healthRenderer(info, enabled, displayMode = "auto") {
  if (!enabled || !info) return NO_HEALTH;
  // Numeric health is rendered as text. Keep the normal empty health row in JSON UI;
  // a separate semantic token tells the UI when armor needs one additional row.
  if (info.max > 40 || displayMode === "numeric") return NO_HEALTH;
  let current = info.current;
  let max = info.max;
  const slots = Math.ceil(max / 2);
  const full = Math.floor(current / 2);
  const half = current % 2;
  const empty = Math.max(0, slots - full - half);
  let code = "c".repeat(full) + "b".repeat(half) + "a".repeat(empty);
  if (code.length < 20) code += "y".repeat(20 - code.length);
  return code.slice(0,20) || NO_HEALTH;
}

function safeComponent(entity, id) {
  try { return entity.getComponent(id); } catch { return undefined; }
}

function readEquipmentDetailed(equippable, slot) {
  try {
    const item = equippable.getEquipment(slot);
    if (item) return { item, via: "getEquipment" };
  } catch {}
  // Independent ContainerSlot fallback. This is useful on runtimes/entities where
  // getEquipment() and getEquipmentSlot().getItem() do not behave identically.
  try {
    const containerSlot = equippable.getEquipmentSlot(slot);
    const item = containerSlot?.getItem?.();
    if (item) return { item, via: "getEquipmentSlot" };
  } catch {}
  return { item: undefined, via: undefined };
}

function readEquipmentItem(equippable, slot) {
  return readEquipmentDetailed(equippable, slot).item;
}

function getArmorPoints(entity, enabled, knowledge) {
  if (!enabled) return 0;
  try {
    let equippable;
    try { equippable = entity.getComponent(EntityComponentTypes.Equippable); } catch {}
    if (!equippable) equippable = safeComponent(entity, "minecraft:equippable");

    if (equippable) {
      let slotTotal = 0;
      let foundEquipment = false;
      for (const slot of [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet]) {
        const item = readEquipmentItem(equippable, slot);
        if (!item) continue;
        foundEquipment = true;
        const points = armorPointsFor(item.typeId, knowledge);
        if (typeof points === "number") slotTotal += points;
      }
      if (slotTotal > 0) return Math.min(20, slotTotal);

      try {
        const apiTotal = Number(equippable.totalArmor);
        if (Number.isFinite(apiTotal) && apiTotal > 0) return Math.min(20, Math.round(apiTotal));
      } catch {}
      if (foundEquipment) return 0;
    }

    // Bedrock currently does not expose Equippable on many naturally equipped mobs.
    // Probe only this looked-at entity through hasitem selectors, then cache the result.
    const probe = probeArmorByHasItem(entity, false, knowledge);
    return probe.supported ? probe.points : 0;
  } catch { return 0; }
}

export function inspectArmorDebug(entity, knowledge = undefined) {
  let equippable;
  try { equippable = entity.getComponent(EntityComponentTypes.Equippable); } catch {}
  if (!equippable) equippable = safeComponent(entity, "minecraft:equippable");
  const result = { hasComponent: !!equippable, totalArmor: undefined, calculated: 0, slots: [], hasitem: undefined };
  if (equippable) {
    try {
      const n = Number(equippable.totalArmor);
      if (Number.isFinite(n)) result.totalArmor = n;
    } catch {}
    for (const [name, slot] of [["head",EquipmentSlot.Head],["chest",EquipmentSlot.Chest],["legs",EquipmentSlot.Legs],["feet",EquipmentSlot.Feet]]) {
      const detail = readEquipmentDetailed(equippable, slot);
      const typeId = detail.item?.typeId;
      const points = typeId ? armorPointsFor(typeId, knowledge) : 0;
      result.calculated += points;
      result.slots.push({ slot: name, typeId, via: detail.via, points });
    }
    result.calculated = Math.min(20, result.calculated);
  }
  const probe = probeArmorByHasItem(entity, true, knowledge);
  result.hasitem = { supported: probe.supported, points: probe.points, slots: probe.slots };
  if (!result.calculated && probe.points > 0) result.calculated = probe.points;
  return result;
}

function armorCodeFromPoints(points) {
  if (!Number.isFinite(Number(points)) || Number(points) <= 0) return NO_ARMOR;
  const safe = Math.max(0, Math.min(20, Math.round(Number(points))));
  const full = Math.floor(safe / 2);
  const half = safe % 2;
  const empty = Math.max(0, 10 - full - half);
  return ("f".repeat(full) + "e".repeat(half) + "d".repeat(empty)).slice(0,10);
}

function armorRenderer(entity, enabled, providerArmor, knowledge) {
  if (!enabled) return NO_ARMOR;
  if (Number.isFinite(Number(providerArmor))) return armorCodeFromPoints(providerArmor);
  return armorCodeFromPoints(getArmorPoints(entity, true, knowledge));
}

function encodeEffects(entity, enabled) {
  if (!enabled) return {
    code: INACTIVE_EFFECT.repeat(EFFECT_ORDER.length) + "e00",
    count: 0,
    custom: []
  };

  // Use the same per-effect lookup strategy as the MIT WAILA reference. Some Bedrock
  // builds/add-ons expose getEffects() incompletely while getEffect(id) resolves correctly.
  let resolved = 0;
  let code = "";
  const resolvedVanilla = new Set();

  for (const name of EFFECT_ORDER) {
    let effect;
    try { effect = entity.getEffect(name); } catch { effect = undefined; }
    if (effect?.duration === -1 || effect?.amplifier === -1) effect = undefined;

    let durationTicks = effect?.duration ?? 0;
    let amplifier = effect?.amplifier ?? 0;
    const effectId = effect?.typeId;

    if (resolved >= MAX_EFFECTS) {
      durationTicks = 0;
      amplifier = 0;
    } else if (effectId) {
      amplifier = Math.min(Math.max(0, Math.floor(amplifier)) + 1, 9);
    }

    if (effectId) {
      resolved++;
      resolvedVanilla.add(String(effectId).replace("minecraft:", ""));
    }

    const seconds = Math.max(0, Math.floor(durationTicks / 20));
    const min = Math.min(99, Math.floor(seconds / 60));
    const sec = seconds % 60;
    code += `d${String(min).padStart(2,"0")}:${String(sec).padStart(2,"0")}p${Math.max(0, amplifier)}`;
  }

  // Custom effects do not have a guaranteed WAILA icon. Keep them as text data so Lens
  // can still expose them instead of silently dropping information from add-ons.
  const custom = [];
  try {
    for (const effect of entity.getEffects()) {
      const raw = String(effect?.typeId ?? "");
      const short = raw.replace("minecraft:", "");
      if (!raw || EFFECT_ORDER.includes(short) || resolvedVanilla.has(short)) continue;
      const seconds = Math.max(0, Math.floor((effect.duration ?? 0) / 20));
      custom.push({
        typeId: raw,
        displayName: typeof effect.displayName === "string" && effect.displayName ? effect.displayName : (EXTRA_VANILLA_EFFECTS.has(short) ? short.replace(/_/g, " ").replace(/\b[a-z]/g, c => c.toUpperCase()) : short),
        amplifier: Math.max(1, Math.floor(effect.amplifier ?? 0) + 1),
        seconds
      });
      if (custom.length >= 3) break;
    }
  } catch {}

  return { code: code + `e${String(Math.min(resolved, MAX_EFFECTS)).padStart(2,"0")}`, count: Math.min(resolved, MAX_EFFECTS), custom };
}

function resolveOwnerFromId(ownerId) {
  if (!ownerId) return undefined;
  try {
    const entity = world.getEntity(ownerId);
    if (entity?.typeId === "minecraft:player") return entity.name;
  } catch {}
  try {
    for (const player of world.getAllPlayers()) {
      if (player.id === ownerId) return player.name;
    }
  } catch {}
  return undefined;
}

function tameInfo(entity) {
  try {
    const tameable = safeComponent(entity, "minecraft:tameable");
    if (tameable) {
      const isTamed = tameable.isTamed === true;
      let owner;
      let ownerId;
      try { owner = tameable.tamedToPlayer?.name; } catch {}
      try { ownerId = tameable.tamedToPlayerId; } catch {}
      if (!owner && ownerId) owner = resolveOwnerFromId(ownerId);
      return { tameable: true, isTamed, owner, ownerId };
    }
  } catch {}
  try {
    const mount = safeComponent(entity, "minecraft:tamemount");
    if (mount) {
      const isTamed = mount.isTamed === true;
      let owner;
      let ownerId;
      try { owner = mount.tamedToPlayer?.name; } catch {}
      try { ownerId = mount.tamedToPlayerId; } catch {}
      if (!owner && ownerId) owner = resolveOwnerFromId(ownerId);
      return { tameable: true, isTamed, owner, ownerId };
    }
  } catch {}
  if (safeComponent(entity, "minecraft:is_tamed")) return { tameable: true, isTamed: true, owner: undefined, ownerId: undefined };
  return undefined;
}

function shouldShowRideable(entity) {
  try {
    if (VANILLA_RIDEABLE.has(entity.typeId)) return true;
    // For custom entities, require the more specific tame-mount component rather than
    // generic rideable; many mobs expose rideable internally for passengers.
    if (!entity.typeId.startsWith("minecraft:") && safeComponent(entity, "minecraft:tamemount")) return true;
  } catch {}
  return false;
}

function entityTags(entity, enabled, taming) {
  if (!enabled) return NO_TAGS;
  const tags=[];
  if (safeComponent(entity, "minecraft:is_baby")) tags.push("ae");
  if (taming?.tameable && !taming.isTamed) tags.push("am");
  if (tags.length < 2 && shouldShowRideable(entity)) tags.push("ai");
  while (tags.length < 2) tags.push("zz");
  return `:${tags[0]},z;${tags[1]},z:`;
}

function readEntityProperty(entity, key) {
  if (typeof key !== "string" || !key) return undefined;
  try { return entity.getProperty(key); } catch { return undefined; }
}

function knowledgeEntityEnchantment(entity, enabled, knowledge) {
  if (!enabled) return undefined;
  let system;
  try { system = knowledge?.facts?.("entity", entity.typeId)?.entityEnchantments; } catch {}
  if (!system || typeof system !== "object") return undefined;

  if (readEntityProperty(entity, system.enabledProperty) !== true) return undefined;
  const rawType = readEntityProperty(entity, system.typeProperty);
  const type = typeof rawType === "string" && rawType ? rawType : system.none;
  const entry = system.vocabulary?.[type] ?? system.vocabulary?.[system.none];
  if (!entry) return undefined;

  const rawLevel = readEntityProperty(entity, system.levelProperty);
  const level = Math.max(0, Math.floor(Number(rawLevel) || 0));
  return Object.freeze({
    type,
    level: type === system.none ? 0 : level,
    labelKey: typeof entry.labelKey === "string" ? entry.labelKey : undefined,
    label: typeof entry.label === "string" ? entry.label : type.replace(/_/g, " "),
    source: system.system
  });
}

export function entityPortraitId(entity) {
  try {
    if (PORTRAIT_IGNORED.some(v => entity.typeId.includes(v))) return "0000000000000";
    const raw = entity.id ?? "0000000000000";
    const n = BigInt(raw);
    const abs = n < 0n ? -n : n;
    return `${n < 0n ? "-" : ""}${abs.toString().padStart(12,"0")}`;
  } catch { return "0000000000000"; }
}

export function collectEntityInfo(entity, player, settings, providerEntity, knowledge) {
  const nativeHealth = finiteHealth(entity);
  const health = providerEntity?.health && Number.isFinite(Number(providerEntity.health.current)) && Number.isFinite(Number(providerEntity.health.max))
    ? { current: Math.max(0, Math.floor(Number(providerEntity.health.current))), max: Math.max(1, Math.floor(Number(providerEntity.health.max))) }
    : nativeHealth;
  const healthEnabled = settings.showHealth === true;
  const armorEnabled = visibilityAllows(settings.entityArmorVisibility, player);
  const effectsEnabled = visibilityAllows(settings.entityEffectsVisibility, player);
  const tamingEnabled = visibilityAllows(settings.entityTamingVisibility, player);
  const tagsEnabled = visibilityAllows(settings.entityTagsVisibility, player);
  const taming = tamingEnabled || tagsEnabled ? tameInfo(entity) : undefined;
  const effects = encodeEffects(entity, effectsEnabled);
  return Object.freeze({
    health,
    healthCode: healthRenderer(health, healthEnabled, settings.healthDisplay),
    armorCode: armorRenderer(entity, armorEnabled, providerEntity?.armor, knowledge),
    effectCode: effects.code,
    effectCount: effects.count,
    customEffects: effects.custom,
    entityEnchantment: knowledgeEntityEnchantment(entity, true, knowledge),
    taming: tamingEnabled ? (providerEntity && (typeof providerEntity.tamed === "boolean" || providerEntity.owner)
      ? { tameable: true, isTamed: providerEntity.tamed ?? true, owner: providerEntity.owner }
      : taming) : undefined,
    tagCode: entityTags(entity, tagsEnabled, taming),
    portraitId: entityPortraitId(entity)
  });
}
