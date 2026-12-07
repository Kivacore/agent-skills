# `kiva docspace` command reference

Every command takes the global `--json` flag. Ids are UUIDs. Write commands
(`create`, `update`) also take `--data '<json>'` / `--from-file <file.json>` for
the whole request body; flags win over the same keys in it. An `update` that
sends no fields is refused.

## Contents

- [Docbooks (`docspace docbooks`)](#docbooks-docspace-docbooks)
- [Docs (`docspace docs`)](#docs-docspace-docs)
- [Comments (`docspace comments`)](#comments-docspace-comments)
- [Routes](#routes)

## Docbooks (`docspace docbooks`)

| Command | Selects with | Does |
|---|---|---|
| `list` | `--archived`, `--search` | The docbooks you created, plus shortcuts you placed. `--archived true` lists archived ones instead of active ones; `--search` matches the title. |
| `shared` | none | Docbooks shared with you. |
| `get` | `--docbookId` | One docbook. |
| `children` | `--docbookId`, `--archived`, `--search` | The docs and sub-docbooks inside it. |
| `create` | none | A new docbook. `--title` is required. |
| `update` | `--docbookId` | Changes only the fields sent: rename, move, archive or restore, share. |
| `share` | `--docbookId`, `--userIds` | Sets who it is shared with (replaces the list). |
| `delete` | `--docbookId` | Deletes the docbook permanently. Its contents are **not** deleted. |

`create` / `update` fields:

| Flag | Key (`--data`) | Type | Notes |
|---|---|---|---|
| `--title` | `title` | string | Required on `create`. |
| `--parent` | `parent` | UUID | The docbook it sits in; omit for the top level. |
| `--icon` | `icon` | string | Icon name. |
| `--color` | `color` | string | Color. |
| `--sortOrder` | `sort_order` | number | Order among its siblings. |
| `--meta` | `meta` | JSON | Free-form metadata object. |
| `--sharedTo` | `shared_to` | comma-separated UUIDs | Users it is shared with (replaces the list). |
| `--archived` | `archived` | boolean | `update` only. `true` archives, `false` restores. |

## Docs (`docspace docs`)

| Command | Selects with | Does |
|---|---|---|
| `list` | `--docbookId`, `--archived`, `--search` | Your docs; with `--docbookId`, the docs and sub-docbooks in that docbook. `--search` matches the name and the content. |
| `shared` | none | Docs shared with you. |
| `get` | `--docId` | One doc, with its full `data`. |
| `create` | none | A new doc. Nothing is required; `type` defaults to `document`. |
| `update` | `--docId` | Changes only the fields sent. |
| `share` | `--docId`, `--userIds` | Sets who it is shared with (replaces the list). |
| `delete` | `--docId` | Deletes the doc permanently. |

`create` / `update` fields:

| Flag | Key (`--data`) | Type | Notes |
|---|---|---|---|
| `--name` | `name` | string | Doc name. |
| `--type` | `type` | string | `document`, `markdown`, `spreadsheet`, `presentation`, `diagram`, `data-view`, `safe_html`, `map`, `page`, `dashboard`, `google_docs`, `google_sheets`, `google_slides`, `ms_word`, `ms_excel`, `ms_powerpoint`. Other values are refused. |
| `--parent` | `parent` | UUID | The docbook it is in (or a parent doc). |
| `--content` | `data` | JSON | The content. Replaces the whole `data` object; its shape depends on the type (see SKILL.md). |
| `--description` | `description` | string | Description. |
| `--style` | `style` | JSON | Style object. |
| `--icon` | `icon` | string | Icon name. |
| `--color` | `color` | string | Color. |
| `--sortOrder` | `sort_order` | number | Order among its siblings. |
| `--tags` | `tags` | comma-separated strings | Tags. |
| `--followers` | `followers` | comma-separated UUIDs | Follower users. |
| `--mentions` | `mentions` | comma-separated UUIDs | Mentioned users. |
| `--recordOwner` | `record_owner` | UUID | Record owner user. |
| `--tenantViewId` | `tenant_view_id` | UUID | Links the doc to a saved view of a data source. The canvas does not read it: a `data-view` doc keeps its view's settings in `data.view`. |
| `--parentDataSourceId` | `parent_data_source_id` | UUID | `create` only. Data source of the record the doc is attached to. |
| `--parentRecordId` | `parent_record_id` | UUID | `create` only. The record the doc is attached to. |
| `--sharedTo` | `shared_to` | comma-separated UUIDs | `update` only. Users it is shared with (replaces the list). |
| `--archived` | `archived` | boolean | `update` only. `true` archives, `false` restores. |

## Comments (`docspace comments`)

Every comment command takes `--docId`; `get`, `update` and `delete` also take `--commentId`.

| Command | Does |
|---|---|
| `list` | The comments on the doc. |
| `get` | One comment. |
| `create` | A new comment. `--message` is required. |
| `update` | Changes only the fields sent. Only your own comments. |
| `delete` | Deletes the comment. Only your own comments. |

`create` / `update` fields (the comment API uses camelCase keys):

| Flag | Key (`--data`) | Type | Notes |
|---|---|---|---|
| `--message` | `message` | string | Required on `create`. |
| `--parentId` | `parentId` | UUID | The comment this one replies to. |
| `--assignedTo` | `assignedTo` | UUID | User the comment is assigned to. |
| `--done` | `done` | boolean | `true` resolves the comment. |
| `--status` | `status` | number | Status. |
| `--level` | `level` | number | Level. |
| `--attachments` | `attachments` | JSON | Attachments. |

To clear a nullable field, send `null` in `--data`, e.g. `--data '{"assignedTo":null}'`. An empty flag is left out, not cleared.

## Routes

For `kiva curl` or app code (paths under the API base, all `/v1`):

| Command | Route |
|---|---|
| `docbooks list` / `shared` / `get` | `GET /docbooks`, `GET /docbooks/shared`, `GET /docbooks/:docbookId` |
| `docbooks children` | `GET /docbooks/:docbookId/docs` |
| `docbooks create` / `update` / `delete` | `POST /docbooks`, `PATCH /docbooks/:docbookId`, `DELETE /docbooks/:docbookId` |
| `docbooks share` | `PUT /docbooks/:docbookId/share` with `{ "user_ids": [...] }` |
| `docs list` / `shared` / `get` | `GET /docs?docbookId=&archived=&q=`, `GET /docs/shared`, `GET /docs/:docId` |
| `docs create` / `update` / `delete` | `POST /docs`, `PATCH /docs/:docId`, `DELETE /docs/:docId` |
| `docs share` | `PUT /docs/:docId/share` with `{ "user_ids": [...] }` |
| `comments *` | `GET`/`POST /docs/:docId/comments`, `GET`/`PATCH`/`DELETE /docs/:docId/comments/:commentId` |
| (no command) shortcuts | `GET`/`POST /docbooks/shortcuts`, `PATCH`/`DELETE /docbooks/shortcuts/:shortcutId` |

Scopes: reads need `Docs.Read.All`, writes `Docs.ReadWrite.All` (both included in `ReadWrite.All`, which `kiva auth login` requests). Comments also accept `Comments.Read.All` / `Comments.ReadWrite.All`.
