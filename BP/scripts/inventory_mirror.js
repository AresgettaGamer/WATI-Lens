/**
 * WATI Lens inventory mirror.
 * Adapted from r4isen1920/WAILA v5.1.1 (MIT).
 * The mirror briefly injects display-only copies into inventory collection slots so
 * Bedrock JSON UI can render real item/block icons, then restores the exact backup.
 */
import {
  EnchantmentTypes,
  ItemLockMode,
  ItemStack,
  system,
  world
} from "@minecraft/server";

const PROPERTY_TRACKED_SLOTS = "wati_lens:inventory_item_holder_slots";
const PROPERTY_ITEM_BACKUPS = "wati_lens:inventory_item_backups";
const PROPERTY_ITEM_BACKUPS_CHUNK_SUFFIX = "_chunk_";
const DYNAMIC_PROPERTY_CHUNK_LIMIT = 32760;
const DYNAMIC_PROPERTY_MAX_CHUNKS = 16;
const INVENTORY_MIRROR_START_SLOT = 9;
const INVENTORY_MIRROR_END_SLOT = 26;

function safeGet(fn) { try { return fn(); } catch { return undefined; } }
function trySet(fn) { try { fn(); } catch {} }

function serializeDurability(item) {
  const durability = safeGet(() => item.getComponent("minecraft:durability"));
  if (!durability || typeof durability.damage !== "number" || durability.damage <= 0) return undefined;
  return { damage: durability.damage };
}

function serializeEnchantments(item) {
  const enchantable = safeGet(() => item.getComponent("minecraft:enchantable"));
  if (!enchantable) return undefined;
  const enchantments = safeGet(() => enchantable.getEnchantments()) ?? [];
  if (!enchantments.length) return undefined;
  return enchantments.map(enchant => ({ id: enchant.type.id, level: enchant.level }));
}

function serializeDynamicProperties(item) {
  const ids = safeGet(() => item.getDynamicPropertyIds()) ?? [];
  if (!ids.length) return undefined;
  const out = [];
  for (const id of ids) {
    const value = safeGet(() => item.getDynamicProperty(id));
    if (value === undefined || value === null) continue;
    if (["boolean", "number", "string"].includes(typeof value)) {
      out.push({ id, type: typeof value, value });
    } else if (typeof value === "object" &&
      typeof value.x === "number" && typeof value.y === "number" && typeof value.z === "number") {
      out.push({ id, type: "vector3", value: { x: value.x, y: value.y, z: value.z } });
    }
  }
  return out.length ? out : undefined;
}

function serializeItemStack(item) {
  if (!item) return null;
  let snapshot;
  try { snapshot = item.clone(); } catch { return null; }
  if (!snapshot) return null;

  const data = { typeId: snapshot.typeId, amount: snapshot.amount };
  if (snapshot.keepOnDeath) data.keepOnDeath = true;
  if (snapshot.lockMode && snapshot.lockMode !== ItemLockMode.none) data.lockMode = snapshot.lockMode;
  if (snapshot.nameTag) data.nameTag = snapshot.nameTag;

  const canDestroy = safeGet(() => snapshot.getCanDestroy());
  if (canDestroy?.length) data.canDestroy = canDestroy;
  const canPlaceOn = safeGet(() => snapshot.getCanPlaceOn());
  if (canPlaceOn?.length) data.canPlaceOn = canPlaceOn;
  const lore = safeGet(() => snapshot.getLore());
  if (lore?.length) data.lore = lore;
  const durability = serializeDurability(snapshot);
  if (durability) data.durability = durability;
  const enchantments = serializeEnchantments(snapshot);
  if (enchantments?.length) data.enchantments = enchantments;
  const dynamicProperties = serializeDynamicProperties(snapshot);
  if (dynamicProperties?.length) data.dynamicProperties = dynamicProperties;
  return data;
}

