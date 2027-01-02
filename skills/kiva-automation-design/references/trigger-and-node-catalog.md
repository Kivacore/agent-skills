# Trigger & Action-Node Catalog

Reference for choosing and configuring KIVA automation triggers and action nodes via `kiva automation`. The conceptual descriptions ("what each one means") live in the **kiva-platform** skill's `references/automation-and-workflows.md`; this file is the **CLI-shaped** reference — exact `--type` values, scalar flags, and the JSON `data` shapes you pass via `--data`. Source of truth: `apps/cli/src/commands/automationCommands.ts`, `apps/api/src/dev/dto/automation/*`, `libs/shared/src/automation/constants.ts`.

## Table of Contents

1. [Casing rules (read first)](#casing-rules-read-first)
2. [Triggers](#triggers)
3. [Action nodes](#action-nodes)
4. [Replacing a script with built-in nodes](#replacing-a-script-with-built-in-nodes)
5. [`execute-script` in-sandbox SDK](#execute-script-in-sandbox-sdk)
6. [Conditions, field mappings & sequencing](#conditions-field-mappings--sequencing)
7. [Validation & casing gotchas](#validation--casing-gotchas)

## Casing rules (read first)

Three different casings are in play — getting them right is most of the battle:

| Context | Casing | Example |
|---|---|---|
| `automation create --triggerType` value | **camelCase** | `recordCreated` |
| trigger/node command `--type` value | **kebab-case** | `record-created` |
| CLI flags | camelCase **or** kebab (both accepted) | `--sourceDataSourceId` = `--source-data-source-id` |
| top-level keys in `--data` (resource columns) | **snake_case** | `source_data_source_id`, `field_mapping` |
| keys inside some nested `data` objects | **camelCase** | `columns`, `filterKeyword`, `runPerRecord`, `delaySeconds` |

When a flag exists for a value, prefer the flag (the CLI maps it to the right snake_case key). Reach for `--data` only for objects that have no flag.

## Triggers

The trigger is the event that starts the automation. The **first** trigger is created with `automation create --triggerType <camelCase>`; additional/edited triggers use `create-trigger`/`update-trigger --type <kebab>`. Shared flag: `--active <bool>`.

| Intent | `--triggerType` (create) | `--type` (trigger cmds) | Key config |
|---|---|---|---|
| A record is added | `recordCreated` | `record-created` | `--sourceDataSourceId`, `--maxRunPerRecord` |
| A record changes | `recordModified` | `record-modified` | `--sourceDataSourceId`, `--modifiedColumns` (CSV), `--modifiedColumnsCondition` (`all`\|`any`), `--maxRunPerRecord` |
| A record is removed | `recordDeleted` | `record-deleted` | `--sourceDataSourceId`, `--maxRunPerRecord` |
| On a schedule | `recurrence` | `recurrence` | see recurrence block below |
| A connector/app event | `appEvent` | `app-event` | `--dataProviderId`, `--dataProviderWebhookId` (→ keys `core_data_provider_id`, `core_data_provider_webhook_id`) |
| Inbound HTTP webhook | `webhook` | `webhook` | `--webhookId` **or** `--webhookName` (name auto-creates a `tenant_webhook` of type WEBHOOK; create-only); optional `data.transformer` (JSONata) reshapes the body before nodes see it. The auto-created webhook accepts any post to its URL: add Basic Auth or signed deliveries with [securing-inbound-webhooks.md](securing-inbound-webhooks.md) |
| Inbound email | `emailhook` | `emailhook` | `--webhookId` **or** `--webhookName` (auto-creates an EMAIL webhook; create-only) |
| A webform submission | `webform` | `webform` | `--webformId` (→ `tenant_webform_id`) |
| A record-view button | `buttonActivation` | `button-activation` | `--sourceDataSourceId`; button label/icon/color via `--data.data` |
| Manual run | `manualActivation` | `manual-activation` | `--sourceDataSourceId` |

### app-event: one connection only

An `app-event` trigger normally runs for the deliveries of every connection of that provider in the account. To limit it to one connection (for example one store), set `tenant_connection_id` through `--data`:

```bash
kiva automation create-trigger --appSlug crm --automationId <id> --type app-event \
  --dataProviderId <provider-id> --dataProviderWebhookId <event-id> \
  --data '{"tenant_connection_id":"<connection-id>"}' --json
```

It must be a live connection of this account to the provider of the trigger's event, else **400**. `null` runs it for every connection.

### recurrence config

> **A recurrence trigger reads no data source.** Each run executes the root node once with an empty record (`{}`), even when `--sourceDataSourceId` is set, and a rule on a recurrence root is refused (the job ends `invalid`). To act on rows every day, chain it: recurrence → a `data-source-query` node (the filter) → the node that acts (once per row with `runPerRecord`, or once, gated by a condition `expression` over the query output).

Flags: `--sourceDataSourceId`, `--recurrenceFrequency` (`hour`\|`day`\|`week`\|`month`\|`year`), `--recurrenceInterval` (int ≥1), `--recurrenceMinutes` (one of `0,15,30,45`), `--recurrenceWeekDays` (CSV of `MON`…`SUN`), `--recurrenceMonthDays` (`DAY_OF_MONTH`\|`DAY_OF_WEEK`), `--recurrenceStartDate`/`--recurrenceEndDate` (ISO), `--recurrenceRunAt` (`HH:mm`), `--maxRunPerRecord`. Per-run ordering lives in `--data.data` (`{"ordering":<fieldId>,"sortDir":"ASC|DESC"}`).

```bash
kiva automation create-trigger --appSlug crm --automationId <id> --type recurrence \
  --sourceDataSourceId <ds> --recurrenceFrequency day --recurrenceInterval 1 \
  --recurrenceRunAt "09:00" --json
```

## Action nodes

A node runs work. Created/updated **by type** (kebab `--type`), deleted type-independently. Every node accepts the **base flags**: `--name` (required), `--description`, `--subType`, `--parent` (sequencing), `--active`. `--condition` is an object → pass via `--data`. Below: the per-type scalar flags, then the `data` object you pass via `--data`/`--from-file`.

| `--type` | Purpose | Scalar flags | `data` object (via `--data`) |
|---|---|---|---|
| `send-email` | Send an email | base only | `data`: `sender_type` (`system`\|`custom`), `subject`, `from_name`, `reply_to`, `to_other_users[]`, `to_external[]`, `cc`, `bcc`, `files`, `template:{id}`, `sender:{id}`, `custom_template`, `assignees[]`; `field_mapping:{to}`; `input_template:{subject,message}` |
| `send-notification` | In-app/push notification | base only | `data`: `subject`, `message`, `notify_to`, `notify_users[]`, `assignees[]` |
| `create-record` | Insert a record | `--targetDataSourceId` | `field_mapping`, `dynamic_field_mapping`, `data` |
| `update-records` | Update matching records (**at most 100 per execution**, see [Update many records](#update-many-records); needs a condition, see [Updating without a condition](#updating-without-a-condition)) | `--targetDataSourceId`, `--targetDataSourceFieldId` | `target_data_source_condition`, `field_mapping`, `dynamic_field_mapping`, `data` |
| `request-approval` | Ask people to approve or reject, and wait for the first answer. Full guide: [approval-and-input-requests.md](approval-and-input-requests.md) | `--inputDataSourceId` | `data`: `subject`, `message`, `assign_to[]` (user field slugs), `assign_to_users[]`, `assignees[]`, `fields[]` (`{selected_field, required}`) |
| `request-input` | Ask people to fill in fields, and wait for the first answer. Same guide | `--inputDataSourceId` (the data source `fields` come from) | as `request-approval` |
| `http-request` | Call an external API | `--connectionId`, `--connectionAccountId`, `--targetDataSourceId`, `--requestMethod` (`GET`…`DELETE`), `--contentType`, `--customEndpoint`, `--relativeEndpoint`, `--batch`, `--batchSize` (1–10000), `--outputTransformer`, `--batchTransformer`, `--errorTransformer` | `data`, `field_mapping`, `dynamic_field_mapping`, `custom_headers[]` (`{key,value}`, ≤100), `input_transformer`, `pre_action_request`, `post_action_request` |
| `data-source-query` | Read one data source | `--targetDataSourceId` | `data` (camelCase: `columns`, `filterKeyword`, `filters`, `formulas`, `childQueries`, `calculations`, `orderBy`, `limit` 0–100000, `offset`, `fullCount`, `recordId`, `runPerRecord`) |
| `custom-query` | Run a saved custom query (joins, counts, sums, grouping) | base only | `data`: `custom_query_id`, `filters`, `limit` (0–50000), `offset`, `runPerRecord` |
| `generate-document` | Render a file | base only | `data`: `format` (`pdf`\|`csv`\|`excel`\|`markdown`), `fileName`, `template`, `columns`, `pageFormat`, `pageOrientation`, `margins`, `headerTemplate`, `footerTemplate`, `styles` |
| `ai-prompt` | One LLM call | base only | `data`: `core_ai_model_id`, `systemPrompt`, `userPrompt`, `response_format` (`text`\|`json`), `output_json_schema`, `target_data_source_id`; `dynamic_field_mapping` |
| `ai-agent` | Invoke a custom agent | base only | `data`: `tenant_ai_agent_id`; `dynamic_field_mapping` |
| `execute-script` | **Last resort:** run sandboxed JS when no node above or below can do the step ([replacements](#replacing-a-script-with-built-in-nodes)) | base only | `data`: `code`, `language` (`javascript`), `timeoutMs` (default 30000; runs are held to 1000–60000 whatever you save), `allowNetwork`. `memoryMb` is accepted but ignored. The `code` runs with an injected `api`/`record`/`data` SDK — see [in-sandbox SDK](#execute-script-in-sandbox-sdk) below. |
| `wait-for` | Delay the chain | base only | `data`: `delaySeconds` (0–2592000) **or** `delayValue`+`delayUnit` (`seconds`\|`minutes`\|`hours`\|`days`) |
| `external-action` | Run a connector/core action | `--actionTypeId` (**required**, a `core_action` of group `externalAction`), `--sourceDataSourceId`, `--targetDataSourceId`, `--connectionId`, `--connectionAccountId`, `--webhookId` | `data` (Ajv-validated against the action's `input_json_schema`), `field_mapping`, `dynamic_field_mapping` |

> Internal node types (everything except `external-action`) auto-assign their `action_type_id` from the kebab `--type` — you never set it. Only `external-action` requires `--actionTypeId`.

### File paths (attachments of send-email and of messaging actions)

Every path is checked before the first file is downloaded. A file outside the account's own folders answers **403** `Refused to access file outside tenant scope`, and a path with `..` answers **400** `File path must not leave its folder`: the step fails and nothing is sent. Take the path from the record's file field or from an earlier `generate-document` step; do not write one by hand.

### `assignees[]` item shape (send-email / send-notification / request-*)

`{ "type": <ASSIGNMENT_RULE_TYPE>, "userId"?, "userIds"?[], "fieldSlug"?, "teamId"?, "roleId"?, "unitId"?, "anchorField"?, "includeDescendants"?, "immediateOnly"? }`. `type` is required; the other keys depend on the rule type. The types, their keys and the anchor user are listed in [approval-and-input-requests.md](approval-and-input-requests.md#assignees-rules).

### Replacing a script with built-in nodes

A script node starts a sandbox for every execution, and each `api.*` call in it is an HTTP request back to the KIVA API. The chains below do the same work inside the engine. All payloads go in `--data`.

How rows move between nodes: a child node runs **once per row** of its parent's output. A query node by default hands over **one** object, `{ "data": [rows], "meta": { "count": n } }`, so its child runs once even when nothing was found. With `"runPerRecord": true` it hands over the rows themselves, so its child runs once per row, and not at all for zero rows.

In a formula, a relation, single-select, or user field read from a data source is an object, so write `customer.id`. On a root node, a `"mapping_type": "field"` row takes the id for you.

#### Update the triggering record

One root `update-records` node on the same data source, instead of `api.ds.update(…, record.id, …)`:

```json
{ "target_data_source_condition": { "combinator": "and", "rules": [
    { "field": "id", "operator": "=", "value": "#FIELD=id" } ] },
  "dynamic_field_mapping": [
    { "parameter_name": "full_name", "mapping_type": "formula", "formula": "first_name & ' ' & last_name" } ] }
```

On a chained node, use `#FIELD=metadata.history[0].record.id`. If the automation watches the data source it writes to, add a `condition` (or `--modifiedColumns` on the trigger) so that its own update does not start it again.

#### Update the records related to the triggering one

One `update-records` node on the related data source, matched by its relation field. For example, to update all contacts of the customer that triggered the automation, target the contacts with this condition:

```json
{ "target_data_source_condition": { "combinator": "and", "rules": [
    { "field": "customer", "operator": "=", "value": "#FIELD=id" } ] } }
```

This updates up to 100 contacts per execution. It has a condition, so it needs no approval.

#### Update many records

`update-records` updates **at most 100** matching records and gives no error when there are more. When there can be more, read them first, then update one per row:

1. `data-source-query` with `"data": { "columns": "id", "filters": {…}, "limit": 1000, "runPerRecord": true }` (`limit` defaults to 1000).
2. Its child `update-records`, with the condition `id` `=` `#FIELD=id`.

The same pair with `create-record`, `send-email`, or `send-notification` as the child (list the fields it needs in `columns`) replaces any "loop over the rows and do X" script.

#### Updating without a condition

With a target but no rules, `update-records` would change whichever records it finds first, up to 100 per execution. The API refuses to save that with **400** and `details.path` = `target_data_source_condition`. A node with no target yet can still be saved.

1. Look for the condition that is missing. "All contacts of a customer" or "all open tasks" is a condition, not an update of everything.
2. If the user does want every record of the data source updated, ask them before you create the node. Name the data source, the fields that will be overwritten, and the limit. For example: "This step has no condition. Every run will overwrite `status` on up to 100 records in Contacts, whichever are found first. Should I create it like this?"
3. Only after a clear yes, send the approval with the node:

```json
{ "target_data_source_condition": { "combinator": "and", "rules": [], "match_all": true } }
```

The approval is for that one target. If the target changes, ask again. A request such as "build the automation" is not an approval, and neither is the error message. If you cannot ask, leave the node out and say so.

The automation editor asks the user the same question before it saves such a step.

#### Count or sum, and write the result back

Save the aggregate as a custom query (**kiva-custom-query** skill), filtered to the record:

```sql
select count(*) as open_count from crm.tasks t
where t.project = '{{FILTERS.project.value}}' and t.status != 'done'
```

> Write the value as `'{{FILTERS.<field>.value}}'` in a query that an automation runs. The `{{filter FILTERS.x "col"}}` helper works in reports and `run-custom-query`, but fails in a `custom-query` node with `Missing helper: "filter"`. The value is HTML-escaped, so pass ids, numbers, and dates this way, not free text.

1. Root `custom-query` node: `"data": { "custom_query_id": "<id>", "runPerRecord": true, "filters": { "combinator": "and", "rules": [ { "field": "project", "operator": "=", "value": "#FIELD=id" } ] } }`.
2. Its child `update-records` on `projects`: condition `id` `=` `#FIELD=metadata.history[0].record.id`, and a mapping row `open_task_count` with the formula `$number(open_count)`.

Use a custom query for this and not `calculations` on `data-source-query`: the API currently refuses a list of calculations on that node (422).

#### Update if it exists, otherwise create

1. `data-source-query` that looks the record up by its key, with `"limit": 1` and **without** `runPerRecord`, so that its children run even when nothing is found.
2. Two children of that node: `create-record` with `"condition": { "combinator": "and", "rules": [], "expression": "meta.count = 0" }`, and `update-records` with `"expression": "meta.count > 0"`, matching `id` `=` `#FIELD=data[0].id`. Both take their values from `metadata.history[0].record`.

#### Read several related values into one record

Do not fetch them one by one. A root node on a record trigger can map `parent.<relation>.<field>` directly as a formula, for example `parent.customer.tax_number`. For anything wider, use one `custom-query` with joins.

### `execute-script` in-sandbox SDK

Before you write a script, check [Replacing a script with built-in nodes](#replacing-a-script-with-built-in-nodes). A script whose body is mostly `api.ds.*` calls should be built-in nodes.

The `code` you put in an `execute-script` node runs in a locked-down JS sandbox (no npm imports, no host filesystem or env). Three globals are injected:

- **`record`** — the triggering/source record the action is running against.
- **`data`** — the node's resolved input `data` (your field mappings + config).
- **`api`** — the KIVA SDK. The bearer token lives in a closure, so `code` can read/write data but cannot exfiltrate the token. Every method is `async` and runs as the automation's own identity (it sees only what that identity may access). Methods:

| Call | Does | Returns |
|---|---|---|
| `api.query(dsql, params?)` | **Read-only DSQL** SELECT over logical `appSlug.dataSourceSlug` tables. With `params`, `dsql` is first rendered through a tiny Handlebars subset — `{{ path }}` = raw substitution, `{{ q path }}` = safe SQL-quoted (`'…'`, or `NULL` when missing/null). Without `params`, `dsql` is sent verbatim. | `{ data, meta }` |
| `api.ds.list(appSlug, dsSlug, params?)` | List records (REST; `params` = same query object as `ds list`) | `{ data, … }` |
| `api.ds.get(appSlug, dsSlug, recordId, params?)` | Read one record | the record |
| `api.ds.create(appSlug, dsSlug, data)` | Insert a record | the created record |
| `api.ds.update(appSlug, dsSlug, recordId, data)` | Patch a record | the updated record |
| `api.ds.delete(appSlug, dsSlug, recordId)` | Delete a record | delete result |

**Return output** by assigning `module.exports = {…}` (or `exports.x = …`). It becomes the node's output `data` — merged with a `__meta: { durationMs, stdout, stderr }` block, where `console.log` is captured into `__meta.stdout`. Downstream nodes template that output like any other node's. It is always **one object**, so a child node runs once, even if the script exports a list. When a script produces a list of new records, it has to insert them itself with `api.ds.create`.

**Network:** with `allowNetwork` unset/`false` (default), only the KIVA API host is reachable — `api.*` works but any other `fetch()` is blocked. Set `allowNetwork: true` in the node `data` to reach external hosts.

**Leave reads and writes to other nodes where you can:** a query node before the script, `create-record`/`update-records` after it. When the script itself has to read, prefer `api.query`: one DSQL round-trip can filter/join/aggregate across data sources, versus many `api.ds.list` calls plus JS glue. Use `api.ds.create`/`update` only when the write can't be a following node, and `api.ds.delete` because there is no delete node. For DSQL syntax (functions, table naming, row limits, rejection rules) see the **kiva-dsql-query-design** skill.

**Don't query per record.** `api.query` inside a loop runs a full DSQL query (5-second limit each) once per item: run one query for all of them instead (`where x.project in (…)` with `group by x.project`) and match the rows in JS. A record trigger runs its `custom-query` / `api.query` once for every triggering record, so filter that query to the record (bind its id) rather than recomputing over the whole source each time.

Example: a `crm.bank_imports` record holds a raw MT940 bank statement in `raw_text`. Splitting it into transactions needs a parser that remembers the previous line, which no node or formula does. The script **only parses**; a child `update-records` node stores `entries` and `count` on the import row:

```javascript
// `record` is the import row that fired the trigger.
const lines = record.raw_text.split(/\r?\n/);
const entries = [];
for (const line of lines) {
  const m = line.match(/^:61:(\d{6})(?:\d{4})?(R?[CD])[A-Z]?(\d+,\d*)/);
  if (m) entries.push({ date: m[1], sign: m[2], amount: Number(m[3].replace(",", ".")), text: "" });
  else if (entries.length && !line.startsWith(":6")) entries[entries.length - 1].text += " " + line.replace(/^:86:/, "");
}

module.exports = { entries, count: entries.length }; // → node output.data (plus __meta)
```

> In `api.query`, `{{ q record.id }}` quotes the id as a SQL literal (never string-concatenate untrusted values into `dsql` — use `{{ q … }}`). Use `{{ path }}` (unquoted) only for values you control, e.g. a column name or a numeric literal.

## Conditions, field mappings & sequencing

- **`condition`** (object, via `--data`): gates whether a node runs, on **every** node, root or chained. Shape: `{combinator, rules[], expression?}`. `rules` use the same shape as `ds list --filters`, and the optional `expression` is a JSONata expression that must return a boolean (ANDed after the rules). Omit it to always run. What a rule's `field` refers to depends on the node:
  - **root node**: a top-level key of the trigger record (webhook body, webform answers, email fields, …), or a data-source field slug when the root reads a data source;
  - **chained node**: a top-level key of the previous node's output. The trigger record is at `metadata.history[0].record`.

  Use the `#FIELD=` / `#FORMULA=` / `#TEMPLATE=` value markers or the `expression` to reach trigger values and nested paths. Full guide: [conditions-and-trigger-data.md](conditions-and-trigger-data.md).
- **`dynamic_field_mapping`** (**array** of rows): this is what writes target fields at run time. Each row is `{ "parameter_name": "<target slug>", "mapping_type": "static"|"field"|"formula", "static_value"? , "mapped_field"? , "formula"? }`. The server compiles the rows into the node's runtime input transformer; `formula` is JSONata over the node context, so `metadata.history[0].record.<x>` reaches the trigger record from a chained node. Passing an object instead of an array gets a 422. For the expression syntax see **kiva-api-dev** → `references/formula-design-guide-llm.md`.
- **`field_mapping`** (object): stored on the node for the editor, but **not read at run time**. It writes nothing on its own, so use `dynamic_field_mapping`.
- **`parent`** (UUID): the node that must run before this one. This is how you sequence and branch — there is no order column. A node with no `parent` runs directly off the trigger. Branch by giving two nodes the same `parent` with different `condition`s.

## Validation & casing gotchas

- **422, not 400, for DTO failures.** Body `{"message":"Invalid data received for parameters", ...errors}`. The service's external-action checks are separate and return 400 (`"… is not an external action"`, `"External action data validation failed"`) or 404 (`"Core action not found"`).
- **Node conditions are checked on save → 400** with `details.path` (e.g. `condition.rules[1]`). The check covers an unreadable shape, a `#FIELD=`/`#FORMULA=` marker that isn't valid JSONata, a `#TEMPLATE=` that isn't valid Handlebars, and an `expression` with a JSONata syntax error. Operators are not checked on save; an unsupported one ends the run `invalid`.
- **The condition key is `condition` (singular)** and the expression key is `expression`. `conditions`/`expr` are silently ignored under `whitelist:false`, and the node then runs ungated.
- **`whitelist:false`** — extra/misspelled JSON keys are accepted and silently ignored (not stripped, not rejected). A typo in a `data` key is a silent no-op, not an error. Verify by reading the node back.
- **camelCase `--triggerType` vs kebab `--type`** — the most common live failure, and a *silent* one. `automation create --triggerType` is **not validated/normalized**: a kebab value (`record-created`) is stored verbatim and the trigger silently won't fire (verified — no 422). `create-trigger`/`create-node --type` take the **kebab** form and **are** normalized to the camelCase stored value. So: `automation create --triggerType recordCreated`; `create-trigger --type record-created` (→ stored `recordModified`/`recordCreated`/…).
- **Create responses are sparse — validate via GET/list.** `automation create` returns just `{id}` (no `status`/`triggers`); `create-trigger`/`create-node` responses omit `type`/`source_data_source_id`/`modified_columns`/`field_mapping`/`data` even though they persist. Confirm with `get`/`list-triggers`/`list-nodes`/`get-node`.
- **`--sourceDataSourceId` on `automation create` is automation-level**, not the first trigger's — the trigger's own `source_data_source_id` stays null. Set a trigger's own source with `create-trigger --sourceDataSourceId`.
- **Internal nodes read back `type: "action"`** — the specific action is the auto-assigned `action_type_id`, not the kebab `--type`.
- **Nested-object casing splits**: `data-source-query` `data` uses camelCase (`filterKeyword`, `runPerRecord`); most other node `data` objects use snake_case (`custom_query_id`, `sender_type`). Match the table.
- **Webhook/emailhook name auto-creates a webhook** on create only; on update pass `--webhookId`.
- **`delete-node`/`delete-trigger` are type-independent** routes; create/update are typed. Deletes return 204 (CLI shows `{deleted:true,id}`).
- **`recurrence_run_at` must match `HH:mm`**; `recurrence_minutes` ∈ `{0,15,30,45}`; automation `status` is `1` or `2` (`0` is stored as `2`); numeric bounds as listed above — out-of-range → 422.
