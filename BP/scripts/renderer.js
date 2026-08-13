import { collectBlockInfo, buildToolIconProtocol } from "./block_info.js";
import { collectEntityInfo } from "./entity_info.js";
import { createPrimaryIconRequest, createInventoryRequests } from "./inventory_mirror.js";
import { visibilityAllows } from "./settings.js";

const NO_HEALTH = "yyyyyyyyyyyyyyyyyyyy";
const NO_ARMOR = "dddddddddd";
const NO_ENTITY_TAGS = ":zz,z;zz,z:";
const NO_EFFECTS = "d00:00p0".repeat(37) + "e00";

const PROVIDER_COLOR = Object.freeze({
  white: "§f", gray: "§7", dark_gray: "§8", red: "§c", green: "§a",
  yellow: "§e", aqua: "§b", blue: "§9", light_purple: "§d", gold: "§6"
});

function appendProviderData(rawtext, providerData, settings, player) {
  if (!providerData?.lines?.length || !visibilityAllows(settings.providerDataVisibility, player)) return;
  for (const line of providerData.lines) {
    if (!visibilityAllows(line.visibility ?? "always", player)) continue;
    rawtext.push({ text: "\n§7" });
    if (line.labelKey) rawtext.push({ translate: line.labelKey, with: [] });
    else if (line.label) rawtext.push({ text: line.label });
    if (line.labelKey || line.label) rawtext.push({ text: ": " });
    rawtext.push({ text: PROVIDER_COLOR[line.color] ?? "§f" });
    if (line.valueKey) rawtext.push({ translate: line.valueKey, with: [] });
    else rawtext.push({ text: line.value ?? "" });
    rawtext.push({ text: "§r" });
  }
}

export function sourceLocalizationKey(target) {
  try {
    if (target.kind === "block") return target.block.localizationKey;
    if (target.kind === "entity") return target.entity.localizationKey;
    if (target.kind === "item") return target.itemStack.localizationKey;
  } catch {}
  return undefined;
}

function pushBlockLines(rawtext, info) {
  if (info.growth) {
    rawtext.push({ text: "\n§7" }, { translate: "wati_lens.label.growth", with: [] }, { text: ": " });
    if (info.growth.mature) rawtext.push({ translate: "wati_lens.value.mature", with: [] });
    else rawtext.push({ text: `§e${info.growth.percent}%§r §8(${info.growth.current}/${info.growth.max})§r` });
  }
  for (const level of info.levels ?? []) {
    rawtext.push({ text: "\n§7" }, { translate: level.key, with: [] }, { text: `: §b${level.current}§7/${level.max}§r` });
  }
  if (typeof info.redstone === "number") {
    rawtext.push({ text: "\n§7" }, { translate: "wati_lens.label.redstone", with: [] }, { text: `: §c${info.redstone}§7/15§r` });
  }
  if (info.furnace) {
    rawtext.push({ text: "\n§7" }, { translate: "wati_lens.label.furnace_state", with: [] }, { text: ": " },
      { translate: info.furnace.active ? "wati_lens.value.furnace_active" : "wati_lens.value.furnace_idle", with: [] });
  }
  if (info.container) {
    rawtext.push({ text: "\n§7" }, { translate: "wati_lens.label.container", with: [] }, { text: `: §f${info.container.usedSlots}§7/${info.container.size}§r` });
  }
}
function appendContainerTextSummary(rawtext, container) {
  if (!container?.summary?.length) return;
  for (const entry of container.summary) {
    const item = entry?.item;
    if (!item) continue;
    rawtext.push({ text: "\n  §8• §f" });
    try { rawtext.push({ translate: item.localizationKey, with: [] }); }
    catch { rawtext.push({ text: item.typeId ?? "?" }); }
    rawtext.push({ text: ` §7×${entry.amount ?? item.amount ?? 1}§r` });
  }
  if (container.summaryOverflow > 0) rawtext.push({ text: `\n  §8+${container.summaryOverflow}…§r` });
}

