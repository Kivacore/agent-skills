---
name: kiva-docbooks-api
description: Work with KIVA docbooks, docs and doc comments from the terminal using the `kiva docspace` CLI commands, and understand how the docbook system is structured (docbooks as folders, docs and their types, nesting through `parent`, ownership, sharing, shortcuts, archive vs delete). Use when the user wants to list, find, search, read, create, rename, move, archive, restore, delete or share a docbook or a doc, write a doc's content, or list, add, reply to, resolve or delete comments on a doc. Triggers on "docbook", "my docs", "create a doc", "put this in a docbook", "share this doc with", "archive the docbook", "comment on the doc", `kiva docspace docbooks`, `kiva docspace docs`, `kiva docspace comments`, `/v1/docbooks`, `/v1/docs`. For the full CLI command index see kiva-cli-app; for platform concepts see kiva-platform.
---

# KIVA Docbooks

Docbooks are KIVA's document store: the folders and documents people see in
KIVA Workspace and open on the KIVA Work canvas. The `kiva docspace` commands
reach them through the REST API (`/v1/docbooks`, `/v1/docs`), as the signed-in
user, so you see and change what that user may.

For every flag of every command, read [references/commands.md](references/commands.md).

## How the system is built

| Thing | What it is | Key fields |
|---|---|---|
| **Docbook** | A folder. Holds docs and other docbooks. | `title`, `parent`, `icon`, `color`, `sort_order`, `meta`, `archived`, `shared_to` |
| **Doc** | A document, markdown doc, spreadsheet, presentation, diagram, data view, safe HTML doc, map, page, dashboard, or a linked Google/Microsoft file. | `name`, `type`, `parent`, `data` (the content), `description`, `tags`, `archived`, `shared_to` |
| **Comment** | A comment on one doc, optionally a reply to another comment. | `message`, `parentId`, `assignedTo`, `done` |
| **Shortcut** | A personal link that places a docbook or doc someone shared with you into your own tree. | `is_shortcut`, `shortcut_id`, `owner_id` (on list rows) |

- **One store, one `parent` link.** Docbooks and docs are rows of the same
  tenant table. A docbook nests under another docbook through `parent`; a doc
  sits in a docbook through `parent` (or under another doc). `parent: null` is
  the top level. Moving something is an `update --parent <newParentId>`.
- **Field names differ by kind.** A docbook has `title` and `meta`; a doc has
  `name` and `data`. Do not send `name` to a docbook or `title` to a doc.
- **Doc types:** `document` (rich text, the default), `markdown`,
  `spreadsheet`, `presentation`, `diagram`, `data-view` (how to show a data
  source's live records: the view's settings, never the records), `safe_html`
  (a printable report), `map`, `page`, `dashboard`, and the linked-file types
  `google_docs`, `google_sheets`, `google_slides`, `ms_word`, `ms_excel`,
  `ms_powerpoint`. `folder` (a docbook) and `shortcut` are not doc types.
- **Ownership.** `list` returns what the user **created** (plus shortcuts they
  placed). Items others shared with the user come from `shared`.
- **Sharing** is a list of user ids (`shared_to`). Sharing a docbook lets those
  users see everything inside it without sharing each doc. Users get a
  notification when they are added.
- **Archive** hides an item from the normal lists and can be undone. **Delete**
  is permanent.
- **Deleting a docbook does not delete what is in it.** Only the docbook (and
  any shortcuts to it) is removed; its docs and sub-docbooks stay, pointing at a
  parent that no longer exists, so they drop out of the tree. Empty a docbook
  before deleting it.
- **Shortcuts in lists.** A row with `is_shortcut: true` is someone else's item
  placed in the user's tree: its `id` is the real item, `owner_id` its owner,
  and `shortcut_id` the user's own link. Commands that take `--docbookId` /
  `--docId` act on the real item, not the link. The shortcuts themselves
  (`/v1/docbooks/shortcuts`) have no `docspace` command: use `kiva curl`, with
  `kiva discover endpoint` for the request shape.

## Workflow

1. **Check the session and tenant.**
   ```bash
   kiva auth who --json
   ```
   No session: ask the user to run `kiva auth login`.
2. **Find the item and its id.** Commands select by UUID only.
   ```bash
   kiva docspace docbooks list --json                      # your docbooks (and shortcuts)
   kiva docspace docbooks list --search sales --json        # by title
   kiva docspace docbooks children --docbookId <id> --json  # what is inside one
   kiva docspace docs list --search "price list" --json     # docs by name or content
   kiva docspace docbooks shared --json                     # shared with you
   kiva docspace docs shared --json
   ```
   When several items match the user's words, show them and ask which one.
3. **Read before you write.** `docs get` returns the doc with its full `data`.
4. **Change only what was asked**, then **read it back** to confirm.

## Commands

All take `--json` for machine-readable output; run `kiva docspace <group> <command> --help` for the live flags.

### Docbooks

