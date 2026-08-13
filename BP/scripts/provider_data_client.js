import { system } from "@minecraft/server";
import { resolveDynamicProviders } from "./provider_registry.js";

export const LENS_DATA_PROTOCOL_VERSION = 1;
const VALID_VISIBILITY = new Set(["always", "when_sneaking", "when_not_sneaking", "never"]);
const VALID_COLORS = new Set(["white", "gray", "dark_gray", "red", "green", "yellow", "aqua", "blue", "light_purple", "gold"]);
const MAX_LINES_PER_PROVIDER = 8;
const MAX_LINES_MERGED = 8;
const MAX_RESULT_MESSAGE_CHARS = 32768;
const REQUEST_TIMEOUT_TICKS = 100;
const ERROR_BACKOFF_TICKS = 40;
const cache = new Map();
const pending = new Map();
let sequence = 0;

function targetKey(target, providerId) {
  if (target.kind === "block") {
    const l = target.block.location;
    return `${providerId}|b|${target.block.dimension.id}|${l.x},${l.y},${l.z}`;
  }
  const entityId = target.entity?.id;
  if (entityId) return `${providerId}|e|${entityId}`;
  return `${providerId}|${target.kind}|${target.typeId}`;
}

function locator(target) {
  if (target.kind === "block") {
    const l = target.block.location;
    return { b: { d: target.block.dimension.id, x: l.x, y: l.y, z: l.z } };
  }
  if (target.entity?.id) return { e: target.entity.id };
  return {};
}

function cleanLine(line) {
  if (!line || typeof line !== "object") return undefined;
  const label = typeof line.label === "string" ? line.label.slice(0, 80) : undefined;
  const labelKey = typeof line.labelKey === "string" ? line.labelKey.slice(0, 160) : undefined;
  const value = ["string","number","boolean"].includes(typeof line.value) ? String(line.value).slice(0, 160) : undefined;
  const valueKey = typeof line.valueKey === "string" ? line.valueKey.slice(0, 160) : undefined;
  if (!label && !labelKey && value === undefined && !valueKey) return undefined;
  return Object.freeze({
    id: typeof line.id === "string" ? line.id.slice(0, 64) : undefined,
    label,
    labelKey,
    value,
    valueKey,
    color: VALID_COLORS.has(line.color) ? line.color : "white",
    visibility: VALID_VISIBILITY.has(line.visibility) ? line.visibility : "always"
  });
}

function cleanEntity(raw) {
  if (!raw || typeof raw !== "object") return undefined;
  let armor;
  if (Number.isFinite(Number(raw.armor))) armor = Math.max(0, Math.min(20, Math.round(Number(raw.armor))));
  let health;
  if (raw.health && Number.isFinite(Number(raw.health.current)) && Number.isFinite(Number(raw.health.max)) && Number(raw.health.max) > 0) {
    health = { current: Math.max(0, Number(raw.health.current)), max: Math.max(1, Number(raw.health.max)) };
  }
  return Object.freeze({
    armor,
    health,
    owner: typeof raw.owner === "string" ? raw.owner.slice(0, 80) : undefined,
    tamed: typeof raw.tamed === "boolean" ? raw.tamed : undefined,
    baby: typeof raw.baby === "boolean" ? raw.baby : undefined
  });
}

function cleanData(raw) {
  if (!raw || typeof raw !== "object") return Object.freeze({ lines: [] });
  const lines = Array.isArray(raw.lines) ? raw.lines.map(cleanLine).filter(Boolean).slice(0, MAX_LINES_PER_PROVIDER) : [];
  return Object.freeze({ lines, entity: cleanEntity(raw.entity) });
}

function prunePending() {
  for (const [id, req] of pending) {
    if (system.currentTick - req.tick > REQUEST_TIMEOUT_TICKS) {
      pending.delete(id);
      cache.set(req.cacheKey, { data: undefined, tick: system.currentTick, ttl: ERROR_BACKOFF_TICKS, error: "timeout" });
    }
  }
}