function buildStatesSubtitle(info) {
  if (!info.states?.entries?.length) return undefined;
  const rawtext=[{text:"__lens:block_states__"}];
  info.states.entries.forEach((state,index)=>{
    if (index>0) rawtext.push({text:"\n"});
    rawtext.push({text:`§7${state.key}: ${state.color}${state.value}§r`});
  });
  if (info.states.overflow>0) rawtext.push({text:`\n§8+${info.states.overflow} `},{translate:"wati_lens.value.more_states",with:[]},{text:"§r"});
  return {rawtext};
}

function appendNameTag(rawtext, target, settings) {
  if (!settings.showNameTag) return;
  try {
    const tag=target.entity.nameTag?.trim();
    if (tag) rawtext.push({text:` §7(${tag})§r`});
  } catch {}
}

function appendTaming(rawtext, info) {
  if (!info?.taming) return;
  if (info.taming.isTamed) {
    rawtext.push({text:"\n§7"},{translate:"wati_lens.entity.tamed",with:[]},{text:"§r"});
    if (info.taming.owner) {
      rawtext.push({text:" §8· §7"},{translate:"wati_lens.entity.owner",with:[]},{text:`: §f${info.taming.owner}§r`});
    }
  } else if (info.taming.tameable) {
    rawtext.push({text:"\n§7"},{translate:"wati_lens.entity.tameable",with:[]},{text:"§r"});
  }
}

function appendCustomEffects(rawtext, info) {
  for (const effect of info?.customEffects ?? []) {
    const minutes = Math.floor(effect.seconds / 60);
    const seconds = effect.seconds % 60;
    rawtext.push({ text: `\n§7${effect.displayName}` });
    if (effect.amplifier > 1) rawtext.push({ text: ` ${effect.amplifier}` });
    rawtext.push({ text: ` §8(${minutes}:${String(seconds).padStart(2,"0")})§r` });
  }
}

function appendEntityEnchantment(rawtext, info) {
  const enchantment = info?.entityEnchantment;
  if (!enchantment) return;
  rawtext.push({ text: "\n§7" }, { translate: "wati_lens.label.enchantment", with: [] }, { text: ": §b" });
  if (enchantment.labelKey) rawtext.push({ translate: enchantment.labelKey, with: [] });
  else rawtext.push({ text: enchantment.label ?? enchantment.type ?? "?" });
  if (enchantment.level > 0) rawtext.push({ text: " " }, { translate: `enchantment.level.${enchantment.level}`, with: [] });
  rawtext.push({ text: "§r" });
}

function entityPaddingAndNumericHealth(rawtext, info, settings) {
  const hp=info.health;
  if (settings.showHealth && hp) {
    if (hp.max > 40 || settings.healthDisplay === "numeric") {
      const pct = hp.max > 0 ? Math.round((hp.current / hp.max) * 100) : 0;
      rawtext.push({text:`\n§7${hp.current}/${hp.max} (${pct}%)§r`});
    } else {
      rawtext.push({text:"\n"});
      if (hp.max > 20) rawtext.push({text:"\n"});
    }
  }
  if (info.armorCode !== NO_ARMOR) rawtext.push({text:"\n"});
  if (info.effectCount > 0) {
    if (info.effectCount <= 2) rawtext.push({text:"\n\n".repeat(info.effectCount)});
    else rawtext.push({text:"\n\n"});
  }
}

function anchorToken(position) {
  if (position === "a") return "__lens:anchor.top_left__";
  if (position === "b") return "__lens:anchor.top_middle__";
  if (position === "c") return "__lens:anchor.top_right__";
  const safe = [
    "top_left", "top_middle", "top_right",
    "left_middle", "center", "right_middle",
    "bottom_left", "bottom_middle", "bottom_right"
  ].includes(position) ? position : "top_middle";
  return `__lens:anchor.${safe}__`;
}

