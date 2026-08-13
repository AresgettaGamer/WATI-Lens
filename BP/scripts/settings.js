import { CommandPermissionLevel, ItemStack, system, world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";

const K = Object.freeze({
  enabled: "wati_lens:enabled",
  addon: "wati_lens:show_addon",
  health: "wati_lens:show_health",
  technical: "wati_lens:show_technical_id",
  itemCount: "wati_lens:show_item_count",
  baby: "wati_lens:show_baby",
  nameTag: "wati_lens:show_name_tag",
  position: "wati_lens:position",
  sneakPosition: "wati_lens:sneak_position",
  frameStyle: "wati_lens:frame_style",
  frameOpacity: "wati_lens:frame_opacity",
  hudScale: "wati_lens:hud_scale",
  displayMode: "wati_lens:display_mode",
  healthDisplay: "wati_lens:health_display",
  yieldAirborne: "wati_lens:yield_title_airborne",
  blockStates: "wati_lens:block_states_visibility",
  cropGrowth: "wati_lens:crop_growth_visibility",
  effectiveTool: "wati_lens:effective_tool_visibility",
  blockLevels: "wati_lens:block_levels_visibility",
  redstone: "wati_lens:redstone_visibility",
  furnaceStatus: "wati_lens:furnace_status_visibility",
  containerInventory: "wati_lens:container_inventory_visibility",
  containerStyle: "wati_lens:container_inventory_style",
  containerSlotLimit: "wati_lens:container_slot_limit",
  entityArmor: "wati_lens:entity_armor_visibility",
  entityEffects: "wati_lens:entity_effects_visibility",
  entityTaming: "wati_lens:entity_taming_visibility",
  entityTags: "wati_lens:entity_tags_visibility",
  providerData: "wati_lens:provider_data_visibility",
  settingsItemGranted: "wati_lens:settings_item_granted"
});

const SETTINGS_ITEM_ID = "wati_lens:settings";

const WORLD_K = Object.freeze({
  allowContainerInventory: "wati_lens:server_allow_container_inventory"
});

const POSITION_VALUES = [
  "top_left", "top_middle", "top_right",
  "left_middle", "center", "right_middle",
  "bottom_left", "bottom_middle", "bottom_right"
];
const SNEAK_POSITION_VALUES = ["unchanged", ...POSITION_VALUES];
const FRAME_STYLE_VALUES = [
  "classic", "graphite", "emerald", "azure", "gold", "crimson", "aqua",
  "jawa_bedrock", "jawa_classic", "jawa_console", "jawa_elegant_green",
  "jawa_elegant_blue", "jawa_elegant_purple", "jawa_elegant_gold",
  "jawa_stone", "jawa_wood", "jawa_iron", "jawa_gold_ingot",
  "jawa_diamond", "jawa_borderless_light", "jawa_borderless_dark"
];
const FRAME_OPACITY_VALUES = ["50", "65", "75", "90", "100"];
const HUD_SCALE_VALUES = ["small", "normal", "large"];
const DISPLAY_MODE_VALUES = ["extended", "compact"];
const HEALTH_DISPLAY_VALUES = ["auto", "numeric"];
const CONTAINER_STYLE_VALUES = ["graphic_compact", "graphic_jawa", "graphic_dark", "graphic_clean", "text_summary"];
const CONTAINER_SLOT_LIMIT_VALUES = ["9", "18", "27"];
const MODULE_PRESET_VALUES = ["custom", "minimal", "balanced", "detailed"];
export const VISIBILITY_VALUES = Object.freeze(["always", "when_sneaking", "when_not_sneaking", "never"]);

function bool(player, key, fallback) {
  const value = player.getDynamicProperty(key);
  return typeof value === "boolean" ? value : fallback;
}
function str(player, key, allowed, fallback) {
  const value = player.getDynamicProperty(key);
  return typeof value === "string" && allowed.includes(value) ? value : fallback;
}
function position(player) {
  const raw = player.getDynamicProperty(K.position);
  if (raw === "a") return "top_left";
  if (raw === "b") return "top_middle";
  if (raw === "c") return "top_right";
  return typeof raw === "string" && POSITION_VALUES.includes(raw) ? raw : "top_middle";
}
function visibility(player, key, fallback) {
  return str(player, key, VISIBILITY_VALUES, fallback);
}

export function visibilityAllows(mode, player) {
  const sneaking = player.isSneaking === true;
  switch (mode) {
    case "always": return true;
    case "when_sneaking": return sneaking;
    case "when_not_sneaking": return !sneaking;
    default: return false;
  }
}

export function isContainerInspectionAllowed() {
  try { return world.getDynamicProperty(WORLD_K.allowContainerInventory) === true; }
  catch { return false; }
}

export function getPlayerSettings(player) {
  return Object.freeze({
    enabled: bool(player, K.enabled, true),
    showAddon: bool(player, K.addon, true),
    showHealth: bool(player, K.health, true),
    showTechnicalId: bool(player, K.technical, false),
    showItemCount: bool(player, K.itemCount, true),
    showBaby: bool(player, K.baby, true),
    showNameTag: bool(player, K.nameTag, true),
    position: position(player),
    sneakPosition: str(player, K.sneakPosition, SNEAK_POSITION_VALUES, "unchanged"),
    frameStyle: str(player, K.frameStyle, FRAME_STYLE_VALUES, "classic"),
    frameOpacity: str(player, K.frameOpacity, FRAME_OPACITY_VALUES, "75"),
    hudScale: str(player, K.hudScale, HUD_SCALE_VALUES, "normal"),
    displayMode: str(player, K.displayMode, DISPLAY_MODE_VALUES, "extended"),
    healthDisplay: str(player, K.healthDisplay, HEALTH_DISPLAY_VALUES, "auto"),
    yieldTitleWhenAirborne: bool(player, K.yieldAirborne, false),
    blockStatesVisibility: visibility(player, K.blockStates, "when_sneaking"),
    cropGrowthVisibility: visibility(player, K.cropGrowth, "always"),
    effectiveToolVisibility: visibility(player, K.effectiveTool, "always"),
    blockLevelsVisibility: visibility(player, K.blockLevels, "always"),
    redstoneVisibility: visibility(player, K.redstone, "when_sneaking"),
    furnaceStatusVisibility: visibility(player, K.furnaceStatus, "always"),
    containerInventoryVisibility: visibility(player, K.containerInventory, "never"),
    containerInventoryStyle: str(player, K.containerStyle, CONTAINER_STYLE_VALUES, "graphic_compact"),
    containerSlotLimit: str(player, K.containerSlotLimit, CONTAINER_SLOT_LIMIT_VALUES, "18"),
    entityArmorVisibility: visibility(player, K.entityArmor, "when_sneaking"),
    entityEffectsVisibility: visibility(player, K.entityEffects, "when_sneaking"),
    entityTamingVisibility: visibility(player, K.entityTaming, "when_sneaking"),
    entityTagsVisibility: visibility(player, K.entityTags, "when_sneaking"),
    providerDataVisibility: visibility(player, K.providerData, "always")
  });
}

function visibilityIndex(value) {
  const index = VISIBILITY_VALUES.indexOf(value);
  return index >= 0 ? index : 3;
}

const VISIBILITY_LABELS = [
  { translate: "wati_lens.visibility.always" },
  { translate: "wati_lens.visibility.when_sneaking" },
  { translate: "wati_lens.visibility.when_not_sneaking" },
  { translate: "wati_lens.visibility.never" }
];

const POSITION_LABELS = [
  { translate: "wati_lens.position.top_left" },
  { translate: "wati_lens.position.top_middle" },
  { translate: "wati_lens.position.top_right" },
  { translate: "wati_lens.position.left_middle" },
  { translate: "wati_lens.position.center" },
  { translate: "wati_lens.position.right_middle" },
  { translate: "wati_lens.position.bottom_left" },
  { translate: "wati_lens.position.bottom_middle" },
  { translate: "wati_lens.position.bottom_right" }
];

const SNEAK_POSITION_LABELS = [
  { translate: "wati_lens.position.unchanged" },
  ...POSITION_LABELS
];

const FRAME_STYLE_LABELS = [
  { translate: "wati_lens.frame_style.classic" },
  { translate: "wati_lens.frame_style.graphite" },
  { translate: "wati_lens.frame_style.emerald" },
  { translate: "wati_lens.frame_style.azure" },
  { translate: "wati_lens.frame_style.gold" },
  { translate: "wati_lens.frame_style.crimson" },
  { translate: "wati_lens.frame_style.aqua" },
  { translate: "wati_lens.frame_style.jawa_bedrock" },
  { translate: "wati_lens.frame_style.jawa_classic" },
  { translate: "wati_lens.frame_style.jawa_console" },
  { translate: "wati_lens.frame_style.jawa_elegant_green" },
  { translate: "wati_lens.frame_style.jawa_elegant_blue" },
  { translate: "wati_lens.frame_style.jawa_elegant_purple" },
  { translate: "wati_lens.frame_style.jawa_elegant_gold" },
  { translate: "wati_lens.frame_style.jawa_stone" },
  { translate: "wati_lens.frame_style.jawa_wood" },
  { translate: "wati_lens.frame_style.jawa_iron" },
  { translate: "wati_lens.frame_style.jawa_gold_ingot" },
  { translate: "wati_lens.frame_style.jawa_diamond" },
  { translate: "wati_lens.frame_style.jawa_borderless_light" },
  { translate: "wati_lens.frame_style.jawa_borderless_dark" }
];

const CONTAINER_STYLE_LABELS = [
  { translate: "wati_lens.container_style.graphic_compact" },
  { translate: "wati_lens.container_style.graphic_jawa" },
  { translate: "wati_lens.container_style.graphic_dark" },
  { translate: "wati_lens.container_style.graphic_clean" },
  { translate: "wati_lens.container_style.text_summary" }
];

const FRAME_OPACITY_LABELS = [
  { translate: "wati_lens.frame_opacity.50" },
  { translate: "wati_lens.frame_opacity.65" },
  { translate: "wati_lens.frame_opacity.75" },
  { translate: "wati_lens.frame_opacity.90" },
  { translate: "wati_lens.frame_opacity.100" }
];

const HUD_SCALE_LABELS = [
  { translate: "wati_lens.hud_scale.small" },
  { translate: "wati_lens.hud_scale.normal" },
  { translate: "wati_lens.hud_scale.large" }
];

const DISPLAY_MODE_LABELS = [
  { translate: "wati_lens.display_mode.extended" },
  { translate: "wati_lens.display_mode.compact" }
];

const HEALTH_DISPLAY_LABELS = [
  { translate: "wati_lens.health_display.auto" },
  { translate: "wati_lens.health_display.numeric" }
];

const CONTAINER_SLOT_LIMIT_LABELS = [
  { translate: "wati_lens.container_slot_limit.9" },
  { translate: "wati_lens.container_slot_limit.18" },
  { translate: "wati_lens.container_slot_limit.27" }
];

const MODULE_PRESET_LABELS = [
  { translate: "wati_lens.module_preset.custom" },
  { translate: "wati_lens.module_preset.minimal" },
  { translate: "wati_lens.module_preset.balanced" },
  { translate: "wati_lens.module_preset.detailed" }
];

function applyModulePreset(player, preset) {
  if (preset === "minimal") {
    player.setDynamicProperty(K.addon, false);
    player.setDynamicProperty(K.health, true);
    player.setDynamicProperty(K.itemCount, true);
    player.setDynamicProperty(K.baby, false);
    player.setDynamicProperty(K.nameTag, false);
    player.setDynamicProperty(K.cropGrowth, "never");
    player.setDynamicProperty(K.effectiveTool, "never");
    player.setDynamicProperty(K.blockLevels, "never");
    player.setDynamicProperty(K.redstone, "never");
    player.setDynamicProperty(K.furnaceStatus, "never");
    player.setDynamicProperty(K.blockStates, "never");
    player.setDynamicProperty(K.entityArmor, "never");
    player.setDynamicProperty(K.entityEffects, "never");
    player.setDynamicProperty(K.entityTaming, "never");
    player.setDynamicProperty(K.entityTags, "never");
    player.setDynamicProperty(K.providerData, "never");
    return;
  }
  if (preset === "balanced") {
    player.setDynamicProperty(K.addon, true);
    player.setDynamicProperty(K.health, true);
    player.setDynamicProperty(K.itemCount, true);
    player.setDynamicProperty(K.baby, true);
    player.setDynamicProperty(K.nameTag, true);
    player.setDynamicProperty(K.cropGrowth, "always");
    player.setDynamicProperty(K.effectiveTool, "always");
    player.setDynamicProperty(K.blockLevels, "always");
    player.setDynamicProperty(K.redstone, "when_sneaking");
    player.setDynamicProperty(K.furnaceStatus, "always");
    player.setDynamicProperty(K.blockStates, "when_sneaking");
    player.setDynamicProperty(K.entityArmor, "when_sneaking");
    player.setDynamicProperty(K.entityEffects, "when_sneaking");
    player.setDynamicProperty(K.entityTaming, "when_sneaking");
    player.setDynamicProperty(K.entityTags, "when_sneaking");
    player.setDynamicProperty(K.providerData, "always");
    return;
  }
  if (preset === "detailed") {
    player.setDynamicProperty(K.addon, true);
    player.setDynamicProperty(K.health, true);
    player.setDynamicProperty(K.itemCount, true);
    player.setDynamicProperty(K.baby, true);
    player.setDynamicProperty(K.nameTag, true);
    player.setDynamicProperty(K.cropGrowth, "always");
    player.setDynamicProperty(K.effectiveTool, "always");
    player.setDynamicProperty(K.blockLevels, "always");
    player.setDynamicProperty(K.redstone, "always");
    player.setDynamicProperty(K.furnaceStatus, "always");
    player.setDynamicProperty(K.blockStates, "always");
    player.setDynamicProperty(K.entityArmor, "always");
    player.setDynamicProperty(K.entityEffects, "always");
    player.setDynamicProperty(K.entityTaming, "always");
    player.setDynamicProperty(K.entityTags, "always");
    player.setDynamicProperty(K.providerData, "always");
  }
}

export async function showLensSettings(player) {
  try {
    const response = await new ActionFormData()
      .title({ translate: "wati_lens.settings.title" })
      .button({ translate: "wati_lens.settings.section.general" })
      .button({ translate: "wati_lens.settings.section.personalization" })
      .button({ translate: "wati_lens.settings.section.advanced" })
      .show(player);
    if (response.canceled) return;
    if (response.selection === 0) system.run(() => showGeneralSettings(player));
    else if (response.selection === 1) system.run(() => showPersonalizationSettings(player));
    else if (response.selection === 2) system.run(() => showAdvancedSettings(player));
  } catch (error) {
    console.warn(`[WATI Lens] No se pudo abrir configuración: ${error}`);
  }
}

async function showGeneralSettings(player) {
  const current = getPlayerSettings(player);
  try {
    const response = await new ModalFormData()
      .title({ translate: "wati_lens.settings.general.title" })
      .dropdown({ translate: "wati_lens.settings.module_preset" }, MODULE_PRESET_LABELS, { defaultValueIndex: 0 })
      .toggle({ translate: "wati_lens.settings.enabled" }, { defaultValue: current.enabled })
      .toggle({ translate: "wati_lens.settings.addon" }, { defaultValue: current.showAddon })
      .toggle({ translate: "wati_lens.settings.health" }, { defaultValue: current.showHealth })
      .toggle({ translate: "wati_lens.settings.item_count" }, { defaultValue: current.showItemCount })
      .toggle({ translate: "wati_lens.settings.baby" }, { defaultValue: current.showBaby })
      .toggle({ translate: "wati_lens.settings.name_tag" }, { defaultValue: current.showNameTag })
      .dropdown({ translate: "wati_lens.settings.crop_growth" }, VISIBILITY_LABELS, { defaultValueIndex: visibilityIndex(current.cropGrowthVisibility) })
      .dropdown({ translate: "wati_lens.settings.effective_tool" }, VISIBILITY_LABELS, { defaultValueIndex: visibilityIndex(current.effectiveToolVisibility) })
      .dropdown({ translate: "wati_lens.settings.block_levels" }, VISIBILITY_LABELS, { defaultValueIndex: visibilityIndex(current.blockLevelsVisibility) })
      .dropdown({ translate: "wati_lens.settings.redstone" }, VISIBILITY_LABELS, { defaultValueIndex: visibilityIndex(current.redstoneVisibility) })
      .dropdown({ translate: "wati_lens.settings.furnace_status" }, VISIBILITY_LABELS, { defaultValueIndex: visibilityIndex(current.furnaceStatusVisibility) })
      .dropdown({ translate: "wati_lens.settings.block_states" }, VISIBILITY_LABELS, { defaultValueIndex: visibilityIndex(current.blockStatesVisibility) })
      .dropdown({ translate: "wati_lens.settings.entity_armor" }, VISIBILITY_LABELS, { defaultValueIndex: visibilityIndex(current.entityArmorVisibility) })
      .dropdown({ translate: "wati_lens.settings.entity_effects" }, VISIBILITY_LABELS, { defaultValueIndex: visibilityIndex(current.entityEffectsVisibility) })
      .dropdown({ translate: "wati_lens.settings.entity_taming" }, VISIBILITY_LABELS, { defaultValueIndex: visibilityIndex(current.entityTamingVisibility) })
      .dropdown({ translate: "wati_lens.settings.entity_tags" }, VISIBILITY_LABELS, { defaultValueIndex: visibilityIndex(current.entityTagsVisibility) })
      .submitButton({ translate: "wati_lens.settings.save" })
      .show(player);
    if (response.canceled || !Array.isArray(response.formValues)) return;
    const [modulePreset, enabled, addon, health, itemCount, baby, nameTag, cropGrowth, effectiveTool, blockLevels, redstone, furnaceStatus, blockStates, entityArmor, entityEffects, entityTaming, entityTags] = response.formValues;
    player.setDynamicProperty(K.enabled, enabled === true);
    const preset = MODULE_PRESET_VALUES[Number(modulePreset)] ?? "custom";
    if (preset !== "custom") {
      applyModulePreset(player, preset);
    } else {
      player.setDynamicProperty(K.addon, addon === true);
      player.setDynamicProperty(K.health, health === true);
      player.setDynamicProperty(K.itemCount, itemCount === true);
      player.setDynamicProperty(K.baby, baby === true);
      player.setDynamicProperty(K.nameTag, nameTag === true);
      player.setDynamicProperty(K.cropGrowth, VISIBILITY_VALUES[Number(cropGrowth)] ?? "always");
      player.setDynamicProperty(K.effectiveTool, VISIBILITY_VALUES[Number(effectiveTool)] ?? "always");
      player.setDynamicProperty(K.blockLevels, VISIBILITY_VALUES[Number(blockLevels)] ?? "always");
      player.setDynamicProperty(K.redstone, VISIBILITY_VALUES[Number(redstone)] ?? "when_sneaking");
      player.setDynamicProperty(K.furnaceStatus, VISIBILITY_VALUES[Number(furnaceStatus)] ?? "always");
      player.setDynamicProperty(K.blockStates, VISIBILITY_VALUES[Number(blockStates)] ?? "when_sneaking");
      player.setDynamicProperty(K.entityArmor, VISIBILITY_VALUES[Number(entityArmor)] ?? "when_sneaking");
      player.setDynamicProperty(K.entityEffects, VISIBILITY_VALUES[Number(entityEffects)] ?? "when_sneaking");
      player.setDynamicProperty(K.entityTaming, VISIBILITY_VALUES[Number(entityTaming)] ?? "when_sneaking");
      player.setDynamicProperty(K.entityTags, VISIBILITY_VALUES[Number(entityTags)] ?? "when_sneaking");
    }
    system.run(() => showLensSettings(player));
  } catch (error) {
    console.warn(`[WATI Lens] No se pudo guardar configuración general: ${error}`);
  }
}

async function showPersonalizationSettings(player) {
  const current = getPlayerSettings(player);
  try {
    const response = await new ModalFormData()
      .title({ translate: "wati_lens.settings.personalization.title" })
      .dropdown({ translate: "wati_lens.settings.frame_style" }, FRAME_STYLE_LABELS, { defaultValueIndex: Math.max(0, FRAME_STYLE_VALUES.indexOf(current.frameStyle)) })
      .dropdown({ translate: "wati_lens.settings.frame_opacity" }, FRAME_OPACITY_LABELS, { defaultValueIndex: Math.max(0, FRAME_OPACITY_VALUES.indexOf(current.frameOpacity)) })
      .dropdown({ translate: "wati_lens.settings.hud_scale" }, HUD_SCALE_LABELS, { defaultValueIndex: Math.max(0, HUD_SCALE_VALUES.indexOf(current.hudScale)) })
      .dropdown({ translate: "wati_lens.settings.position" }, POSITION_LABELS, { defaultValueIndex: Math.max(0, POSITION_VALUES.indexOf(current.position)) })
      .dropdown({ translate: "wati_lens.settings.sneak_position" }, SNEAK_POSITION_LABELS, { defaultValueIndex: Math.max(0, SNEAK_POSITION_VALUES.indexOf(current.sneakPosition)) })
      .dropdown({ translate: "wati_lens.settings.display_mode" }, DISPLAY_MODE_LABELS, { defaultValueIndex: Math.max(0, DISPLAY_MODE_VALUES.indexOf(current.displayMode)) })
      .dropdown({ translate: "wati_lens.settings.health_display" }, HEALTH_DISPLAY_LABELS, { defaultValueIndex: Math.max(0, HEALTH_DISPLAY_VALUES.indexOf(current.healthDisplay)) })
      .dropdown({ translate: "wati_lens.settings.container_style" }, CONTAINER_STYLE_LABELS, { defaultValueIndex: Math.max(0, CONTAINER_STYLE_VALUES.indexOf(current.containerInventoryStyle)) })
      .dropdown({ translate: "wati_lens.settings.container_slot_limit" }, CONTAINER_SLOT_LIMIT_LABELS, { defaultValueIndex: Math.max(0, CONTAINER_SLOT_LIMIT_VALUES.indexOf(current.containerSlotLimit)) })
      .submitButton({ translate: "wati_lens.settings.save" })
      .show(player);
    if (response.canceled || !Array.isArray(response.formValues)) return;
    const [frameStyle, frameOpacity, hudScale, pos, sneakPos, displayMode, healthDisplay, containerStyle, containerSlotLimit] = response.formValues;
    player.setDynamicProperty(K.frameStyle, FRAME_STYLE_VALUES[Number(frameStyle)] ?? "classic");
    player.setDynamicProperty(K.frameOpacity, FRAME_OPACITY_VALUES[Number(frameOpacity)] ?? "75");
    player.setDynamicProperty(K.hudScale, HUD_SCALE_VALUES[Number(hudScale)] ?? "normal");
    player.setDynamicProperty(K.position, POSITION_VALUES[Number(pos)] ?? "top_middle");
    player.setDynamicProperty(K.sneakPosition, SNEAK_POSITION_VALUES[Number(sneakPos)] ?? "unchanged");
    player.setDynamicProperty(K.displayMode, DISPLAY_MODE_VALUES[Number(displayMode)] ?? "extended");
    player.setDynamicProperty(K.healthDisplay, HEALTH_DISPLAY_VALUES[Number(healthDisplay)] ?? "auto");
    player.setDynamicProperty(K.containerStyle, CONTAINER_STYLE_VALUES[Number(containerStyle)] ?? "graphic_compact");
    player.setDynamicProperty(K.containerSlotLimit, CONTAINER_SLOT_LIMIT_VALUES[Number(containerSlotLimit)] ?? "18");
    system.run(() => showLensSettings(player));
  } catch (error) {
    console.warn(`[WATI Lens] No se pudo guardar personalización: ${error}`);
  }
}

async function showAdvancedSettings(player) {
  const current = getPlayerSettings(player);
  try {
    const response = await new ModalFormData()
      .title({ translate: "wati_lens.settings.advanced.title" })
      .toggle({ translate: "wati_lens.settings.technical" }, { defaultValue: current.showTechnicalId })
      .dropdown({ translate: "wati_lens.settings.container_inventory" }, VISIBILITY_LABELS, { defaultValueIndex: visibilityIndex(current.containerInventoryVisibility) })
      .dropdown({ translate: "wati_lens.settings.provider_data" }, VISIBILITY_LABELS, { defaultValueIndex: visibilityIndex(current.providerDataVisibility) })
      .toggle({ translate: "wati_lens.settings.yield_airborne" }, { defaultValue: current.yieldTitleWhenAirborne })
      .submitButton({ translate: "wati_lens.settings.save" })
      .show(player);
    if (response.canceled || !Array.isArray(response.formValues)) return;
    const [technical, containerInventory, providerData, yieldAirborne] = response.formValues;
    player.setDynamicProperty(K.technical, technical === true);
    player.setDynamicProperty(K.containerInventory, VISIBILITY_VALUES[Number(containerInventory)] ?? "never");
    player.setDynamicProperty(K.providerData, VISIBILITY_VALUES[Number(providerData)] ?? "always");
    player.setDynamicProperty(K.yieldAirborne, yieldAirborne === true);
    system.run(() => showLensSettings(player));
  } catch (error) {
    console.warn(`[WATI Lens] No se pudo guardar configuración avanzada: ${error}`);
  }
}

function isOperator(player) {
  try { return player.commandPermissionLevel >= CommandPermissionLevel.GameDirectors; }
  catch { return false; }
}

function setServerContainerPermission(player, allowed) {
  if (!isOperator(player)) {
    try { player.sendMessage({ translate: "wati_lens.server.permission_denied" }); } catch {}
    return;
  }
  try {
    world.setDynamicProperty(WORLD_K.allowContainerInventory, allowed === true);
    player.sendMessage({ translate: allowed ? "wati_lens.server.container_enabled" : "wati_lens.server.container_disabled" });
  } catch (error) {
    console.warn(`[WATI Lens] No se pudo cambiar permiso de contenedores: ${error}`);
  }
}

function playerInventory(player) {
  try { return player.getComponent("minecraft:inventory")?.container; }
  catch { return undefined; }
}

function inventoryHasItem(container, typeId) {
  if (!container) return false;
  for (let i = 0; i < container.size; i++) {
    try {
      if (container.getItem(i)?.typeId === typeId) return true;
    } catch {}
  }
  return false;
}

function grantSettingsItem(player) {
  if (player?.typeId !== "minecraft:player") return;
  try {
    if (player.getDynamicProperty(K.settingsItemGranted) === true) return;
    const container = playerInventory(player);
    if (inventoryHasItem(container, SETTINGS_ITEM_ID)) {
      player.setDynamicProperty(K.settingsItemGranted, true);
      return;
    }
    const leftover = container?.addItem(new ItemStack(SETTINGS_ITEM_ID, 1));
    if (leftover) player.dimension.spawnItem(leftover, player.location);
    else if (!container) player.dimension.spawnItem(new ItemStack(SETTINGS_ITEM_ID, 1), player.location);
    player.setDynamicProperty(K.settingsItemGranted, true);
  } catch (error) {
    console.warn(`[WATI Lens] No se pudo entregar el item de configuración: ${error}`);
  }
}

world.afterEvents.itemUse.subscribe(event => {
  if (event.itemStack?.typeId !== SETTINGS_ITEM_ID) return;
  system.run(() => showLensSettings(event.source));
});

world.afterEvents.playerSpawn.subscribe(event => {
  if (event.initialSpawn !== true) return;
  system.runTimeout(() => grantSettingsItem(event.player), 20);
});

system.runTimeout(() => {
  for (const player of world.getAllPlayers()) grantSettingsItem(player);
}, 40);

system.afterEvents.scriptEventReceive.subscribe(event => {
  if (event.id === "wati_lens:settings") {
    const player = event.sourceEntity;
    if (player?.typeId === "minecraft:player") system.run(() => showLensSettings(player));
    return;
  }
  if (event.id !== "wati_lens:server_containers") return;
  const player = event.sourceEntity;
  if (player?.typeId !== "minecraft:player") return;
  const value = String(event.message ?? "").trim().toLowerCase();
  if (value === "on" || value === "true" || value === "1") setServerContainerPermission(player, true);
  else if (value === "off" || value === "false" || value === "0") setServerContainerPermission(player, false);
  else {
    try {
      player.sendMessage({ translate: isContainerInspectionAllowed() ? "wati_lens.server.container_status_on" : "wati_lens.server.container_status_off" });
    } catch {}
  }
}, { namespaces: ["wati_lens"] });