system.afterEvents.scriptEventReceive.subscribe(event => {
  if (event.id !== "wati_lens:data_result") return;
  if (typeof event.message !== "string" || event.message.length > MAX_RESULT_MESSAGE_CHARS) return;
  let msg;
  try { msg = JSON.parse(event.message); } catch { return; }
  if (msg?.v !== LENS_DATA_PROTOCOL_VERSION || typeof msg.r !== "string" || typeof msg.p !== "string") return;
  const req = pending.get(msg.r);
  if (!req || req.providerId !== msg.p) return;
  pending.delete(msg.r);
  if (msg.ok !== true) {
    cache.set(req.cacheKey, {
      data: undefined,
      tick: system.currentTick,
      ttl: Math.max(ERROR_BACKOFF_TICKS, req.refreshTicks ?? 10),
      error: typeof msg.code === "string" ? msg.code.slice(0, 128) : "provider_error"
    });
    return;
  }
  const ttl = Number.isInteger(msg.ttl) ? Math.max(4, Math.min(200, msg.ttl)) : req.refreshTicks;
  cache.set(req.cacheKey, { data: cleanData(msg.data), tick: system.currentTick, ttl, error: undefined });
}, { namespaces: ["wati_lens"] });

function request(provider, target, identity, player, cacheKey) {
  const requestId = `${system.currentTick.toString(36)}${(++sequence).toString(36)}`;
  pending.set(requestId, {
    providerId: provider.providerId,
    cacheKey,
    refreshTicks: provider.refreshTicks ?? 10,
    tick: system.currentTick
  });
  try {
    system.sendScriptEvent("wati_lens:data_request", JSON.stringify({
      v: LENS_DATA_PROTOCOL_VERSION,
      p: provider.providerId,
      r: requestId,
      k: target.kind,
      i: target.typeId,
      ck: identity.canonicalKind,
      ci: identity.canonicalId,
      u: player.id,
      ...locator(target)
    }));
  } catch {
    pending.delete(requestId);
    cache.set(cacheKey, { data: undefined, tick: system.currentTick, ttl: ERROR_BACKOFF_TICKS, error: "send_failed" });
  }
}

function getOne(provider, target, identity, player) {
  const key = targetKey(target, provider.providerId);
  const hit = cache.get(key);
  const stale = !hit || system.currentTick - hit.tick >= (hit.ttl ?? provider.refreshTicks ?? 10);
  let hasPending = false;
  for (const req of pending.values()) {
    if (req.cacheKey === key) { hasPending = true; break; }
  }
  if (stale && !hasPending) request(provider, target, identity, player, key);
  return hit?.data;
}

function mergeProviderData(providers, values) {
  const lines = [];
  const entity = {};
  let hasEntity = false;
  // providers is already priority-descending. The first provider that defines a
  // semantic field wins, while contextual lines from all providers are combined.
  for (let i = 0; i < providers.length; i++) {
    const data = values[i];
    if (!data) continue;
    for (const line of data.lines ?? []) {
      if (lines.length >= MAX_LINES_MERGED) break;
      lines.push(line);
    }
    const e = data.entity;
    if (!e) continue;
    if (entity.armor === undefined && e.armor !== undefined) { entity.armor = e.armor; hasEntity = true; }
    if (entity.health === undefined && e.health !== undefined) { entity.health = e.health; hasEntity = true; }
    if (entity.owner === undefined && e.owner !== undefined) { entity.owner = e.owner; hasEntity = true; }
    if (entity.tamed === undefined && e.tamed !== undefined) { entity.tamed = e.tamed; hasEntity = true; }
    if (entity.baby === undefined && e.baby !== undefined) { entity.baby = e.baby; hasEntity = true; }
  }
  if (!lines.length && !hasEntity) return undefined;
  return Object.freeze({ lines: Object.freeze(lines), entity: hasEntity ? Object.freeze(entity) : undefined });
}

export function getProviderDynamicData(target, identity, player) {
  prunePending();
  const providers = resolveDynamicProviders(target.kind, target.typeId, identity.canonicalKind, identity.canonicalId);
  if (!providers.length) return undefined;
  const values = providers.map(provider => getOne(provider, target, identity, player));
  return mergeProviderData(providers, values);
}

export function clearProviderDynamicCache() {
  cache.clear();
  pending.clear();
}
