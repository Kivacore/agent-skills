---
name: kiva-cli-app
description: Use the KIVA CLI (`kiva`) to interact with the KIVACORE platform from the terminal. Use when the user asks to authenticate, list apps, query or manage data records (`ds`), manage dev app data source schema objects (`studio`) including data sources, fields, enums, data views, forms, webforms, HTML/PDF export templates, and email templates, manage automations and their triggers/action nodes (`automation`), build or edit custom AI agents and their sub-resources (`agent`), set an app's AI agent context or manage app-scoped AI tools (`apps`), list tenant email accounts and send emails (`messaging`), manage tenant account settings — brands, the current user's profile, and tenant regional/formatting preferences (`account`), manage docbooks, docs and doc comments (`docspace`), discover and call connectors (`connect`), publish widgets to the Widget Canvas library (`widgets`), manage the `/` commands of the KIVA Work agent (`agent-commands`), send API requests, switch tenants/accounts, discover tenant OpenAPI specs, drive browser automation (`browser`), launch the Kiva Work Agent and Kiva Coding Agent (`work`/`code`), run the agent bridge server (`server`), manage the repo knowledge graph (`knowledge`) and project plan (`project-plan`), or cut releases (`release`). Triggers on `kiva ds list`, `kiva ds comments`, `kiva ds files upload`, `kiva studio`, `kiva studio search-fields`, `kiva automation`, `kiva automation create-node`, `kiva agent`, `kiva apps create`, `kiva apps set-agent-context`, `kiva apps ai-tools`, `kiva messaging email send`, `kiva account brands`, `kiva account user-profile`, `kiva account tenant-preferences`, `kiva docspace`, `kiva connect`, `kiva widgets`, `kiva agent-commands`, `kiva discover`, `kiva auth`, `kiva browser`, `kiva knowledge`, `kiva project-plan`, `kiva release`, `kiva server`, or any terminal-based KIVA workflow.
---

# KIVA CLI

Command index for the `kiva` CLI (`@kivacore/cli`). This skill is a **quick reference to what commands exist**. For exact flags, arguments, and payload shapes of any command, **run its help** — that is the authoritative, always-current source:

```bash
kiva <command> --help                 # flags + args for a command or group
kiva <command> <subcommand> --help     # drill into a subcommand
kiva <command> --llms                  # machine-readable (LLM) manifest of a command tree
```

## Conventions (apply across all commands)

