# Developer Tools

## OpenAPI Specification

- Auto-generated, tenant-specific OpenAPI specs reflecting all configured data sources and fields
- Regeneratable on-demand after schema changes
- Powers client SDK generation and API discovery

## MCP Server (Model Context Protocol)

- Built-in MCP server exposing platform capabilities as AI-consumable tools
- Discovery, CRUD, querying, enum management, custom query execution, and JSONata evaluation — all accessible via MCP transport

## CLI

- Full-featured CLI (`@kivacore/cli`) for terminal and AI agent use
- Data & schema: data operations (`ds`, full query engine + keyword search across data sources + comments + file attachments), read-only logical SQL with schema discovery (`dsql`: `query` + `schema app`/`data-source`/`data-sources`), schema management (`studio`: data sources, fields, enums, data views, forms, webforms, HTML/PDF/DOCX export templates, email templates, plus tenant-wide field/enum search), automation management (`automation`: automation, trigger, and action node CRUD)
- App & AI configuration: app management including web-app scaffolding (`apps create` — techstack starter / empty repo / template remix, with `--local-development` clone + `.env`; `apps clone`; `apps templates`), AI agent context, and app-scoped AI tools (`apps`), custom AI agent builder with full sub-resource CRUD — models, tools, data sources, docs, MCPs, connections, tasks, recurring tasks, workflow steps, deployments, and workflow jobs (`agent`)
  Local app setup writes the client’s ordinary scopes to `VITE_OAUTH2_SCOPES`. The sandbox CLI requests `Architect.ReadWrite.All` separately for developer operations.
- Messaging, connectors & discovery: tenant email account discovery and transactional send (`messaging`), connector discovery, provider-auth requests, and action runs (`connect`), agent skills for apps and connectors (`apps get-skill`, `connect get-skill`; tenants write the skills of their own apps with `apps publish-skill`/`apps delete-skill`, Kiva platform admins those of connectors), widgets for the Widget Canvas library (`widgets`: an app's developers publish a folder, and it is listed in every tenant that has the app), the `/` commands of the KIVA Work agent (`agent-commands`: a person's own, the workspace's, or shipped with an app), OpenAPI discovery (`discover`), direct API requests (`curl`)
- Account management (`account`): user listing and search by status, role, hierarchy unit and keyword (`account users`); tenant brand CRUD (`account brands`) — visual identity, typography, voice, and content guidelines (`tenant_brand`), including website-scrape import; current-user profile get/update (`account user-profile`, `/users/me`); and the tenant's regional/formatting preferences get/update (`account tenant-preferences`, `tenant_pref`, tenant-admin only)
- Docs (`docspace`): docbook and doc CRUD (`docspace docbooks`, `docspace docs`) — list (own, shared, archived, by docbook), get, create, update (including the doc's JSON content and archiving), share with users, delete; doc comments (`docspace comments`): list, get, create (replies, assignment), update, resolve, delete
- Agent runtime & dev tooling: the Kiva Work Agent and Kiva Coding Agent (`work`/`code`), agent bridge server (`server`), browser automation (`browser`), repo knowledge graph (`knowledge`), project plan graph (`project-plan`), and release management (`release`)
- Self-maintenance: `kiva update` installs the latest CLI (interactive terminals are required to update before running commands), and `kiva agent-skills status|install|update` manages the per-folder install of these skills
- Multi-account, multi-tenant session management: one sign-in per account and tenant shared by all folders, each folder on its own account and tenant (CLI 1.7.0), and `auth tenants list` for every tenant the user belongs to; named environments (not `API_BASE_URL`); OpenAPI discovery with caching and fallback generation (endpoints come with their `$ref` parameters and schemas written out; search covers query parameters)

For the full CLI command index, see the **kiva-cli-app** skill (and `kiva <cmd> --help` for flags).

## Client Libraries
  
- REST API client (`@kivacore/api-client`) with OAuth2 support, interceptors, streaming, and file operations
- React authentication provider (`@kivacore/signin`) with standalone OAuth2 PKCE and iframe postMessage modes, automatic current-user fetch from `/v1/users/me`, and `hasRole` / `hasPermission` / `refreshUser` helpers
- Framework-agnostic authorization helpers are also available from `@kivacore/signin/core`
- Auto-generated collection hooks from OpenAPI specs for data fetching integration