function frameToken(style) {
  if (style === "graphite") return "__lens:frame.graphite__";
  if (style === "emerald") return "__lens:frame.emerald__";
  if (style === "azure") return "__lens:frame.azure__";
  if (style === "gold") return "__lens:frame.gold__";
  if (style === "crimson") return "__lens:frame.crimson__";
  if (style === "aqua") return "__lens:frame.aqua__";
  if (style === "jawa_bedrock") return "__lens:frame.jawa_bedrock__";
  if (style === "jawa_classic") return "__lens:frame.jawa_classic__";
  if (style === "jawa_console") return "__lens:frame.jawa_console__";
  if (style === "jawa_elegant_green") return "__lens:frame.jawa_elegant_green__";
  if (style === "jawa_elegant_blue") return "__lens:frame.jawa_elegant_blue__";
  if (style === "jawa_elegant_purple") return "__lens:frame.jawa_elegant_purple__";
  if (style === "jawa_elegant_gold") return "__lens:frame.jawa_elegant_gold__";
  if (style === "jawa_stone") return "__lens:frame.jawa_stone__";
  if (style === "jawa_wood") return "__lens:frame.jawa_wood__";
  if (style === "jawa_iron") return "__lens:frame.jawa_iron__";
  if (style === "jawa_gold_ingot") return "__lens:frame.jawa_gold_ingot__";
  if (style === "jawa_diamond") return "__lens:frame.jawa_diamond__";
  if (style === "jawa_borderless_light") return "__lens:frame.jawa_borderless_light__";
  if (style === "jawa_borderless_dark") return "__lens:frame.jawa_borderless_dark__";
  return "";
}

function opacityToken(opacity) {
  if (["50", "65", "90", "100"].includes(opacity)) return `__lens:opacity.${opacity}__`;
  return "";
}

function scaleToken(scale) {
  if (scale === "small") return "__lens:scale.small__";
  if (scale === "large") return "__lens:scale.large__";
  return "";
}

function inventoryThemeToken(theme) {
  if (theme === "dark") return "__lens:inv_theme.dark__";
  if (theme === "clean") return "__lens:inv_theme.clean__";
  if (theme === "jawa") return "__lens:inv_theme.jawa__";
  return "";
}

function effectivePosition(settings, player) {
  return player?.isSneaking === true && settings.sneakPosition !== "unchanged"
    ? settings.sneakPosition
    : settings.position;
}

function compactSettings(settings) {
  if (settings.displayMode !== "compact") return settings;
  return {
    ...settings,
    showAddon: false,
    showBaby: false,
    showNameTag: false,
    showTechnicalId: false,
    blockStatesVisibility: "never",
    cropGrowthVisibility: "never",
    effectiveToolVisibility: "never",
    blockLevelsVisibility: "never",
    redstoneVisibility: "never",
    furnaceStatusVisibility: "never",
    entityEffectsVisibility: "never",
    entityTamingVisibility: "never",
    entityTagsVisibility: "never",
    providerDataVisibility: "never"
  };
}

export function buildClearTitle(position) {
  return `_lens:A:zz,z;zz,z:__lens_clear__${anchorToken(position)}`;
}