- **Output:** add `--json` (or `--format <toon|json|yaml|md|jsonl>`) for machine-readable output; `--verbose` shows the full envelope.
- **Flag forms:** `--help` prints flags in kebab-case (`--app-slug`, `--from-file`); the parser also accepts the camelCase schema keys (`--appSlug`, `--fromFile`). Both work.
- **Selectors are exclusive pairs** — pass exactly one of each; the CLI resolves the other: `--appId | --appSlug`, `--dataSourceId | --dataSourceSlug`, `--fieldId | --fieldSlug`, etc.
- **Write payloads:** mutating commands take convenience flags **and/or** `--data '<json>'` / `--from-file <path.json>`. Explicit flags merge over the JSON. Complex objects (nested `data`, `field_mapping`, schemas, conditions) must go through `--data`/`--from-file`.
- **Settings scope & sessions:** the active account, tenant and environment come from the nearest `.kiva/` folder with settings, from the current folder up to the home directory, else from the shared `~/.kiva/`. `--local` forces `./.kiva/` and `-g`/`--global` forces `~/.kiva/`. `kiva env which` shows which settings are in use. From CLI 1.7.0, a folder with its own settings only remembers its account and tenant; the sessions are kept once in `~/.kiva/`, for every folder.
- **Tenant and environment per command:** see [Choosing the tenant and environment](#choosing-the-tenant-and-environment). Prefer `--tenant` and `--env` over switching the saved choice.
- **Escape hatch:** `kiva curl <path> [-X .. -d .. -G]` sends an authenticated request to any API path — use it for endpoints without a dedicated command (e.g. template render, webform items). For complex reads, pass query params as one JSON object with `-G -d '{...}'` (URL-encoded for you).

## Choosing the tenant and environment

Requires CLI 1.6.2 or later (`kiva --version`; `kiva update` upgrades). Older versions reject `--tenant` and `--env` as unknown, and **silently ignore** `KIVA_TENANT` and `KIVA_ENV`, so check the version before relying on the variables. If you cannot update, use `kiva auth tenants use <no>` and `kiva env use <id>`, and tell the user that this changes their saved choice.

```bash
kiva --tenant 1001 ds list crm lead    # this command only; tenant number or ID
kiva --env beta apps list              # this command only; environment ID or name
export KIVA_TENANT=1001 KIVA_ENV=beta  # every command in this shell
```

- **Use these instead of `kiva auth tenants use` and `kiva env use`** unless the user asked to change their default. Those two save the choice for every terminal, folder and agent that shares the settings folder in use.
- **If each of your commands runs in a new shell**, an `export` does not carry over: pass the flags on every command.
- **What wins:** tenant: `--tenant`, `KIVA_TENANT`, the saved tenant. Environment: `--env`, `KIVA_API_BASE_URL` (an `https://` URL), `KIVA_ENV`, the saved environment, `live`.
- **Sign-ins are separate** per environment and per tenant. If a tenant has no session, the command stops with an error and does not fall back to the saved tenant. Ask the user to run `kiva auth tenants use <no>` once in their own terminal (it also makes that tenant the saved one), or `kiva --env <id> auth login` for an environment. Do not run a sign-in yourself: it waits for the user to approve in a browser, and without a terminal it does not print the link.
- **Finding a tenant:** from CLI 1.7.0, `kiva auth tenants list --json` returns every tenant the user belongs to; `hasSession` says which ones `--tenant` works with now. For the others, `tenants use` names the tenant the user must choose on the approval page. Older versions list only tenants already signed in to and cannot add one with `tenants use`: the user switches tenant in the web app, then runs `kiva auth login`.
- **Signing out:** from CLI 1.7.0, `kiva auth logout` in a folder with its own settings signs out only that folder. `--everywhere` ends the account's sessions for every folder, which stops other agents and terminals: run it only when the user asks for that.
- **Before writing data**, confirm the target: `kiva --tenant 1001 auth who --json` returns the tenant in `context`, and `kiva env which` shows the environment and, as `source`, what selected it.
- **Agents inherit the choice:** `kiva work --tenant 1001 --env beta` keeps the agent and the `kiva` commands it runs on both.

## Command index

Run `kiva <command> --help` for flags. Groups marked **(group)** have their own subcommands — drill in with `--help`.

### auth — authentication, accounts, tenants
`login` · `logout` · `who` · `tenant` · `set-tokens` · `sso-session` · `github` · `sandbox` · `git-credential` · `accounts` (group) · `tenants` (group)

### apps — apps & app-scoped resources
Local app setup writes the client’s ordinary scopes to `VITE_OAUTH2_SCOPES`. The sandbox CLI requests `Architect.ReadWrite.All` separately for developer operations.

After provisioning or inspecting a client, review its authorized scopes and the app’s scope request against the [OAuth2 app and scope workflow](../kiva-api-dev/SKILL.md#oauth2-apps-clients-and-scopes).

`create` (requires `--slug`) · `clone` · `templates` · `check-slug` (app creation + local-dev bootstrap — see **kiva-create-app**) · `list` (each of the tenant's own apps carries its assigned API client under `api_client`: `client_id`, `authorized_redirect_uris`, `authorized_scopes`) · `list-api-clients` (read-only: every API/OAuth2 client of the tenant with redirect URIs, scopes, its API app and assigned apps; `--appSlug` narrows to one app) · `update` · `delete` · `restore` · `permanent-delete` · `set-agent-context` · `actions` (group: action CRUD + run) · `ai-tools` (group: app-scoped AI tool CRUD — see **kiva-app-ai-tools**) · `get-skill <appSlug> [--file <path>]` (the app's agent skill: `SKILL.md`, or one of its files; `list` marks apps that have one with `has_skill`) · `publish-skill <appId> <dir>` · `delete-skill <appId>` (your own apps; the folder replaces the whole skill, so always publish every file. A custom app's skill is read only in your tenant. A shared (`APP`) app's skill is public and needs a development account; never put secrets in a skill. `--platform`: platform admins only, for an app that belongs to no tenant)

- **`update` writes the app's own fields only** (name, description, icon, color, store texts, `agentContext`, …). Other keys are dropped without an error, and a body with nothing left to write answers 400. Images are not changed here: a new image answers 400 `Images are changed through the image upload routes`, a left-out one 400 `Images are removed through the image delete routes`.
- Sharing an app with other accounts, shipping records with it, installing and uninstalling have no commands yet: use `kiva curl`, see **kiva-create-app** (`references/sharing-an-app.md`).

### ds — data records (CRUD + sub-objects)
`get` (data source metadata) · `list` (query records) · `search` (keyword search across several data sources) · `create` · `update` · `delete` · `comments` (group: record comments) · `files` (group: record file attachments, incl. `upload`)
- Comments and files follow the record: for a record your row filters hide, the lists leave them out and reading one answers 404 (**kiva-acl-design**, "What a row filter also covers").
- **`list` flags are the API's query parameters** of the same name (`--columns`, `--calculations`, `--filters`, `--orderBy`, `--limit`, `--offset`, `--fullCount`, `--expand`, …). There is no `groupBy`: a grouped read is `--columns` plus `--calculations`, one row per group:
  `kiva ds list crm lead --columns lead_status --calculations '[{"func":"count","field":"id","name":"leads"}]' --expand lead_status`
  `--calculations` without `--columns` returns one grand-total row. For a page of records, pass `--limit`, `--offset` and `--fullCount`; the total is in `meta.total`.
- **`search` turns a name into record IDs** across up to 20 data sources in one call; `--in` takes `<appSlug>.<dataSourceSlug>` or data source IDs, comma-separated:
  `kiva ds search "acme" --in base.project,crm.lead --limit 5`
  It returns one group per data source, each with `results` (`recordId`, `name`), `meta.hasMore` and `error`. A data source you cannot view fails only its own group, so check `error` per group. `--limit` and `--offset` apply per data source. Data sources of external connectors are not searched: they return no matches and no error, so an empty group there does not mean the record is missing. To pick columns or add filters, use `kiva ds list crm lead --filterKeyword "acme" --columns id,name`.

### dsql — logical SQL querying
`query` (read-only SELECT over `appSlug.dataSourceSlug`) · `ask` (NL → query → run) · `generate` (NL → query, no run) · `schema` (group: schema discovery; `schema data-source <appSlug> <dsSlug>` includes enum option ids and labels, `schema app` / `schema data-sources` do with `--expand-enums`). See **kiva-dsql-query-design**.
Custom query records (saved, parameterized query templates): `list-custom-query` · `get-custom-query` · `create-custom-query` · `update-custom-query` · `delete-custom-query` · `run-custom-query` (execute; `--debug` = compiled SQL, `--simulate` = EXPLAIN ANALYZE). See **kiva-custom-query**.

### studio — dev app schema CRUD
Data sources: `create-data-source` · `get-data-source` · `update-data-source` · `delete-data-source` · `restore-data-source` · `permanent-delete-data-source` · `list-data-sources` · `bulk-create-data-sources`
Fields: `create-field` · `get-field` · `update-field` · `delete-field` · `list-fields` · `create-fields-batch` · `update-fields-batch` · `delete-fields-batch` · `search-fields`
Enums: `create-enums` · `update-enums` · `delete-enums` · `list-enums` · `search-enums` · `search-enum-sets`
Data views: `create-data-view` · `get-data-view` · `update-data-view` · `delete-data-view` · `list-data-views`
Forms: `create-form` · `get-form` · `update-form` · `delete-form` · `list-forms`
Webforms: `create-webform` · `get-webform` · `update-webform` · `delete-webform` · `list-webforms` (see **kiva-webform-design**)
HTML/PDF templates: `create-html-template` · `get-html-template` · `update-html-template` · `delete-html-template` · `list-html-templates` (see **kiva-print-pdf-template-design**)
Email templates: `create-email-template` · `get-email-template` · `update-email-template` · `delete-email-template` · `list-email-templates` (see **kiva-email-template-design**)
→ Design how-to: **kiva-data-source-design**.

### automation — workflows
Automations: `create` · `get` · `update` · `delete` · `list`
Triggers: `create-trigger` · `update-trigger` · `delete-trigger` · `get-trigger` · `list-triggers`
Action nodes: `create-node` · `update-node` · `delete-node` · `get-node` · `list-nodes`
→ Design how-to: **kiva-automation-design**.

### agent — custom AI agents & sub-resources
Agent: `create` · `get` · `update` · `delete` · `list` · `upload`
Sub-resource groups (each list/get/create/update/delete): `models` · `tools` · `data-sources` · `docs` · `mcps` · `connections` · `dynamic-contexts` · `workflow-steps` · `deployments` · `deployment-tools` · `deployment-data-sources` · `workflow-jobs` (read-only + delete) · `tasks` · `recurring-tasks`
→ Design how-to: **kiva-agent-design**.

### messaging — email & notifications
`accounts` (list tenant email accounts) · `email` (group: incl. `send`)

### account — tenant account management
`users` (list and search the tenant's users) · `brands` (group: tenant brand CRUD — `list` · `get` · `create` · `update` · `delete` · `fetch-from-website`) · `user-profile` (group: `get` · `update` the current user's own profile) · `tenant-preferences` (group: `get` · `update` the tenant's regional/formatting preferences)

- **`users`** — `kiva account users --status active --search "jane"` turns a person's name or email into a user ID. Filters combine: `--status active|suspended`, `--roleId` (primary or additional role), `--hierarchyUnitId` (that unit only, not its sub-units), `--search` (each word must appear in the first name, last name or email). Page with `--limit`/`--offset`; `meta.total` counts the matches.
- **`brands`** — the tenant's visual identity, typography, voice, and content guidelines (`tenant_brand`). `create`/`update` take camelCase convenience flags (1:1 with the snake_case DTO keys) plus `--data` / `--from-file`; `--name` is required on `create`. → Manage how-to (incl. full field catalog): **kiva-tenant-brand-management**.
- **`user-profile`** — the authenticated user's own profile (`get`/`update`, no selector). `update` flags cover the self-service fields: `--firstname` · `--lastname` · `--mobile` · `--dateOfBirth` · `--gender` · `--timeZone` · `--language`.
- **`tenant-preferences`** — the workspace's regional/formatting settings. `update` is tenant-admin only and takes camelCase flags (1:1 with the snake_case `--data` keys) plus `--data` / `--from-file`: `--language` · `--locale` · `--timeZone` · `--startWeekOn` · `--fiscalYear` · `--dateFormat` · `--dateTimeFormat` · `--timeFormat` · `--longDateFormat` · `--businessHoursBegin` · `--businessHoursEnd` · `--dailyWorkingHours` (seconds) · `--weeklyWorkingCapacity` · `--timeRounding` · `--baseCurrency` · `--currencyAbbrPosition` (`BEFORE`/`AFTER`) · `--decimalPrecision` · `--decimalSeparator` · `--thousandSeparator`. `get` returns just the preferences record (camelCase keys).

→ `user-profile` / `tenant-preferences` how-to (incl. full field catalog): **kiva-account-settings**.

### docspace — docbooks, docs and doc comments
`docbooks` (group: `list` · `shared` · `get` · `children` · `create` · `update` · `share` · `delete`) · `docs` (group: `list` · `shared` · `get` · `create` · `update` · `share` · `delete`) · `comments` (group: `list` · `get` · `create` · `update` · `delete`, all by `--docId`)

- A **docbook** is a folder of docs; docbooks nest through `--parent`. A **doc** is a document, markdown doc, spreadsheet, presentation, diagram, data view, safe HTML doc, map, page, dashboard or linked Google/Microsoft file (`--type`, default `document`), placed in a docbook with `--parent <docbookId>`.
- Select by UUID: `--docbookId` / `--docId`. `list` returns only what you created; `shared` returns what others shared with you. `list` takes `--archived` and `--search`; `docs list --docbookId <id>` (or `docbooks children --docbookId <id>`) lists a docbook's docs and sub-docbooks.
- `create`/`update` take camelCase flags (1:1 with the snake_case DTO keys) plus `--data` / `--from-file`. The doc body is `--content <json>` (the doc's `data` field), because `--data` is the whole payload. `docbooks create` requires `--title`. `--archived true` on `update` archives; `delete` is permanent, and deleting a docbook leaves its docs and sub-docbooks behind, so empty it first.
- `share --userIds a,b` **replaces** the share list (`--userIds ""` unshares everyone). Sharing a docbook shares every doc in it.
- `comments create --docId <id> --message <text>` comments on a doc; `--parentId <commentId>` replies, `--assignedTo <userId>` assigns, `--done true` resolves. `update` and `delete` (with `--commentId`) work only on your own comments.
- Example: `kiva docspace docbooks create --title "Specs"`, then `kiva docspace docs create --parent <docbookId> --name "Plan" --type markdown`. Each doc type keeps its own `data` shape: read an existing doc of that type with `docs get` before writing `--content`.

→ How docbooks are structured, plus the workflow and full flag catalog: **kiva-docbooks-api**.

### connect — connectors & actions
`list-connectors` · `get-connector` · `list-connections` · `get-action` · `run-action` · `curl` (request through a connector's provider auth) · `get-skill <slug> [--file <path>]` (the connector's agent skill; `list-connectors` marks connectors that have one with `hasSkill`) · `publish-skill <dataProviderId> <dir>` · `delete-skill <dataProviderId>` (platform admins only)
→ Usage how-to: **kiva-integrations-and-connectors**. The user's own Microsoft 365 and Google accounts (`connect curl microsoft` / `google`): **kiva-microsoft-google-workspace**.

### agent-commands — `/` commands of the KIVA Work agent
`list` · `get <id>` · `create <name> --description <text> --from-file <md>` (or `--content`) · `update <id>` · `set-ownership <id> --to user|workspace|app` · `delete <id>`
- A command is a name people type after `/` in KIVA Work, one line about it, and Markdown instructions that go to the agent with the message. It is not a custom agent (`agent`) and not a skill of this CLI (`agent-skills`).
- `create` makes it for the signed-in user alone. `--workspace` gives it to everyone in the workspace, which needs the Manage Agent Commands permission; `--app <appId>` beside it says which of the workspace's apps it is for. `rights` in `list` says what the user may write.
- `set-ownership <id> --to app --app <appId> --product <productId>` ships it to every workspace of those products that installed the app. It needs a development account and a shared (`APP`) app. From then on an `update` reaches those workspaces at once.
- `--system` with `--product` is for platform admins only.
- Inside the KIVA Work agent only `list` and `get` work. There its `save_command` tool creates and changes a command, after the user has seen the whole text and approved it; the `kiva-work-commands` skill says how to write one. Sharing, shipping and deleting are done in Preferences → Commands.

### widgets — the Widget Canvas library
`list` · `publish <dir> --app <appId> [--create]` · `delete <name> --app <appId>` (`--kiva` instead of `--app`: platform admins only, for widgets every tenant sees)
- The library holds finished widgets that people put on their Widget Canvas, the first screen of KIVA Work. A widget belongs to an app and is listed where the app is: a custom app's only in your tenant, a shared (`APP`) app's in every tenant that installs it, which needs a development account to publish.
- A widget is a folder, and the folder's name is the widget's name. `widget.json` at its root has `title`, `description`, `language`, `translations` (by language code, each with `title` and `description`), `size` in cells (`{ "width": 16, "height": 10 }`) and `needs`, the data sources it reads (`["crm.deals"]`, or `[]`).
  - A **data widget** also has `data` in `widget.json`, `{ "kind": "bar-chart", "query": "select …", "config": { … } }`, and no other files.
  - A **code widget** has `entry.tsx` and its other files beside `widget.json`, and no `data`.
- `publish` replaces the widget of that name; people with a copy are offered the update. With `--create` a name that is taken is refused. It does not try the widget, so see it work on your own canvas first. Every file in the folder goes out, except dotfiles and `node_modules`: the answer lists them and warns of IDs and email addresses in them.
- People without access to a source in `needs` do not see the widget. Name every source it reads, also those that code reads. Put no secrets and no ids of people or records in it: "my" records are `= tenant.current_user_id()`. MCP tools are refused.
- `delete` takes it out of the library. Copies on people's canvases stay.

### discover — tenant OpenAPI discovery
`api` (download spec) · `namespaces` · `path` · `endpoint` · `entity` · `search`
- `endpoint` writes out the parameters and schemas the operation points to with `$ref`, so each query parameter comes with its description and schema.
- `search` also matches the shared query and header parameters by name or description: `kiva discover search calculations,groupBy` lists `calculations` and shows that no `groupBy` parameter exists.

### curl — raw API
`kiva curl <path> [-X <method>] [-d <body>] [-G] [-H <header>]` — authenticated request to any KIVA API path.
- **Body:** `kiva curl -X POST /v1/apps -d '{"name":"..."}'` — a JSON `-d` is sent as the request body.
- **Query params:** with `-G`, pass `-d` a **single JSON object** — each key becomes a query param, nested values are JSON-stringified, and every value is URL-encoded for you. This is the way to send complex reads (`columns`, `filters`, `childQueries`) without escaping:
  `kiva curl "/v1/apps/<app>/data-sources/<ds>/items/<id>" -G -d '{"columns":"id,rel(id,name),app_child__ref","childQueries":[{"alias":"app_child__ref","from":"app_child","using":"ref","columns":"name"}]}'`
- `-d` is a single value (not repeatable) and there is no `--data-urlencode` — the `-G` JSON-object form above replaces both.

### AI agents & runtime
`work` (Kiva Work Agent) · `code` (Kiva Coding Agent) · `kiva "<prompt>"` (opens an agent with the prompt already sent: the Coding Agent when the prompt asks to build or change software, the Work Agent otherwise; use `kiva work "<prompt>"` or `kiva code "<prompt>"` to choose yourself) · `server` (HTTP bridge from a pi agent to AI SDK `useChat`)

### browser — browser automation (local Chrome or remote Cloudflare)
`start` · `url` · `nav` · `snapshot` · `click` · `fill` · `select` · `eval` · `run-script` · `screenshot` · `content` · `console` · `network` · `cookies` · `devtools` · `info` · `tabs` · `wait` · `close`

### knowledge — repo knowledge graph (dev tooling)
`search` · `section` · `locate` · `refs` · `expand` · `check` · `doctor` · `audit-staged` · `pre-commit` · `list-impacted` · `init` · `generate-initial` · `refresh` · `config` · `hook`

### project-plan — repo-tracked project plan (dev tooling)
`show` · `summary` · `list-phases` · `list-features` · `list-tasks` · `find-tasks` · `get-task` · `upsert-phase` · `upsert-feature` · `upsert-task` · `set-task-status` · `set-order` · `ensure` · `check` · `config` · `create-linked-todo` · `upsert-from-architect` · `upsert-from-plan`

### release — versioning
`new-version` · `status`

### update — keep the CLI current
`kiva update` — install the latest published version (`--check` only reports, `--force` reinstalls). In an interactive terminal an outdated `kiva` asks to update before running any command and will not continue until it is current; agents, scripts and CI get a one-line stderr notice instead. `KIVA_SKIP_UPDATE_CHECK=1` skips the check.

### agent-skills — these skills, per folder
`status` · `install` · `update` — manage the `kivacore/agent-skills` install in the current folder. `work`, `code`, `server`, `apps clone` and `apps create --local-development` offer to install or update them in an interactive terminal.

### Built-ins
`kiva completions` (shell completion) · `kiva mcp add` (register as MCP server) · `kiva skills add` (sync the CLI's generated command skills; not the same as `agent-skills`) · global `--mcp` (start as MCP stdio server).

## Related skills

For *creating apps* and bootstrapping local development (`kiva apps create` / `clone` / `templates`), use **kiva-create-app**. For *designing* the things these commands manage, use the dedicated skills: **kiva-data-source-design**, **kiva-automation-design**, **kiva-agent-design**, **kiva-app-ai-tools**, **kiva-email-template-design**, **kiva-print-pdf-template-design**, **kiva-webform-design**, **kiva-acl-design** (`kiva acl`), **kiva-tenant-brand-management** (`kiva account brands`), **kiva-account-settings** (`kiva account user-profile` / `tenant-preferences`), **kiva-docbooks-api** (`kiva docspace`), **kiva-dsql-query-design**, **kiva-custom-query** (saved query records via `kiva dsql *-custom-query`). For platform architecture/concepts: **kiva-platform**. For the REST API in app code: **kiva-api-dev**.
