# Web application architecture

## API boundary

Configure the OpenAPI 3.1 source in [carta.api.json](../../apps/web/carta.api.json).
Follow the [wire protocol](carta-wire-protocol.md) to generate client types, runtime schemas, and permissions in `apps/web/src/api`. Edit the backend source and regenerate with `pnpm module:sync` when the contract changes.

The auth adapter reads `/me` for the current user, and the server enforces all access independently of frontend routes. For `@/framework/api` helpers, `defineResource`, views, filters, and cache invalidation, see [$carta-web](../../.agents/skills/carta-web/SKILL.md). For nested layouts and route generation rules, see [file routing](file-routing.md).
