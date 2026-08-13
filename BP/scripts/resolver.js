import { resolveLensAlias } from "./provider_registry.js";

function sourceLocalizationMessage(key, fallback) {
  return key ? { translate: key, with: [] } : { text: fallback };
}

export function resolveVisualIdentity(wati, kind, typeId, sourceLocalizationKey) {
  const alias = resolveLensAlias(kind, typeId);
  const queryKind = alias?.targetKind ?? kind;
  const queryId = alias?.targetId ?? typeId;
  const descriptor = wati.resolve(queryKind, queryId);

  let nameMessage;
  if (alias?.nameKey) nameMessage = { translate: alias.nameKey, with: [] };
  else if (alias?.fallbackName) nameMessage = { text: alias.fallbackName };
  // Core's wati.redirect.* keys are presentation aliases for implementation-only IDs.
  // They must win over localizationKey, because those entities often expose a raw technical key.
  else if (descriptor.presentationRedirect && descriptor.nameKey) nameMessage = { translate: descriptor.nameKey, with: [] };
  else if (descriptor.presentationRedirect) nameMessage = { text: descriptor.fallbackName };
  else if (sourceLocalizationKey && !descriptor.preferWati && !alias?.targetId) {
    nameMessage = sourceLocalizationMessage(sourceLocalizationKey, descriptor.fallbackName);
  } else if (descriptor.nameKey) nameMessage = { translate: descriptor.nameKey, with: [] };
  else if (sourceLocalizationKey && !alias?.targetId) nameMessage = sourceLocalizationMessage(sourceLocalizationKey, descriptor.fallbackName);
  else nameMessage = { text: descriptor.fallbackName };

  let addonMessage;
  if (alias?.addonKey) addonMessage = { translate: alias.addonKey, with: [] };
  else if (alias?.addonName) addonMessage = { text: alias.addonName };
  else if (descriptor.addonKey) addonMessage = { translate: descriptor.addonKey, with: [] };
  else addonMessage = { text: descriptor.addonName };

  const vanillaEntityData = alias?.vanillaEntityData === "none" || descriptor.presentationRedirect
    ? "none"
    : "self";

  return Object.freeze({
    kind,
    typeId,
    canonicalKind: queryKind,
    canonicalId: queryId,
    alias,
    descriptor,
    nameMessage,
    addonMessage,
    vanillaEntityData
  });
}