function deserializeItemStack(data) {
  if (!data) return undefined;
  try {
    const amount = Math.max(1, data.amount ?? 1);
    const item = new ItemStack(data.typeId, amount);
    item.amount = amount;
    if (data.keepOnDeath !== undefined) item.keepOnDeath = data.keepOnDeath;
    item.lockMode = data.lockMode ?? ItemLockMode.none;
    if (data.nameTag !== undefined) item.nameTag = data.nameTag;
    if (data.lore) trySet(() => item.setLore(data.lore));
    if (data.canDestroy) trySet(() => item.setCanDestroy(data.canDestroy));
    if (data.canPlaceOn) trySet(() => item.setCanPlaceOn(data.canPlaceOn));

    if (data.dynamicProperties) {
      trySet(() => item.clearDynamicProperties());
      for (const prop of data.dynamicProperties) {
        trySet(() => item.setDynamicProperty(prop.id, prop.value));
      }
    }

    if (data.enchantments) {
      const enchantable = safeGet(() => item.getComponent("minecraft:enchantable"));
      if (enchantable) {
        trySet(() => enchantable.removeAllEnchantments());
        const toApply = [];
        for (const enchant of data.enchantments) {
          const type = EnchantmentTypes.get(enchant.id);
          if (type) toApply.push({ type, level: enchant.level });
        }
        if (toApply.length) trySet(() => enchantable.addEnchantments(toApply));
      }
    }

    if (data.durability) {
      const durability = safeGet(() => item.getComponent("minecraft:durability"));
      if (durability) trySet(() => { durability.damage = data.durability.damage ?? 0; });
    }
    return item;
  } catch {
    return undefined;
  }
}

function chunkString(value, maxLength) {
  const chunks = [];
  for (let cursor = 0; cursor < value.length; cursor += maxLength) chunks.push(value.slice(cursor, cursor + maxLength));
  return chunks.length ? chunks : [value];
}

function getBackupChunkId(index) {
  return index === 0 ? PROPERTY_ITEM_BACKUPS : `${PROPERTY_ITEM_BACKUPS}${PROPERTY_ITEM_BACKUPS_CHUNK_SUFFIX}${index}`;
}

function clearBackupPayload(player) {
  for (let index = 0; index < DYNAMIC_PROPERTY_MAX_CHUNKS; index++) {
    const id = getBackupChunkId(index);
    try { if (player.getDynamicProperty(id) !== undefined) player.setDynamicProperty(id, undefined); } catch {}
  }
}

function writeBackupPayload(player, payload) {
  if (!payload) { clearBackupPayload(player); return true; }
  const chunks = chunkString(payload, DYNAMIC_PROPERTY_CHUNK_LIMIT);
  if (chunks.length > DYNAMIC_PROPERTY_MAX_CHUNKS) return false;
  clearBackupPayload(player);
  try {
    for (let i = 0; i < chunks.length; i++) player.setDynamicProperty(getBackupChunkId(i), chunks[i]);
    return true;
  } catch { return false; }
}

function readBackupPayload(player) {
  const chunks = [];
  for (let index = 0; index < DYNAMIC_PROPERTY_MAX_CHUNKS; index++) {
    let value;
    try { value = player.getDynamicProperty(getBackupChunkId(index)); } catch { return ""; }
    if (typeof value !== "string") { if (index === 0) return ""; break; }
    chunks.push(value);
  }
  return chunks.join("");
}

