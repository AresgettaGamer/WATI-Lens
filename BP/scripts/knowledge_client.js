import { system } from "@minecraft/server";

// WATI Core's Codex/Knowledge protocol is intentionally reused here. Lens keeps its
// legacy lookup v1 client separate so identity continues to work with older Core builds.
const KNOWLEDGE_PROTOCOL_VERSION = 3;
const REQUEST_TIMEOUT_TICKS = 100;

export function createWatiKnowledgeClient(consumerId = "wati_lens_knowledge") {
  if (!/^[a-z0-9_.-]{1,64}$/i.test(consumerId)) throw new TypeError("Invalid WATI knowledge consumer id.");
  const cache = new Map();
  const pending = new Map();
  let sequence = 0;
  let coreVersion;
  let coreKnowledgeSchema;

  function keyOf(kind, typeId) { return `${kind}\u0000${typeId}`; }

  function request(kind, typeId) {
    const key = keyOf(kind, typeId);
    if (pending.has(key)) return;
    const requestId = `lk${(++sequence).toString(36)}`;
    const timeout = system.runTimeout(() => {
      pending.delete(key);
    }, REQUEST_TIMEOUT_TICKS);
    pending.set(key, { requestId, timeout });
    try {
      system.sendScriptEvent("wati:knowledge", JSON.stringify({
        v: KNOWLEDGE_PROTOCOL_VERSION,
        c: consumerId,
        r: requestId,
        k: kind,
        i: typeId
      }));
    } catch {
      try { system.clearRun(timeout); } catch {}
      pending.delete(key);
    }
  }

  system.afterEvents.scriptEventReceive.subscribe(event => {
    if (event.id === "wati:ready") {
      try {
        const message = JSON.parse(event.message);
        const supported = Array.isArray(message?.cvs)
          ? message.cvs.includes(KNOWLEDGE_PROTOCOL_VERSION)
          : message?.cvc === KNOWLEDGE_PROTOCOL_VERSION || message?.cv === KNOWLEDGE_PROTOCOL_VERSION;
        if (!supported) return;
        if (coreVersion !== undefined && coreVersion !== message.p) {
          cache.clear(); pending.clear();
        }
        coreVersion = message.p;
      } catch {}
      return;
    }
    if (event.id !== "wati:knowledge_result") return;
    try {
      const message = JSON.parse(event.message);
      if (message?.v !== KNOWLEDGE_PROTOCOL_VERSION || message.c !== consumerId || typeof message.r !== "string") return;
      const key = keyOf(message.k ?? message.kind, message.id ?? message.i);
      // Older Core builds return id, current build also returns id. Resolve a pending
      // request by request id as a fallback to remain compatible if shape changes additively.
      let matchedKey = key;
      let waiter = pending.get(matchedKey);
      if (!waiter || waiter.requestId !== message.r) {
        matchedKey = [...pending.entries()].find(([, value]) => value.requestId === message.r)?.[0];
        waiter = matchedKey ? pending.get(matchedKey) : undefined;
      }
      if (!matchedKey || !waiter) return;
      try { system.clearRun(waiter.timeout); } catch {}
      pending.delete(matchedKey);
      cache.set(matchedKey, Object.freeze(message));
      if (Number.isFinite(Number(message.schema))) coreKnowledgeSchema = Number(message.schema);
    } catch {}
  }, { namespaces: ["wati"] });

  function resolve(kind, typeId) {
    if (typeof kind !== "string" || typeof typeId !== "string" || !typeId.includes(":")) return undefined;
    const key = keyOf(kind, typeId);
    const hit = cache.get(key);
    if (!hit) request(kind, typeId);
    return hit;
  }

  function facts(kind, typeId) {
    return resolve(kind, typeId)?.facts;
  }

  return Object.freeze({
    protocolVersion: KNOWLEDGE_PROTOCOL_VERSION,
    resolve,
    facts,
    clearCache: () => { cache.clear(); pending.clear(); },
    stats: () => Object.freeze({ cached: cache.size, pending: pending.size, coreVersion, knowledgeSchema: coreKnowledgeSchema }),
    isReady: () => coreVersion !== undefined
  });
}
