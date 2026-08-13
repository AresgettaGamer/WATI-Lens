# WATI Lens Dynamic Data Protocol v1

Runtime/context protocol used by WATI Lens Provider SDK.

## Request
`wati_lens:data_request`

```json
{
  "v": 1,
  "p": "example.lens",
  "r": "request-id",
  "k": "block",
  "i": "example:portal",
  "ck": "block",
  "ci": "example:portal",
  "u": "viewer-entity-id",
  "b": { "d": "minecraft:overworld", "x": 10, "y": 64, "z": 20 }
}
```

## Result
`wati_lens:data_result`

```json
{
  "v": 1,
  "p": "example.lens",
  "r": "request-id",
  "ok": true,
  "ttl": 10,
  "data": {
    "lines": [{ "label": "Destination", "value": "Moon", "color": "aqua" }],
    "entity": { "armor": 12 }
  }
}
```

Lens accepts a result only if Provider ID + request ID match an outstanding request.

## Failure isolation
A Provider may reply with `ok:false` and a short `code`. Lens removes the pending request and applies an error backoff. Missing replies also time out, so a broken third-party Provider cannot permanently block refreshing.

## Merge rules
When several Providers describe one target, Lens requests each Provider independently. Lines are combined in priority order; semantic entity fields are resolved independently from highest priority to lowest.
