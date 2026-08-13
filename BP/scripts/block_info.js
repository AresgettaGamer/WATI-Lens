import { EquipmentSlot } from "@minecraft/server";
import { visibilityAllows, isContainerInspectionAllowed } from "./settings.js";

const CROP_PROFILES = Object.freeze({
  "minecraft:wheat": { state: "growth", max: 7 },
  "minecraft:potatoes": { state: "growth", max: 7 },
  "minecraft:carrots": { state: "growth", max: 7 },
  "minecraft:beetroot": { state: "growth", max: 7 },
  "minecraft:pumpkin_stem": { state: "growth", max: 7 },
  "minecraft:melon_stem": { state: "growth", max: 7 },
  "minecraft:sweet_berry_bush": { state: "growth", max: 3 },
  "minecraft:cocoa": { state: "age", max: 3 },
  "minecraft:nether_wart": { state: "age", max: 3 },
  "minecraft:pitcher_crop": { state: "growth", max: 4 },
  "minecraft:torchflower_crop": { state: "growth", max: 7 },

  // Better on Bedrock fallback compatibility while it has no Lens Provider.
  "better_on_bedrock:tomato_crop": { state: "better_on_bedrock:growth_stage", max: 2 },
  "better_on_bedrock:barley_crop": { state: "better_on_bedrock:growth_stage", max: 3 },
  "better_on_bedrock:cabbage_crop": { state: "better_on_bedrock:growth_stage", max: 4 },
  "better_on_bedrock:onion_crop": { state: "better_on_bedrock:growth_stage", max: 3 },
  "better_on_bedrock:grape": { state: "better_on_bedrock:growth_stage", max: 3 },
  "better_on_bedrock:blueberry_block": { state: "better_on_bedrock:growth_stage", max: 3 },
  "better_on_bedrock:eggplant_crop": { state: "better_on_bedrock:growth_stage", max: 2 }
});

const TOOL_KEYS = Object.freeze({
  shears: "wati_lens.tool.shears",
  sword: "wati_lens.tool.sword",
  hoe: "wati_lens.tool.hoe",
  shovel: "wati_lens.tool.shovel",
  pickaxe: "wati_lens.tool.pickaxe",
  axe: "wati_lens.tool.axe",
  hand: "wati_lens.tool.hand"
});

function allStates(block) {
  try { return block.permutation.getAllStates(); }
  catch { return {}; }
}

function getState(block, key) {
  try { return block.permutation.getState(key); }
  catch { return undefined; }
}

function getTags(value) {
  try { return value.getTags(); }
  catch { return []; }
}

function has(tags, tag) { return tags.includes(tag); }

function mainHand(player) {
  try {
    return player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
  } catch { return undefined; }
}

function itemKind(stack) {
  if (!stack) return "hand";
  const id = stack.typeId;
  const tags = getTags(stack);
  if (id === "minecraft:shears") return "shears";
  if (has(tags, "minecraft:is_pickaxe") || id.endsWith("_pickaxe")) return "pickaxe";
  if (has(tags, "minecraft:is_axe") || id.endsWith("_axe")) return "axe";
  if (has(tags, "minecraft:is_shovel") || id.endsWith("_shovel")) return "shovel";
  if (has(tags, "minecraft:is_hoe") || id.endsWith("_hoe")) return "hoe";
  if (has(tags, "minecraft:is_sword") || id.endsWith("_sword")) return "sword";
  return "other";
}

function toolTier(stack, knowledge) {
  if (!stack) return -1;
  const id = stack.typeId;
  try {
    const level = Number(knowledge?.facts?.("item", id)?.tool?.level);
    if (Number.isFinite(level)) return Math.max(0, Math.min(3, Math.floor(level)));
  } catch {}
  // Copper tools are between stone and iron in speed/durability, but their
  // harvesting capability does not unlock additional materials beyond stone.
  if (id.includes("netherite_") || id.includes("diamond_")) return 3;
  if (id.includes("iron_")) return 2;
  if (id.includes("copper_") || id.includes("stone_")) return 1;
  if (id.includes("golden_") || id.includes("wooden_")) return 0;
  return 0;
}

