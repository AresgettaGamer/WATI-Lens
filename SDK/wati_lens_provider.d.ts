import type { Block, Entity, ItemStack, Player } from "@minecraft/server";

export type WatiLensKind = "entity" | "block" | "item";
export type WatiLensVisibility = "always" | "when_sneaking" | "when_not_sneaking" | "never";
export type WatiLensColor = "white" | "gray" | "dark_gray" | "red" | "green" | "yellow" | "aqua" | "blue" | "light_purple" | "gold";

export interface WatiLensProviderSource {
  addonName?: string;
  addonKey?: string;
  namespaces?: string[];
}

export interface WatiLensDataContext {
  viewer?: Player;
  kind: WatiLensKind;
  typeId: string;
  canonicalKind?: WatiLensKind;
  canonicalId?: string;
  entity?: Entity;
  block?: Block;
  itemStack?: ItemStack;
  currentTick: number;
}

export interface WatiLensDataLine {
  id?: string;
  label?: string;
  labelKey?: string;
  value?: string | number | boolean;
  valueKey?: string;
  color?: WatiLensColor;
  visibility?: WatiLensVisibility;
}

export interface WatiLensEntityOverrides {
  /** 0..20 armor points. Useful when the source add-on knows armor that Bedrock does not expose to Lens. */
  armor?: number;
  health?: { current: number; max: number };
  owner?: string;
  tamed?: boolean;
  baby?: boolean;
}

export interface WatiLensDynamicData {
  /** Cache lifetime requested by the provider. Lens clamps this to 4..200 ticks. */
  ttl?: number;
  /** Up to 8 contextual rows from this provider. Lens also caps the merged target to 8 rows. */
  lines?: WatiLensDataLine[];
  /** Optional semantic overrides for information the source add-on knows better than the generic API. */
  entity?: WatiLensEntityOverrides;
}

export interface WatiLensProviderEntry {
  kind: WatiLensKind;
  id: string;
  targetKind?: WatiLensKind;
  targetId?: string;
  nameKey?: string;
  fallbackName?: string;
  addonKey?: string;
  addonName?: string;
  presentationOnly?: boolean;
  /** Entry priority (-1000..1000). Defaults to provider priority. */
  priority?: number;
  /** For visual/proxy entities whose own health/name/baby state is meaningless. Default: "self". */
  vanillaEntityData?: "self" | "none";
  /** Requested refresh cadence for dynamic data. Lens clamps to 4..200 ticks. Default 10. */
  refreshTicks?: number;
  /** Runs inside the source add-on, never inside Lens. Return only serializable data. */
  data?: (context: WatiLensDataContext) => WatiLensDynamicData | Promise<WatiLensDynamicData>;
}

export interface WatiLensProviderDefinition {
  id: string;
  /** Provider priority (-1000..1000). Higher priority wins semantic conflicts. Default 0. */
  priority?: number;
  source?: WatiLensProviderSource;
  entries: WatiLensProviderEntry[];
}

export declare function createWatiLensProvider(definition: WatiLensProviderDefinition): {
  publish(): void;
  /** Unregisters this provider from Lens for the remainder of the current script lifetime. */
  dispose(): void;
  definition: Readonly<WatiLensProviderDefinition>;
};