```bash
kiva docspace docbooks create --title "Sales" --json
kiva docspace docbooks create --title "2026" --parent <salesDocbookId> --json   # nested
kiva docspace docbooks update --docbookId <id> --title "Sales team" --json       # rename
kiva docspace docbooks update --docbookId <id> --parent <otherDocbookId> --json  # move
kiva docspace docbooks update --docbookId <id> --archived true --json            # archive
kiva docspace docbooks list --archived true --json                                # archived ones
kiva docspace docbooks update --docbookId <id> --archived false --json           # restore
kiva docspace docbooks share --docbookId <id> --userIds <userA>,<userB> --json
kiva docspace docbooks delete --docbookId <id> --json
```

### Docs

```bash
kiva docspace docs create --parent <docbookId> --name "Meeting notes" --type markdown \
  --content '{"markdown":"# Meeting notes\n\n- Agenda"}' --json
kiva docspace docs get --docId <id> --json
kiva docspace docs update --docId <id> --name "Price list 2026" --json            # rename
kiva docspace docs update --docId <id> --parent <docbookId> --json                # move
kiva docspace docs update --docId <id> --tags q1,pricing --json
kiva docspace docs update --docId <id> --archived true --json                     # archive
kiva docspace docs share --docId <id> --userIds <userA> --json
kiva docspace docs delete --docId <id> --json
```

### Comments

```bash
kiva docspace comments list --docId <docId> --json
kiva docspace comments create --docId <docId> --message "Please check the totals" --json
kiva docspace comments create --docId <docId> --parentId <commentId> --message "Fixed" --json  # reply
kiva docspace comments update --docId <docId> --commentId <commentId> --done true --json      # resolve
kiva docspace comments delete --docId <docId> --commentId <commentId> --json
```

### Payloads

`create` / `update` take camelCase flags that map to the API's keys
(`--sortOrder` → `sort_order`, `--sharedTo` → `shared_to`), plus `--data '<json>'`
or `--from-file <file.json>` for the whole request body. Flags win over keys in
`--data`. Inside `--data` use the API keys: snake_case for docbooks and docs,
camelCase for comments. The doc's content is the `--content` flag (its `data`
key), because `--data` is the whole body.

A write command without `--data` or `--from-file` reads its body from stdin when
stdin is not a terminal. If such a command seems to hang in a script, add
`--data '{}'`.

## Doc content (`--content`)

A doc's `data` is JSON whose shape depends on its type, owned by the editor
that opens it:

| Type | `data` holds |
|---|---|
| `markdown` | `{ "markdown": "<markdown text>" }` |
| `document` | `{ "content": [...] }`, the rich-text editor's value (Plate) |
| `presentation` | `{ "docType": "presentation", "deck": {...} }` |
| `spreadsheet` | `{ "workbook": { "workbook": ... } }`, a packed workbook |
| `diagram` | `{ "diagram": {...} }` |
| `safe_html` | `{ "docType": "safe_html", "html": "<source HTML>", "images": { "<path in the HTML>": "data:image/png;base64,..." } }` |
| `map` | `{ "docType": "map", "map": {...} }`, what `canvas map export` writes (`"kind": "kiva-canvas-map"`) |
| `data-view` | `{ "docType": "data-view", "view": {...} }`, the view's settings: data source, view type, fields, filters, sort |
| `page`, `dashboard` | Not settled yet: nothing opens them so far. Do not create them. |

Reports, maps and data views are made on the KIVA Work canvas and kept with
`canvas save --to <docbook>`, which writes these shapes. The canvas checks
them again when it opens one: a report's HTML is cleaned and its images (PNG
or JPEG data URLs only) are checked before it is shown, and a data view
fetches its records as the person who opens it, so it shows only what they
may see. A `data-view` doc without `view` is an older KIVA Workspace table,
which the canvas does not open.

- **Markdown is the one to write by hand.** For new text content, create a
  `markdown` doc. Do not hand-build the content of any other type (`document`,
  `spreadsheet`, `presentation`, `diagram`, `safe_html`, `map`, `data-view`,
  `page`, `dashboard`, …): copy the structure of an existing doc of that type,
  or let the user make it in KIVA Workspace or on the KIVA Work canvas.
- **`--content` replaces the whole `data` object.** To change one key, read the
  doc with `docs get`, change that key in its `data`, and send the full object
  back, keeping the keys you did not touch.
- `data.docType`, when present, is read before `type`. Older docs carry their
  type only there, and the canvas writes it for presentations, reports, maps
  and data views.
- A request body is limited to about 5 MB.

## Rules

- **Delete only when the user says "delete".** "Remove", "clean up" or "get rid
  of" means archive; ask when unsure. Never tidy a user's docbooks on your own.
- **Before deleting a docbook,** run `docbooks children` and tell the user what
  is in it. Delete or move its contents first when they want everything gone.
- **`share` replaces the whole share list.** Read the item first (`shared_to`),
  add or remove ids, and send the complete list. `--userIds ""` unshares everyone.
  Share only with people the user named; when a name matches more than one
  person, ask.
- **Comments:** `update` and `delete` work only on the user's own comments; the
  API refuses others'.
- Updates are partial: unsent fields keep their values. An update that sends no
  fields is refused before any request.

## Related skills

- **kiva-cli-app**: every `kiva` command and the global conventions (`--json`, auth, environments, `kiva curl`).
- **kiva-platform**: KIVACORE platform concepts.