function getBackupMap(player) {
  const payload = readBackupPayload(player);
  if (!payload) return {};
  try {
    const parsed = JSON.parse(payload);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch { return {}; }
}

function storeBackupMap(player, backups) {
  const sanitized = {};
  for (const [slot, value] of Object.entries(backups)) if (value !== undefined) sanitized[slot] = value ?? null;
  if (Object.keys(sanitized).length === 0) { clearBackupPayload(player); return true; }
  const payload = JSON.stringify(sanitized);
  if (payload.length > DYNAMIC_PROPERTY_CHUNK_LIMIT * DYNAMIC_PROPERTY_MAX_CHUNKS) return false;
  return writeBackupPayload(player, payload);
}

function getTrackedSlots(player) {
  let stored;
  try { stored = player.getDynamicProperty(PROPERTY_TRACKED_SLOTS); } catch { return []; }
  if (typeof stored !== "string" || !stored) return [];
  try { const parsed = JSON.parse(stored); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
}

function setTrackedSlots(player, slots) {
  try { player.setDynamicProperty(PROPERTY_TRACKED_SLOTS, slots.length ? JSON.stringify(slots) : undefined); } catch {}
}
function clearTrackedSlots(player) { setTrackedSlots(player, []); clearBackupPayload(player); }

function playerContainer(player) {
  try { return player.getComponent("minecraft:inventory")?.container; } catch { return undefined; }
}

function applyRequestToSlot(container, slotIndex, item) {
  if (!item) { try { container.setItem(slotIndex, undefined); } catch {} return; }
  let clone;
  try { clone = item.clone(); } catch { clone = undefined; }
  if (!clone) { try { container.setItem(slotIndex, undefined); } catch {} return; }
  clone.lockMode = ItemLockMode.slot;
  clone.keepOnDeath = true;
  clone.nameTag = "§7 §r";
  try { container.setItem(slotIndex, clone); } catch {}
}

function revertSlotsFromBackup(container, slots, backups) {
  for (const slotIndex of slots) {
    const original = deserializeItemStack(backups[String(slotIndex)]);
    try { container.setItem(slotIndex, original ?? undefined); } catch {}
  }
}

export function applyInventoryMirror(player, requests, mirrorAuxSlots = false) {
  if (!requests?.length) return false;
  const container = playerContainer(player);
  if (!container) return false;

  const tracked = new Set(getTrackedSlots(player));
  const backups = getBackupMap(player);
  const touched = new Set();

  for (const request of requests) {
    const slotIndex = request.slot;
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= container.size) continue;
    if (!tracked.has(slotIndex)) {
      const original = container.getItem(slotIndex);
      const serialized = serializeItemStack(original);
      // Never overwrite a real item unless we have a persistent, reconstructable backup.
      // Custom add-on items can expose data that ItemStack serialization cannot safely copy;
      // in that case Lens simply skips the visual mirror instead of risking inventory loss.
      if (original && serialized === null) {
        revertSlotsFromBackup(container, tracked, backups);
        clearTrackedSlots(player);
        return false;
      }
      backups[String(slotIndex)] = serialized;
      tracked.add(slotIndex);
    }
    applyRequestToSlot(container, slotIndex, request.item);
    touched.add(slotIndex);
  }

  if (mirrorAuxSlots) {
    for (let slotIndex = INVENTORY_MIRROR_START_SLOT; slotIndex <= INVENTORY_MIRROR_END_SLOT && slotIndex < container.size; slotIndex++) {
      if (touched.has(slotIndex)) continue;
      if (!tracked.has(slotIndex)) {
        const original = container.getItem(slotIndex);
        const serialized = serializeItemStack(original);
        if (original && serialized === null) {
          revertSlotsFromBackup(container, tracked, backups);
          clearTrackedSlots(player);
          return false;
        }
        backups[String(slotIndex)] = serialized;
        tracked.add(slotIndex);
      }
      applyRequestToSlot(container, slotIndex, undefined);
    }
  }

  if (!storeBackupMap(player, backups)) {
    revertSlotsFromBackup(container, tracked, backups);
    clearTrackedSlots(player);
    return false;
  }
  setTrackedSlots(player, Array.from(tracked).sort((a,b)=>a-b));
  return true;
}

export function restoreInventoryMirror(player) {
  const tracked = getTrackedSlots(player);
  if (!tracked.length) { clearTrackedSlots(player); return; }
  const container = playerContainer(player);
  if (!container) return; // keep persistent backup so playerSpawn can restore later
  const backups = getBackupMap(player);
  for (const slotIndex of tracked) {
    const original = deserializeItemStack(backups[String(slotIndex)]);
    try { container.setItem(slotIndex, original ?? undefined); } catch {}
    delete backups[String(slotIndex)];
  }
  storeBackupMap(player, backups);
  clearTrackedSlots(player);
}

export function createPrimaryIconRequest(source) {
  let item;
  try {
    if (source instanceof ItemStack) item = source.clone();
    else item = source.getItemStack?.(1, true) ?? new ItemStack(source.typeId, 1);
  } catch {
    try { item = new ItemStack(source.typeId, 1); } catch { item = undefined; }
  }
  if (item) item.amount = source instanceof ItemStack ? source.amount : 1;
  return { slot: 17, item };
}

export function createInventoryRequests(items) {
  return (items ?? []).map(({ item, slot }) => ({ slot: Math.min(9 + slot, 35), item }));
}

// If a disconnect/death happened during the two-tick mirror window, backups are
// persisted on the player and restored on their next initial spawn before Lens runs.
world.afterEvents.playerSpawn.subscribe(event => {
  if (!event.initialSpawn) return;
  system.run(() => {
    try { restoreInventoryMirror(event.player); } catch {}
  });
});
