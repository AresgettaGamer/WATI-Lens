import { system } from "@minecraft/server";

export const LENS_PROVIDER_PROTOCOL_VERSION = 1;
const MAX_PROVIDERS = 64;
const MAX_ENTRIES = 1024;
const MAX_ENTRIES_PER_CHUNK = 32;
const MAX_NAMESPACES = 8;
const PROVIDER_ID = /^[a-z0-9_.-]{1,64}$/i;
const VALID_KINDS = new Set(["entity", "block", "item"]);
const MIN_PRIORITY = -1000;
const MAX_PRIORITY = 1000;

const providers = new Map();
// One target can now be described by more than one provider. Each bucket is
// providerId -> entry, allowing deterministic priority merges without one pack
// silently replacing another.
const entries = new Map();
const transactions = new Map();

const keyOf = (kind, id) => `${kind}\u0000${id}`;
const clampPriority = value => Number.isFinite(Number(value))
  ? Math.max(MIN_PRIORITY, Math.min(MAX_PRIORITY, Math.trunc(Number(value))))
  : 0;

function sendResult(provider, request, ok, code, extra = {}) {
  try {
    system.sendScriptEvent("wati_lens:provider_result", JSON.stringify({
      v: LENS_PROVIDER_PROTOCOL_VERSION, p: provider, r: request, ok, code, ...extra
    }));
  } catch {}
}

function cleanSource(source) {
  if (!source || typeof source !== "object") return undefined;
  const namespaces = Array.isArray(source.namespaces)
    ? [...new Set(source.namespaces.filter(v => typeof v === "string" && /^[a-z0-9_.-]{1,64}$/i.test(v)))].slice(0, MAX_NAMESPACES)
    : [];
  return Object.freeze({
    addonName: typeof source.addonName === "string" ? source.addonName.slice(0, 96) : undefined,
    addonKey: typeof source.addonKey === "string" ? source.addonKey.slice(0, 160) : undefined,
    namespaces
  });
}

function cleanEntry(raw, source, providerPriority) {
  if (!raw || typeof raw !== "object" || !VALID_KINDS.has(raw.kind) ||
      typeof raw.id !== "string" || !raw.id.includes(":")) return undefined;
  const targetKind = VALID_KINDS.has(raw.targetKind) ? raw.targetKind : raw.kind;
  const targetId = typeof raw.targetId === "string" && raw.targetId.includes(":") ? raw.targetId : undefined;
  const refreshTicks = Number.isInteger(raw.refreshTicks)
    ? Math.max(4, Math.min(200, raw.refreshTicks))
    : 10;
  return Object.freeze({
    kind: raw.kind,
    id: raw.id,
    targetKind,
    targetId,
    nameKey: typeof raw.nameKey === "string" ? raw.nameKey.slice(0, 160) : undefined,
    fallbackName: typeof raw.fallbackName === "string" ? raw.fallbackName.slice(0, 128) : undefined,
    addonKey: typeof raw.addonKey === "string" ? raw.addonKey.slice(0, 160) : source?.addonKey,
    addonName: typeof raw.addonName === "string" ? raw.addonName.slice(0, 96) : source?.addonName,
    presentationOnly: raw.presentationOnly !== false,
    vanillaEntityData: raw.vanillaEntityData === "none" ? "none" : "self",
    dynamicData: raw.dynamicData === true,
    refreshTicks,
    priority: raw.priority === undefined ? providerPriority : clampPriority(raw.priority)
  });
}

function removeProviderEntries(providerId) {
  for (const [key, bucket] of entries) {
    bucket.delete(providerId);
    if (bucket.size === 0) entries.delete(key);
  }
}

function sortedBucket(kind, id) {
  const bucket = entries.get(keyOf(kind, id));
  if (!bucket) return [];
  return [...bucket.values()].sort((a, b) => (b.priority - a.priority) || a.providerId.localeCompare(b.providerId));
}

function onBegin(msg) {
  const { p, r, t } = msg;
  if (!PROVIDER_ID.test(p ?? "") || typeof r !== "string" || typeof t !== "string") return;
  if (!providers.has(p) && providers.size >= MAX_PROVIDERS) return sendResult(p, r, false, "provider_limit");
  const count = Number(msg.n);
  if (!Number.isInteger(count) || count < 0 || count > MAX_ENTRIES) return sendResult(p, r, false, "invalid_entry_count");
  const source = cleanSource(msg.s);
  const priority = clampPriority(msg.priority);
  transactions.set(`${p}\u0000${t}`, { providerId: p, requestId: r, token: t, expected: count, source, priority, chunks: new Map() });
  sendResult(p, r, true, "begin_ok");
}

