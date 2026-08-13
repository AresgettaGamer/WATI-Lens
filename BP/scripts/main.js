import { system, world } from "@minecraft/server";
import { createWatiClient } from "./wati_client.js";
import { createWatiKnowledgeClient } from "./knowledge_client.js";
import { getPlayerSettings } from "./settings.js";
import { scanTarget } from "./scanner.js";
import { resolveVisualIdentity } from "./resolver.js";
import { buildLensDisplay, buildClearTitle, sourceLocalizationKey } from "./renderer.js";
import { providerStats } from "./provider_registry.js";
import { applyInventoryMirror, restoreInventoryMirror } from "./inventory_mirror.js";
import { inspectArmorDebug } from "./entity_info.js";
import { getProviderDynamicData } from "./provider_data_client.js";

const VERSION = "1.0.0";
const PROTOCOL_VERSION = 1;
const SCAN_INTERVAL = 4;
const MAX_DISTANCE = 7.5;
const TITLE_STAY_TICKS = 12;
const SAME_TARGET_REFRESH_TICKS = 8;
const lastLensVisible = new Map();
const lastDisplaySignature = new Map();
const lastPublishTick = new Map();
const wati = createWatiClient("wati_lens");
const knowledge = createWatiKnowledgeClient("wati_lens_knowledge");

function announceReady() {
  try {
    system.sendScriptEvent("wati_lens:ready", JSON.stringify({ v: PROTOCOL_VERSION, p: VERSION }));
    system.sendScriptEvent("wati_lens:provider_discover", JSON.stringify({ v: PROTOCOL_VERSION, p: VERSION }));
  } catch {}
}

function shouldYieldTitleWhileAirborne(player) {
  try {
    return player.isFalling === true || player.isGliding === true || player.isFlying === true;
  } catch {
    return false;
  }
}

function displaySignature(display) {
  try { return JSON.stringify([display.title, display.subtitle ?? ""]); }
  catch { return String(system.currentTick); }
}

function clearPlayerCache(playerId) {
  lastDisplaySignature.delete(playerId);
  lastPublishTick.delete(playerId);
}

system.run(() => {
  announceReady();
  const stats = providerStats();
  console.info(`[WATI Lens] v1.0.0 activa. HUD WAILA/WAWLA configurable + WATI Knowledge Bridge + Provider SDK v1 + fallback hasitem. Transporte: Title. Providers: ${stats.providers} (${stats.dynamicEntries} dinámicos).`);
});

// Presence heartbeat for future Better on Bedrock / WAWLA coexistence.
system.runInterval(announceReady, 100);

system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    try {
      const settings = getPlayerSettings(player);
      if (!settings.enabled) {
        restoreInventoryMirror(player);
        if (lastLensVisible.get(player.id) === true) {
          player.onScreenDisplay.setTitle(buildClearTitle(settings.position), {
            fadeInDuration: 0, stayDuration: 1, fadeOutDuration: 0
          });
        }
        lastLensVisible.set(player.id, false);
        clearPlayerCache(player.id);
        continue;
      }

      // Optional compatibility mode for Paragliders or other add-ons that use Title.
      // Do not send a clear packet here: yielding means leaving the other add-on alone.
      if (settings.yieldTitleWhenAirborne && shouldYieldTitleWhileAirborne(player)) {
        restoreInventoryMirror(player);
        lastLensVisible.set(player.id, false);
        clearPlayerCache(player.id);
        continue;
      }

      const target = scanTarget(player, MAX_DISTANCE);
      if (!target) {
        restoreInventoryMirror(player);
        if (lastLensVisible.get(player.id) === true) {
          player.onScreenDisplay.setTitle(buildClearTitle(settings.position), {
            fadeInDuration: 0, stayDuration: 1, fadeOutDuration: 0
          });
        }
        lastLensVisible.set(player.id, false);
        clearPlayerCache(player.id);
        continue;
      }

      const identity = resolveVisualIdentity(wati, target.kind, target.typeId, sourceLocalizationKey(target));
      const providerData = getProviderDynamicData(target, identity, player);
      const display = buildLensDisplay(target, identity, settings, player, providerData, knowledge);
      const signature = displaySignature(display);
      const previous = lastDisplaySignature.get(player.id);
      const lastTick = lastPublishTick.get(player.id) ?? -999999;
      const dueRefresh = system.currentTick - lastTick >= SAME_TARGET_REFRESH_TICKS;

      // Avoid rebuilding the Title every scan when nothing visible changed. This reduces
      // client UI churn while preserving quick target changes and dynamic health/effects.
      if (signature !== previous || dueRefresh) {
        // Flash real items into the UI collection, then restore the player's exact
        // inventory two ticks later. Backups are also persisted for disconnect safety.
        if (display.mirrorRequests?.length) {
          applyInventoryMirror(player, display.mirrorRequests, display.mirrorAuxSlots === true);
        }
        const options = {
          fadeInDuration: 0,
          stayDuration: TITLE_STAY_TICKS,
          fadeOutDuration: 0,
          subtitle: display.subtitle ?? ""
        };
        player.onScreenDisplay.setTitle(display.title, options);
        if (display.mirrorRequests?.length) {
          system.runTimeout(() => { try { if (player.isValid) restoreInventoryMirror(player); } catch {} }, 2);
        }
        lastDisplaySignature.set(player.id, signature);
        lastPublishTick.set(player.id, system.currentTick);
      }
      lastLensVisible.set(player.id, true);
    } catch (error) {
      console.warn(`[WATI Lens] Error aislado de render: ${error}`);
    }
  }
}, SCAN_INTERVAL);


