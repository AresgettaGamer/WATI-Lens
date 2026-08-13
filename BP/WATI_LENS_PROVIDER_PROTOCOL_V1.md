# WATI Lens Provider Protocol v1 — stress-hardened

WATI Lens Provider is independent from the WATI Runtime Provider used by Codex.

## Layers
1. Identity v1: aliases / canonical IDs / source metadata.
2. Dynamic Data v1: bounded runtime values supplied by the source add-on.

## New stress-hardened behavior in Lens 0.7.1
- Multiple Providers may target the same object.
- `priority` is supported on a Provider and per entry (`-1000..1000`, default 0).
- Context lines from multiple Providers are merged, up to 8 total visible rows.
- Semantic entity fields (`armor`, `health`, `owner`, `tamed`, `baby`) are resolved field-by-field from highest priority to lowest.
- Identity aliases use the highest-priority matching Provider.
- Callback errors are isolated; Lens backs off instead of hammering a broken Provider every scan.
- Requests time out and recover if a third-party Provider never replies.
- Dynamic result messages are bounded before/after transport.
- Providers can call `dispose()` to unregister themselves at runtime.

## Identity events
- `wati_lens:provider_discover`
- `wati_lens:provider_begin`
- `wati_lens:provider_chunk`
- `wati_lens:provider_commit`
- `wati_lens:provider_unregister`
- `wati_lens:provider_result`
- `wati_lens:ready`

## Dynamic events
- `wati_lens:data_request`
- `wati_lens:data_result`

## Example
```js
import { createWatiLensProvider } from "./wati_lens_provider.js";

const provider = createWatiLensProvider({
  id: "example.lens",
  priority: 100,
  source: { addonName: "Example", namespaces: ["example"] },
  entries: [{
    kind: "block",
    id: "example:machine",
    refreshTicks: 10,
    data: ({ block }) => ({
      ttl: 10,
      lines: [
        { label: "Energy", value: "8240 / 10000", color: "yellow" }
      ]
    })
  }]
});

// Optional runtime unregister:
// provider.dispose();
```

## Limits
- 64 Providers registered at once.
- 1024 entries per Provider.
- 32 identity entries per transport chunk.
- 8 declared namespaces per Provider.
- 8 lines per Provider response; 8 merged lines rendered per target.
- `refreshTicks` / `ttl`: clamped to 4..200 ticks.
- Result packets above Lens' hard transport budget are rejected.