function onChunk(msg) {
  const tx = transactions.get(`${msg.p}\u0000${msg.t}`);
  if (!tx || tx.requestId !== msg.r) return;
  if (!Number.isInteger(msg.q) || msg.q < 0 || !Array.isArray(msg.e) || msg.e.length > MAX_ENTRIES_PER_CHUNK) {
    return sendResult(msg.p, msg.r, false, "invalid_chunk");
  }
  tx.chunks.set(msg.q, msg.e);
  sendResult(msg.p, msg.r, true, "chunk_ok", { q: msg.q });
}

function onCommit(msg) {
  const txKey = `${msg.p}\u0000${msg.t}`;
  const tx = transactions.get(txKey);
  if (!tx || tx.requestId !== msg.r) return;
  const ordered = [...tx.chunks.entries()].sort((a,b) => a[0]-b[0]).flatMap(([,v]) => v);
  if (ordered.length !== tx.expected) {
    transactions.delete(txKey);
    return sendResult(msg.p, msg.r, false, "entry_count_mismatch", { expected: tx.expected, received: ordered.length });
  }
  const cleaned = [];
  for (const raw of ordered) {
    const entry = cleanEntry(raw, tx.source, tx.priority);
    if (!entry) {
      transactions.delete(txKey);
      return sendResult(msg.p, msg.r, false, "invalid_entry");
    }
    cleaned.push(entry);
  }
  removeProviderEntries(msg.p);
  providers.set(msg.p, Object.freeze({ id: msg.p, source: tx.source, priority: tx.priority, count: cleaned.length }));
  for (const entry of cleaned) {
    const key = keyOf(entry.kind, entry.id);
    let bucket = entries.get(key);
    if (!bucket) entries.set(key, bucket = new Map());
    bucket.set(msg.p, Object.freeze({ ...entry, providerId: msg.p }));
  }
  transactions.delete(txKey);
  sendResult(msg.p, msg.r, true, "commit_ok", { count: cleaned.length, priority: tx.priority });
}

function onUnregister(msg) {
  if (!PROVIDER_ID.test(msg?.p ?? "")) return;
  removeProviderEntries(msg.p);
  providers.delete(msg.p);
  for (const key of [...transactions.keys()]) if (key.startsWith(`${msg.p}\u0000`)) transactions.delete(key);
  if (typeof msg.r === "string") sendResult(msg.p, msg.r, true, "unregister_ok");
}

system.afterEvents.scriptEventReceive.subscribe(event => {
  if (!event.id.startsWith("wati_lens:provider_")) return;
  if (event.id === "wati_lens:provider_result" || event.id === "wati_lens:provider_discover") return;
  let msg;
  try { msg = JSON.parse(event.message); } catch { return; }
  if (msg?.v !== LENS_PROVIDER_PROTOCOL_VERSION) return;
  if (event.id === "wati_lens:provider_begin") onBegin(msg);
  else if (event.id === "wati_lens:provider_chunk") onChunk(msg);
  else if (event.id === "wati_lens:provider_commit") onCommit(msg);
  else if (event.id === "wati_lens:provider_unregister") onUnregister(msg);
}, { namespaces: ["wati_lens"] });

export function resolveLensAlias(kind, id) {
  return sortedBucket(kind, id)[0];
}

export function resolveDynamicProviders(kind, id, canonicalKind, canonicalId) {
  const byProvider = new Map();
  // Exact target wins over a canonical fallback for the same provider.
  for (const entry of sortedBucket(kind, id)) if (entry.dynamicData) byProvider.set(entry.providerId, entry);
  if (canonicalKind && canonicalId) {
    for (const entry of sortedBucket(canonicalKind, canonicalId)) {
      if (entry.dynamicData && !byProvider.has(entry.providerId)) byProvider.set(entry.providerId, entry);
    }
  }
  return [...byProvider.values()].sort((a,b) => (b.priority - a.priority) || a.providerId.localeCompare(b.providerId));
}

// Backward-compatible helper for code that only expects one dynamic provider.
export function resolveDynamicProvider(kind, id, canonicalKind, canonicalId) {
  return resolveDynamicProviders(kind, id, canonicalKind, canonicalId)[0];
}

export function providerStats() {
  let totalEntries = 0;
  let dynamicEntries = 0;
  for (const bucket of entries.values()) {
    totalEntries += bucket.size;
    for (const entry of bucket.values()) if (entry.dynamicData) dynamicEntries++;
  }
  return Object.freeze({ providers: providers.size, entries: totalEntries, dynamicEntries });
}