function requiredTier(tags) {
  if (has(tags, "minecraft:diamond_tier_destructible")) return 3;
  if (has(tags, "minecraft:iron_tier_destructible")) return 2;
  if (has(tags, "minecraft:stone_tier_destructible")) return 1;
  return 0;
}

function toolCandidates(block) {
  const tags = getTags(block);
  const candidates = [];
  const add = kind => { if (!candidates.includes(kind)) candidates.push(kind); };

  // Same broad ordering used by modern WAILA-style overlays: special tools
  // first, then ordinary mining tools. Limit to two useful recommendations.
  if (has(tags, "minecraft:is_shears_item_destructible")) add("shears");
  if (has(tags, "minecraft:is_sword_item_destructible")) add("sword");
  if (has(tags, "minecraft:is_hoe_item_destructible")) add("hoe");
  if (has(tags, "minecraft:is_shovel_item_destructible")) add("shovel");
  if (has(tags, "minecraft:is_pickaxe_item_destructible")) add("pickaxe");
  if (has(tags, "minecraft:is_axe_item_destructible")) add("axe");

  // Fallbacks for older/custom blocks that expose generic tags only.
  if (candidates.length === 0) {
    if (has(tags, "stone") || has(tags, "metal") || block.typeId.includes("_ore")) add("pickaxe");
    else if (has(tags, "wood") || has(tags, "log")) add("axe");
    else if (has(tags, "dirt") || has(tags, "sand") || has(tags, "gravel")) add("shovel");
  }
  return { tags, kinds: candidates.slice(0, 2) };
}


function recommendedTool(kind, tier) {
  if (kind === "shears") return { key: "wati_lens.tool.recommended.shears", itemId: "minecraft:shears" };
  if (kind === "axe") return { key: "wati_lens.tool.recommended.wooden_axe", itemId: "minecraft:wooden_axe" };
  if (kind === "shovel") return { key: "wati_lens.tool.recommended.wooden_shovel", itemId: "minecraft:wooden_shovel" };
  if (kind === "hoe") return { key: "wati_lens.tool.recommended.wooden_hoe", itemId: "minecraft:wooden_hoe" };
  if (kind === "sword") return { key: "wati_lens.tool.recommended.wooden_sword", itemId: "minecraft:wooden_sword" };
  if (kind === "pickaxe") {
    if (tier >= 3) return { key: "wati_lens.tool.recommended.diamond_pickaxe", itemId: "minecraft:diamond_pickaxe" };
    if (tier >= 2) return { key: "wati_lens.tool.recommended.iron_pickaxe", itemId: "minecraft:iron_pickaxe" };
    if (tier >= 1) return { key: "wati_lens.tool.recommended.stone_pickaxe", itemId: "minecraft:stone_pickaxe" };
    return { key: "wati_lens.tool.recommended.wooden_pickaxe", itemId: "minecraft:wooden_pickaxe" };
  }
  return undefined;
}

function describeTool(block, player, knowledge) {
  const { tags, kinds } = toolCandidates(block);
  if (kinds.length === 0) return undefined;
  const held = mainHand(player);
  const heldKind = itemKind(held);
  const tier = requiredTier(tags);
  const entries = kinds.map(kind => {
    const requiredTierForKind = kind === "pickaxe" ? tier : 0;
    return {
      kind,
      nameKey: TOOL_KEYS[kind],
      correct: heldKind === kind && (kind !== "pickaxe" || toolTier(held, knowledge) >= tier),
      requiredTier: requiredTierForKind,
      recommended: recommendedTool(kind, requiredTierForKind)
    };
  });
  return { entries, heldKind };
}

function describeGrowth(block) {
  const profile = CROP_PROFILES[block.typeId];
  if (!profile) return undefined;
  const current = Number(getState(block, profile.state));
  if (!Number.isFinite(current)) return undefined;
  const clamped = Math.max(0, Math.min(profile.max, current));
  const percent = profile.max > 0 ? Math.round((clamped / profile.max) * 100) : 100;
  return { current: clamped, max: profile.max, percent, mature: clamped >= profile.max };
}