export function buildLensDisplay(target, identity, settings, player, providerData, knowledge) {
  const viewSettings = compactSettings(settings);
  let prefix;
  let subtitle;
  let blockInfo;
  let entityInfo;
  const mirrorRequests = [];
  let mirrorAuxSlots = false;

  if (target.kind === "block") {
    blockInfo = collectBlockInfo(target.block, player, viewSettings, knowledge);
    prefix = `_lens:A:${buildToolIconProtocol(blockInfo.tool)}`;
    subtitle = buildStatesSubtitle(blockInfo);
    mirrorRequests.push(createPrimaryIconRequest(target.block));
    if (blockInfo.container?.token && viewSettings.containerInventoryStyle !== "text_summary") {
      mirrorRequests.push(...createInventoryRequests(blockInfo.container.preview));
      mirrorAuxSlots = true;
    }
  } else if (target.kind === "entity" && identity.vanillaEntityData !== "none") {
    entityInfo = collectEntityInfo(target.entity, player, viewSettings, providerData?.entity, knowledge);
    prefix = `_lens:B:${entityInfo.healthCode}${entityInfo.armorCode}${entityInfo.tagCode}${entityInfo.effectCode}`;
    subtitle = entityInfo.portraitId;
  } else {
    prefix = `_lens:A:zz,z;zz,z:`;
    if (target.kind === "item" && target.itemStack) mirrorRequests.push(createPrimaryIconRequest(target.itemStack));
  }

  const rawtext=[{text:prefix}];
  if (target.kind === "entity" && target.entity?.typeId === "minecraft:player") rawtext.push({text:"__lens:humanoid."});
  rawtext.push(identity.nameMessage);

  if (target.kind === "item" && settings.showItemCount && target.itemStack?.amount > 1) {
    rawtext.push({text:` §7×${target.itemStack.amount}§r`});
  }

  if (target.kind === "block") {
    if (viewSettings.displayMode !== "compact") pushBlockLines(rawtext, blockInfo);
    if (viewSettings.containerInventoryStyle === "text_summary") appendContainerTextSummary(rawtext, blockInfo?.container);
  }

  if (target.kind === "entity" && identity.vanillaEntityData !== "none" && entityInfo) {
    appendNameTag(rawtext,target,viewSettings);
    entityPaddingAndNumericHealth(rawtext,entityInfo,viewSettings);
    appendEntityEnchantment(rawtext, entityInfo);
    appendCustomEffects(rawtext, entityInfo);
    if (viewSettings.showBaby) {
      const providerBaby = providerData?.entity?.baby;
      if (providerBaby === true) rawtext.push({text:"\n"},{translate:"wati_lens.line.baby",with:[]});
      else if (providerBaby !== false) {
        try { if (target.entity.hasComponent("minecraft:is_baby")) rawtext.push({text:"\n"},{translate:"wati_lens.line.baby",with:[]}); } catch {}
      }
    }
    appendTaming(rawtext,entityInfo);
  }

  appendProviderData(rawtext, providerData, viewSettings, player);

  if (viewSettings.showTechnicalId) {
    rawtext.push({text:`\n§8${target.typeId}§r`});
    if (identity.canonicalId !== target.typeId) rawtext.push({text:` §8→ ${identity.canonicalId}§r`});
  }
  if (viewSettings.showAddon) rawtext.push({text:"\n§9§o"},identity.addonMessage,{text:"§r"});

  // Keep numeric-health layout state outside the fixed WAILA health/armor bytes.
  // This preserves the known-good heart layout while allowing JSON UI to move armor
  // to the blank row already reserved by the text builder.
  if (target.kind === "entity" && identity.vanillaEntityData !== "none" && entityInfo &&
      viewSettings.showHealth === true &&
      (entityInfo.health?.max > 40 || viewSettings.healthDisplay === "numeric") &&
      entityInfo.armorCode !== NO_ARMOR) {
    rawtext.push({text:"__lens:numeric_health_armor__"});
  }
  rawtext.push({text:anchorToken(effectivePosition(settings, player))});
  const frame = frameToken(settings.frameStyle);
  if (frame) rawtext.push({text:frame});
  const opacity = opacityToken(settings.frameOpacity);
  if (opacity) rawtext.push({text:opacity});
  const scale = scaleToken(settings.hudScale);
  if (scale) rawtext.push({text:scale});

  if (blockInfo?.container?.token && viewSettings.containerInventoryStyle !== "text_summary") {
    if (blockInfo.container.overflow > 0) rawtext.push({text:`__lens:inv.size_${Math.min(99, blockInfo.container.overflow)}__`});
    const selectedTheme = viewSettings.containerInventoryStyle === "graphic_jawa" ? "jawa"
      : viewSettings.containerInventoryStyle === "graphic_dark" ? "dark"
      : viewSettings.containerInventoryStyle === "graphic_clean" ? "clean"
      : "";
    const theme = inventoryThemeToken(selectedTheme);
    if (theme) rawtext.push({text:theme});
    let token = blockInfo.container.token;
    if (blockInfo.container.token === "chest") {
      if (viewSettings.containerSlotLimit === "9") token = "chest_9";
      else if (viewSettings.containerSlotLimit === "27") token = "chest_extended";
    }
    rawtext.push({text:`__lens:inv.${token}__`});
  }

  const mirrorSignature = mirrorRequests.map(request => {
    const item = request.item;
    return `${request.slot}:${item?.typeId ?? "air"}:${item?.amount ?? 0}:${item?.nameTag ?? ""}`;
  }).join("|");
  return { title:{rawtext}, subtitle, mirrorRequests, mirrorAuxSlots, mirrorSignature };
}