// Hidden Provider diagnostic for SDK stress tests.
// Usage: /scriptevent wati_lens:debug_providers
system.afterEvents.scriptEventReceive.subscribe(event => {
  if (event.id !== "wati_lens:debug_providers") return;
  const player = event.sourceEntity;
  if (player?.typeId !== "minecraft:player") return;
  const stats = providerStats();
  const line = `providers=${stats.providers}; entries=${stats.entries}; dynamic=${stats.dynamicEntries}`;
  try { player.sendMessage(`§8[WATI Lens Providers]§r ${line}`); } catch {}
  console.info(`[WATI Lens Provider Debug] ${line}`);
}, { namespaces: ["wati_lens"] });

// Hidden diagnostic for repeated Bedrock armor-reporting inconsistencies.
// Usage while looking at a mob/player: /scriptevent wati_lens:debug_armor
system.afterEvents.scriptEventReceive.subscribe(event => {
  if (event.id !== "wati_lens:debug_armor") return;
  const player = event.sourceEntity;
  if (player?.typeId !== "minecraft:player") return;
  system.run(() => {
    try {
      const target = scanTarget(player, MAX_DISTANCE);
      if (!target || target.kind !== "entity") {
        player.sendMessage("§8[WATI Lens]§r No estás mirando una entidad.");
        return;
      }
      const report = inspectArmorDebug(target.entity, knowledge);
      const slots = report.slots.map(s => `${s.slot}=${s.typeId ?? "-"}${s.via ? `(${s.via})` : ""}`).join(", ");
      const hasitemSlots = report.hasitem?.slots?.map(s => `${s.slot}=${s.typeId ?? "-"}`).join(", ") ?? "";
      const line = `component=${report.hasComponent}; totalArmor=${report.totalArmor ?? "?"}; calculado=${report.calculated}; native=[${slots}]; hasitem=${report.hasitem?.supported === true ? "ok" : "no"}:${report.hasitem?.points ?? 0} [${hasitemSlots}]`;
      player.sendMessage(`§8[WATI Lens Armor]§r ${line}`);
      console.info(`[WATI Lens Armor Debug] ${target.entity.typeId}: ${line}`);
    } catch (error) {
      player.sendMessage(`§c[WATI Lens] Debug de armadura falló: ${error}§r`);
    }
  });
}, { namespaces: ["wati_lens"] });


// Hidden WATI Knowledge Bridge diagnostic.
// Usage while looking at a target: /scriptevent wati_lens:debug_knowledge
system.afterEvents.scriptEventReceive.subscribe(event => {
  if (event.id !== "wati_lens:debug_knowledge") return;
  const player = event.sourceEntity;
  if (player?.typeId !== "minecraft:player") return;
  system.run(() => {
    try {
      const target = scanTarget(player, MAX_DISTANCE);
      if (!target) { player.sendMessage("§8[WATI Lens]§r No estás mirando un objetivo."); return; }
      const identity = resolveVisualIdentity(wati, target.kind, target.typeId, sourceLocalizationKey(target));
      const profile = knowledge.resolve(identity.canonicalKind, identity.canonicalId);
      if (!profile) {
        const stats = knowledge.stats();
        player.sendMessage(`§8[WATI Lens Knowledge]§r Consulta enviada a Core; vuelve a ejecutar en unos ticks. Core=${stats.coreVersion ?? "?"}`);
        return;
      }
      const facts = profile.facts ?? {};
      const line = `schema=${profile.schema ?? "?"}; factsSchema=${profile.factsSchema ?? "?"}; facts=${JSON.stringify(facts)}`;
      player.sendMessage(`§8[WATI Lens Knowledge]§r ${line}`);
      console.info(`[WATI Lens Knowledge Debug] ${identity.canonicalKind} ${identity.canonicalId}: ${line}`);
    } catch (error) {
      player.sendMessage(`§c[WATI Lens] Debug Knowledge falló: ${error}§r`);
    }
  });
}, { namespaces: ["wati_lens"] });
