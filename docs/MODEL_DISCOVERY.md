# OpenCode 1.2.25 model discovery

Validated against installed OpenCode 1.2.25 server and its generated `/doc` schema.

## Discovery

Authenticated `GET /provider?directory=<workspace>` returns:

- `all`: provider objects with `id`, `name`, `source`, and `models` map.
- `connected`: provider IDs available to current OpenCode configuration/authentication.
- `default`: default model ID keyed by provider ID.

Each model includes `id`, `providerID`, `name`, `status`, `cost`, `limit`, `capabilities`, and optional `variants`. ArabiCode exposes application-level `AvailableModel` values and lists only providers present in `connected`.

Cost values come directly from OpenCode. Zero cost is preserved but not converted into a “Free” promise because provider billing/quotas may differ.

## Current model

OpenCode config supports `model` in `provider/model` form, but `/config` may omit it. OpenCode can also resolve defaults internally. ArabiCode therefore reports **OpenCode default** until user explicitly selects a model in ArabiCode. It does not guess from provider defaults.

## Selection

`POST /session/{sessionID}/prompt_async` accepts optional:

```json
{"model":{"providerID":"provider","modelID":"model"},"parts":[{"type":"text","text":"..."}]}
```

Selection is per prompt, so it can change inside existing session without discarding context. ArabiCode retains selected model in Extension Host memory and adds it to later prompts. No OpenCode configuration file is modified.

Canonical ArabiCode picker ID is `<providerID>/<model.id>`. This remains unambiguous even when model IDs contain slashes because selection matches complete IDs returned by discovery rather than splitting user input.
