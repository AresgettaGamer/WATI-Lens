import { system } from "@minecraft/server";

const PROTOCOL_VERSION = 1;
const RETRY_TICKS = 100;
const VALID_KINDS = new Set(["entity", "block", "item"]);

function titleCase(value) {
  return String(value ?? "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_.\\/+\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b[a-z]/g, c => c.toUpperCase());
}

function fallbackDescriptor(kind, typeId) {
  const raw = String(typeId ?? "unknown:content");
  const separator = raw.indexOf(":");
  const namespace = separator > 0 ? raw.slice(0, separator) : "unknown";
  const identifier = separator > 0 ? raw.slice(separator + 1) : raw;
  return Object.freeze({
    found: false,
    kind,
    typeId: raw,
    nameKey: undefined,
    fallbackName: titleCase(identifier) || "Unknown Content",
    preferWati: false,
    presentationRedirect: false,
    addonKey: undefined,
    addonName: namespace === "minecraft" ? "Minecraft" : (titleCase(namespace) || "Unknown Add-on")
  });
}

export function createWatiClient(consumerId = "wati_lens") {
  const cache = new Map();
  const pending = new Map();
  let sequence = 0;
  let readyVersion;

  const keyOf = (kind, typeId) => `${kind}\u0000${typeId}`;

  function request(kind, typeId) {
    const key = keyOf(kind, typeId);
    const last = pending.get(key);
    if (last !== undefined && system.currentTick - last < RETRY_TICKS) return;
    pending.set(key, system.currentTick);
    try {
      system.sendScriptEvent("wati:lookup", JSON.stringify({
        v: PROTOCOL_VERSION,
        c: consumerId,
        r: (++sequence).toString(36),
        k: kind,
        i: typeId
      }));
    } catch {
      // WATI Core is optional. Lens keeps a source/local fallback.
    }
  }

  system.afterEvents.scriptEventReceive.subscribe(event => {
    if (event.id === "wati:ready") {
      try {
        const msg = JSON.parse(event.message);
        if (msg?.v !== PROTOCOL_VERSION) return;
        if (readyVersion !== undefined && readyVersion !== msg.p) cache.clear();
        readyVersion = msg.p;
        pending.clear();
      } catch {}
      return;
    }
    if (event.id !== "wati:result") return;
    try {
      const result = JSON.parse(event.message);
      if (result?.v !== PROTOCOL_VERSION || result.c !== consumerId ||
          !VALID_KINDS.has(result.k) || typeof result.i !== "string") return;
      const fallback = fallbackDescriptor(result.k, result.i);
      cache.set(keyOf(result.k, result.i), Object.freeze({
        found: result.f === true,
        kind: result.k,
        typeId: result.i,
        nameKey: typeof result.n === "string" ? result.n : undefined,
        fallbackName: typeof result.d === "string" ? result.d : fallback.fallbackName,
        preferWati: result.o === true,
        presentationRedirect: typeof result.n === "string" && result.n.startsWith("wati.redirect."),
        addonKey: typeof result.ak === "string" ? result.ak : undefined,
        addonName: typeof result.a === "string" ? result.a : fallback.addonName
      }));
      pending.delete(keyOf(result.k, result.i));
    } catch {}
  }, { namespaces: ["wati"] });

  function resolve(kind, typeId) {
    if (!VALID_KINDS.has(kind)) return fallbackDescriptor(kind, typeId);
    const raw = String(typeId ?? "unknown:content");
    if (!raw.includes(":")) return fallbackDescriptor(kind, raw);
    const key = keyOf(kind, raw);
    const hit = cache.get(key);
    if (hit) return hit;
    request(kind, raw);
    return fallbackDescriptor(kind, raw);
  }

  return Object.freeze({
    resolve,
    isReady: () => readyVersion !== undefined,
    clearCache: () => { cache.clear(); pending.clear(); }
  });
}