function describeLevels(block) {
  const out = [];
  const honey = getState(block, "honey_level");
  if (typeof honey === "number") out.push({ key: "wati_lens.level.honey", current: honey, max: 5 });
  const compost = getState(block, "composter_fill_level");
  if (typeof compost === "number") out.push({ key: "wati_lens.level.compost", current: compost, max: 8 });
  return out;
}


function titleCaseId(value) {
  const raw = String(value ?? "");
  const id = raw.includes(":") ? raw.split(":", 2)[1] : raw;
  return id.replace(/[_./+-]+/g, " ").replace(/\s+/g, " ").trim().replace(/\b[a-z]/g, c => c.toUpperCase());
}

function describeRedstone(block) {
  try {
    const power = block.getRedstonePower();
    if (typeof power !== "number" || !Number.isFinite(power)) return undefined;
    return Math.max(0, Math.min(15, Math.floor(power)));
  } catch { return undefined; }
}

function inventoryToken(typeId) {
  const id = String(typeId ?? "");
  if (["minecraft:furnace", "minecraft:lit_furnace", "minecraft:blast_furnace", "minecraft:lit_blast_furnace", "minecraft:smoker", "minecraft:lit_smoker"].includes(id)) return "furnace";
  if (id === "minecraft:brewing_stand") return "brewstand";
  if (["minecraft:hopper"].includes(id)) return "hopper";
  if (["minecraft:dropper", "minecraft:dispenser"].includes(id)) return "dropper";
  if (id === "minecraft:chest" || id === "minecraft:trapped_chest" || id === "minecraft:barrel" || id.includes("shulker_box") || id.includes("copper_chest")) return "chest";
  return undefined;
}

function isFurnaceLike(typeId) {
  return ["minecraft:furnace", "minecraft:lit_furnace", "minecraft:blast_furnace", "minecraft:lit_blast_furnace", "minecraft:smoker", "minecraft:lit_smoker"].includes(typeId);
}

function furnaceActive(block) {
  if (!isFurnaceLike(block.typeId)) return undefined;
  if (block.typeId.includes("lit_")) return true;
  for (const state of ["lit", "lit_bit", "minecraft:lit_bit"]) {
    const value = getState(block, state);
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
  }
  return false;
}

function cloneStack(stack) {
  try { return stack?.clone(); } catch { return stack; }
}

function aggregateStackableItems(items) {
  const order = [];
  const buckets = new Map();
  for (const item of items) {
    if (!item) continue;
    let stackable = false;
    try { stackable = item.isStackable === true && Number(item.maxAmount) > 1; } catch {}
    if (!stackable) { order.push({ kind: "single", stack: item }); continue; }
    const key = item.typeId;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { template: item, max: Math.max(1, Number(item.maxAmount) || 64), total: 0 };
      buckets.set(key, bucket);
      order.push({ kind: "bucket", key });
    }
    bucket.total += Math.max(0, Number(item.amount) || 0);
  }
  const out = [];
  for (const entry of order) {
    if (entry.kind === "single") { out.push(cloneStack(entry.stack)); continue; }
    const bucket = buckets.get(entry.key);
    if (!bucket) continue;
    let remaining = bucket.total;
    while (remaining > 0) {
      const amount = Math.min(bucket.max, remaining);
      let clone = cloneStack(bucket.template);
      if (clone) { try { clone.amount = amount; } catch {} out.push(clone); }
      remaining -= amount;
    }
    buckets.delete(entry.key);
  }
  return out.filter(Boolean);
}

