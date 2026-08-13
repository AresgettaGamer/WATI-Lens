import { createWatiLensProvider } from "../wati_lens_provider.js";

// Example only. This file is not loaded by WATI Lens.
// The callback executes inside YOUR add-on, so it may read your own runtime state directly.
createWatiLensProvider({
  id: "example.dynamic_lens",
  source: {
    addonName: "Example Add-on",
    namespaces: ["example"]
  },
  entries: [
    {
      kind: "block",
      id: "example:portal",
      fallbackName: "Example Portal",
      refreshTicks: 10,
      data: ({ block }) => ({
        lines: [
          { id: "destination", label: "Destination", value: block?.getDynamicProperty?.("example:destination") ?? "Unknown", color: "aqua" },
          { id: "state", label: "State", value: "Linked", color: "green", visibility: "when_sneaking" }
        ]
      })
    },
    {
      kind: "entity",
      id: "example:armored_mob",
      refreshTicks: 8,
      data: ({ entity }) => ({
        // If your add-on knows this value but Bedrock does not expose it generically,
        // Lens can render it as a semantic override.
        entity: { armor: Number(entity?.getDynamicProperty?.("example:armor") ?? 0) }
      })
    }
  ]
});