function describeContainer(block, settings) {
  let container;
  try { container = block.getComponent("minecraft:inventory")?.container; } catch {}
  if (!container) return undefined;

  const nonEmpty = [];
  let usedSlots = 0;
  for (let slot = 0; slot < container.size; slot++) {
    let stack;
    try { stack = container.getItem(slot); } catch {}
    if (!stack || stack.typeId === "minecraft:air" || stack.amount <= 0) continue;
    usedSlots++;
    nonEmpty.push({ slot, item: cloneStack(stack) });
  }

  const token = inventoryToken(block.typeId);
  const preview = [];
  let overflow = 0;
  const slotLimit = Math.max(9, Math.min(27, Number(settings?.containerSlotLimit) || 18));

  // WAILA's two-row renderer has 18 collection positions, with position 8
  // reserved for the primary block icon. Large containers are compacted into
  // the remaining 17 positions; small machine inventories preserve slot order.
  if (token && container.size > 18) {
    const aggregated = aggregateStackableItems(nonEmpty.map(e => e.item));
    const allowedSlots = [];
    for (let index = 0; index < slotLimit; index++) if (index !== 8) allowedSlots.push(index);
    for (let i = 0; i < allowedSlots.length && i < aggregated.length; i++) {
      preview.push({ slot: allowedSlots[i], item: aggregated[i] });
    }
    overflow = Math.max(0, aggregated.length - preview.length);
  } else if (token) {
    for (const entry of nonEmpty) {
      const mapped = entry.slot < 8 ? entry.slot : entry.slot + 1;
      if (mapped >= slotLimit) { overflow++; continue; }
      preview.push({ slot: mapped, item: entry.item });
    }
  }

  const aggregatedSummary = aggregateStackableItems(nonEmpty.map(e => e.item));
  const summary = aggregatedSummary.slice(0, 6).map(item => ({ item, amount: item?.amount ?? 0 }));
  const summaryOverflow = Math.max(0, aggregatedSummary.length - summary.length);
  return {
    size: container.size,
    usedSlots,
    token,
    preview,
    overflow,
    summary,
    summaryOverflow,
    furnaceActive: furnaceActive(block)
  };
}
function stateColor(value) {
  if (typeof value === "boolean") return value ? "§a" : "§c";
  if (typeof value === "number") return "§3";
  return "§e";
}

function describeStates(block) {
  const states = allStates(block);
  const keys = Object.keys(states).sort();
  if (keys.length === 0) return [];
  const MAX_VISIBLE = 8;
  const visible = keys.slice(0, MAX_VISIBLE).map(key => ({
    key: key.startsWith("minecraft:") ? key.slice(10) : key,
    value: states[key],
    color: stateColor(states[key])
  }));
  return { entries: visible, overflow: Math.max(0, keys.length - visible.length) };
}


function toolIconCode(entry) {
  if (!entry) return "zz";
  if (entry.kind === "pickaxe") {
    if (entry.requiredTier >= 3) return "ad";
    if (entry.requiredTier >= 2) return "ac";
    if (entry.requiredTier >= 1) return "ab";
    return "aa";
  }
  if (entry.kind === "axe") return "ba";
  if (entry.kind === "shovel") return "ca";
  if (entry.kind === "hoe") return "da";
  if (entry.kind === "sword") return "ea";
  if (entry.kind === "shears") return "fc";
  return "zz";
}

export function buildToolIconProtocol(tool) {
  const entries = tool?.entries ?? [];
  const encode = (entry) => entry ? `${toolIconCode(entry)},${entry.correct ? "a" : "b"}` : "zz,z";
  return `${encode(entries[0])};${encode(entries[1])}:`;
}

export function collectBlockInfo(block, player, settings, knowledge) {
  const containerAllowed = isContainerInspectionAllowed() && visibilityAllows(settings.containerInventoryVisibility, player);
  return Object.freeze({
    growth: visibilityAllows(settings.cropGrowthVisibility, player) ? describeGrowth(block) : undefined,
    tool: visibilityAllows(settings.effectiveToolVisibility, player) ? describeTool(block, player, knowledge) : undefined,
    levels: visibilityAllows(settings.blockLevelsVisibility, player) ? describeLevels(block) : [],
    redstone: visibilityAllows(settings.redstoneVisibility, player) ? describeRedstone(block) : undefined,
    furnace: visibilityAllows(settings.furnaceStatusVisibility, player) && isFurnaceLike(block.typeId) ? { active: furnaceActive(block) === true } : undefined,
    container: containerAllowed ? describeContainer(block, settings) : undefined,
    states: visibilityAllows(settings.blockStatesVisibility, player) ? describeStates(block) : undefined
  });
}
