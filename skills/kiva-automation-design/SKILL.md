---
name: kiva-automation-design
description: Design, build, validate, and test a KIVA automation (workflow) end-to-end using the `kiva automation` CLI commands. Use when the user wants to automate a process — fire actions when records are created/modified/deleted, on a schedule, from a webhook/email/webform, or on a button click — and chain action nodes (send email/notification, create/update records, request approval/input, HTTP request, query a data source, generate a document, run an AI prompt/agent, wait, or run a script when no built-in node fits). Covers picking the right trigger, choosing built-in nodes over `execute-script`, composing the action-node graph (conditions, field mappings, parent/child sequencing), gating any node — root or chained — on the trigger's incoming data (webhook body, webform answers, inbound email, app event, triggering record) via condition rules, `#FIELD=`/`#FORMULA=`/`#TEMPLATE=` value markers, `metadata.history[0]` and JSONata expressions, and proving it runs. Triggers on "create an automation", "when a record is created/updated do X", "send an email/notification automatically", "schedule a recurring job", "webhook/email trigger", "secure/sign a webhook", "webhook signature/Basic Auth", "only run if the webhook/payload/email has X", "condition on trigger data", "node condition", "approval workflow", "ask someone to approve", "who can approve", "wait for an answer", "approval request", "data input request", "build a workflow", "automation trigger", "action node", `kiva automation create`, `kiva automation create-trigger`, `kiva automation create-node`, or any KIVA automation/workflow design + validation + testing task.
---

# KIVA Automation Design

Build an automation with `kiva automation`, then **validate** its trigger/node graph and **test** that it actually fires. An automation = one **trigger** (the event) + an ordered graph of **action nodes** (what runs). This skill is the design workflow; the platform's conceptual catalog of every trigger and node type lives in the **kiva-platform** skill (`references/automation-and-workflows.md`), and the exhaustive CLI flags are available via `kiva automation … --help` (command index: **kiva-cli-app**). This skill ties them together and records the gotchas that only surface when you actually run the commands.

## Workflow

Follow in order. An automation that hasn't been validated and test-run is not done.

1. **Confirm app + auth.** Every automation belongs to an app.
   ```bash
   kiva auth who --json          # confirm session + tenant
   kiva apps list --json         # find the target appSlug / appId
   ```
   No session → stop and ask the user to run `kiva auth login`.

2. **Design before issuing commands.** Decide: the **trigger** (which event; which data source it watches), then the **action nodes** in order, each node's **type**, its **condition** (does it run?), and its **field mappings** (what data it writes/sends). Sketch the graph for the user and confirm. See [references/trigger-and-node-catalog.md](references/trigger-and-node-catalog.md) to choose types. Use built-in nodes for every step they can do; `execute-script` is the last resort (see [Built-in nodes first](#built-in-nodes-first)).

3. **Create the automation + its first trigger** (one atomic call — see [Create](#create-an-automation)). You **must** pass a `--triggerType`; the automation cannot exist without one.

4. **Add more triggers** only if the same actions should fire on multiple events (optional — see [Triggers](#triggers)).

5. **Add action nodes** in order. Simple scalar config goes via flags; all complex config (`data`, `field_mapping`, `condition`, …) goes via `--data`/`--from-file`. Sequence/branch with each node's `parent`. See [Action nodes](#action-nodes).

6. **Validate** the graph — re-read the automation, its triggers, and its nodes; confirm types, conditions, and mappings landed. See [Validate](#validate).

7. **Test** — trigger the automation for real (create/modify a record, hit the webhook, or run it manually) and confirm the actions happened; then clean up. See [Test](#test).

A full worked example (record-created → conditional notification + child-record creation) with validation and a run is in [references/workflow-examples.md](references/workflow-examples.md). Read it before your first build.

## Built-in nodes first

**Do not use `execute-script` for anything a built-in node can do.** Each script execution starts its own sandbox, and every `api.*` call in it is a separate authenticated HTTP request back to the KIVA API. A built-in node runs directly in the automation engine. It is also visible and editable in Studio, and its output fields are known to the next node.

For each step, take the first row that fits:

| The step needs to… | Use | Not a script that… |
|---|---|---|
| Insert a record | `create-record` + `dynamic_field_mapping` | calls `api.ds.create` |
| Update records, including the triggering one | `update-records` + `target_data_source_condition` | calls `api.ds.update` |
| Read or look up records | `data-source-query` | calls `api.ds.list` / `api.ds.get` |
| Join, count, sum, or group | `custom-query` | calls `api.query`, or loops and adds up in JS |
| Do something for each row found | a query node with `runPerRecord: true`, then the action as its child | loops over rows |
| Decide whether to run, or branch | `condition` on the node; siblings with complementary conditions | uses `if` / `return` |
| Calculate, format, or reshape a value | a `formula` mapping row (JSONata), in the node that writes it | only computes values |
| Send an email or notification, ask for approval or input | `send-email`, `send-notification`, `request-approval`, `request-input` | calls an API to send it |
| Call an external service | `external-action` if a connector action exists, else `http-request` | uses `fetch` with `allowNetwork` |
| Create a PDF, CSV, or Excel file; call an LLM; wait | `generate-document`; `ai-prompt` / `ai-agent`; `wait-for` | does it in JS |

Several built-in nodes in a chain are better than one script. "It's shorter as a script" is not a reason to use one.

A script is right only when no node, chain of nodes, condition, or JSONata formula can do the step: for example an algorithm that carries state across rows, parsing an unusual text format, or deleting records (there is no delete node; first ask whether a status or archive field set by `update-records` would do). Then keep the script to that one part, let built-in nodes do the reads and writes around it, and **tell the user why a script was needed**.

If you are changing an automation that already has a script node, check it against this table and suggest the built-in replacement. Ready-made replacements, with the limits to know about: [references/trigger-and-node-catalog.md](references/trigger-and-node-catalog.md#replacing-a-script-with-built-in-nodes).

## Command cheat-sheet

Selectors: `--appId | --appSlug` (one of), `--automationId`, `--triggerId`, `--nodeId`. Write commands take `--data '<json>'` or `--from-file ./x.json`; explicit flags merge **over** the JSON. Output: append `--json` (or `--format json`).

> ⚠️ **`automation` has no `slug`.** Automations are addressed only by `--automationId` (grab it from `automation list`/`create`). Enabled/disabled state is the numeric `status`: **1 = on, 2 = off**, not a boolean. Per-trigger and per-node on/off is the `active` boolean.

### Create an automation

```bash
kiva automation create --appSlug crm \
  --name "Notify on new deal" --triggerType recordCreated \
  --sourceDataSourceId <deals-data-source-id> --json
```

- `--name` and `--triggerType` are **required**. The create call inserts the automation **and** its first trigger in one shot. ⚠️ The **create response is minimal** (`{id}` — no `status`, no `triggers[]`). The trigger and `status:1` are there; **GET the automation to see them**.
- **`--triggerType` must be the camelCase value** (`recordCreated`, `recordModified`, `recordDeleted`, `recurrence`, `appEvent`, `webhook`, `emailhook`, `webform`, `buttonActivation`, `manualActivation`). ⚠️ **`automation create` does NOT validate or normalize `--triggerType`** — a wrong value like `record-created` is stored **verbatim** (no error) and the trigger silently won't fire. (Verified: kebab `record-created` was saved as `record-created`, not normalized.) The `--type` on `create-trigger`/`create-node` is the **kebab** form (`record-created`) and **is** normalized server-side to the camelCase stored value. So: camelCase for `--triggerType`, kebab for `--type` — and the danger with `--triggerType` is silent corruption, not a 422.
- `--sourceDataSourceId` on `create` sets the **automation-level** `source_data_source_id` (verified) — the first trigger's own `source_data_source_id` stays null. That's fine for record triggers (they use the automation source); to set a trigger's own source explicitly, add it with `create-trigger --sourceDataSourceId`. `--status` defaults to `1` (on); send `1` (on) or `2` (off). `0` is still accepted and stored as `2`; any other value (`3`, `"1"`, `true`, `null`, `1.5`) is refused with **422** and `status: status must be 1 (on) or 2 (off)`. Only `1` runs.

### Triggers

A trigger is created/updated **by type** (kebab-case `--type`); it is deleted type-independently.

```bash
kiva automation create-trigger --appSlug crm --automationId <id> \
  --type record-modified --sourceDataSourceId <ds-id> \
  --modifiedColumns "status,amount" --modifiedColumnsCondition any --json

kiva automation list-triggers --appSlug crm --automationId <id> --json   # derived from the automation
kiva automation delete-trigger --appSlug crm --automationId <id> --triggerId <tid> --json
```

Trigger `--type` (kebab): `record-created`, `record-modified`, `record-deleted`, `recurrence`, `app-event`, `webhook`, `emailhook`, `webform`, `button-activation`, `manual-activation`. Per-type flags (recurrence schedule, modified-columns, webhook name, …) are in [references/trigger-and-node-catalog.md](references/trigger-and-node-catalog.md). `list-triggers`/`get-trigger` are **derived client-side** from the automation read — there is no separate trigger GET endpoint.

### Action nodes

```bash
# scalar config via flags
kiva automation create-node --appSlug crm --automationId <id> \
  --type create-record --name "Create task" --targetDataSourceId <tasks-ds-id> --json

# complex config (mappings/data/condition) via --data
kiva automation create-node --appSlug crm --automationId <id> \
  --type send-notification --name "Ping owner" \
  --data '{"data":{"subject":"New deal","message":"{{name}} created"},"condition":{...}}' --json

kiva automation list-nodes  --appSlug crm --automationId <id> --json
kiva automation update-node --appSlug crm --automationId <id> --nodeId <nid> --type create-record --data '{...}' --json
kiva automation delete-node --appSlug crm --automationId <id> --nodeId <nid> --json
```

- Every node takes a `--name`. Node `--type` (kebab): `external-action`, `send-email`, `send-notification`, `create-record`, `update-records`, `request-approval`, `request-input`, `http-request`, `data-source-query`, `custom-query`, `generate-document`, `ai-prompt`, `ai-agent`, `execute-script`, `wait-for`.
- **Complex objects are never flattened into flags.** `data`, `field_mapping`, `dynamic_field_mapping`, `condition`, `input_template`, `target_data_source_condition` must be supplied through `--data`/`--from-file`. Per-type `data` shapes are in [references/trigger-and-node-catalog.md](references/trigger-and-node-catalog.md).
- **Sequencing/branching is by `parent`**, not array order: set a node's `parent` to the UUID of the node it runs after. Root nodes (no `parent`) run off the trigger. A node's `condition` object gates whether it runs. See [Conditions on trigger data](#conditions-on-trigger-data).

## Conditions on trigger data

Any node, root or chained, can be gated on what the trigger brought in: a webhook body, webform answers, an inbound email, an app event, or the triggering record. The full guide, with per-trigger payload shapes, is [references/conditions-and-trigger-data.md](references/conditions-and-trigger-data.md). Read it before writing a condition. The essentials:

- **Shape:** `"condition": {"combinator":"and","rules":[{field,operator,value},…],"expression":"<JSONata→boolean>"}` in `--data`. Rules and expression are ANDed. A bad shape, marker, or expression is refused on save with **400** + `details.path`.
- **Root node:** the trigger record *is* the input. Its top-level keys are the rule fields (`{"field":"status","operator":"=","value":"paid"}` on a webhook).
- **Chained node:** the top level is the **previous node's output**. The trigger record lives at **`metadata.history[0].record`**, and step *i*'s record at `metadata.history[i].record`.
- **Rule `field` is one top-level key, never a path.** `customer.tier` or `metadata.history[0].record.x` as a `field` reads a missing key, and the node is skipped (`condition_field_missing`). Reach nested or trigger values through:
  - **value markers**: `"value":"#FIELD=metadata.history[0].record.owner"`, `#FORMULA=<jsonata>`, `#TEMPLATE=<handlebars>`.
  - **`expression`**: `"expression":"$number(metadata.history[0].record.amount) >= 1000"`.
- **Root node that reads a data source** (record triggers, or a button/manual trigger with a source): rules are folded into the SQL read and `field` is a data-source field slug. Markers compiled from the trigger let the incoming value filter the rows (`email = #FIELD=customer_email`). Every other node evaluates in memory, with fewer operators. The same markers work in `update-records` `target_data_source_condition` and query `filters`.
- **Outcomes:** a false condition ends the execution `skipped`: no record log, no next steps. An un-evaluable one ends the job `invalid` (unsupported in-memory operator, failing marker, non-boolean expression, rules on a recurrence trigger). Neither is retried.

## Approvals and input requests

`request-approval` and `request-input` stop the flow until somebody answers. The full guide, with the payload, the rules for who can answer, a worked example and the test steps, is [references/approval-and-input-requests.md](references/approval-and-input-requests.md). Read it before you build either one. The essentials:

- **Design it with the user first:** who can answer, which fields they fill in, what happens on approval **and** on rejection, and where the answer is stored.
- **The first answer completes the request.** There is no "everybody must approve", deadline or reminder.
- **The child's input row is the answer**, not the record: `status`, `values.<slug>`, `comment`, `answered_by`, and `record_id` of the record that started the run.
- **Children of an approval also run after a rejection.** Give each one a condition on `status` (`approved` / `rejected`).
- **The answer is not saved to a record.** Add an `update-records` child that matches `id` `=` `#FIELD=record_id`.
- **Name people by field or rule** (`assign_to`, `assignees`) rather than by fixed user id. If nobody active is found, the step fails.

## Critical rules

- **`execute-script` is the last resort.** Record inserts and updates, reads, conditions, value formatting, and HTTP calls all have built-in nodes. See [Built-in nodes first](#built-in-nodes-first).
- **`update-records` updates at most 100 records per execution**, without an error when more match. For more, put a query node with `runPerRecord: true` before it and match on `id` ([recipe](references/trigger-and-node-catalog.md#update-many-records)).
- **Never update records without a condition unless the user approved it.** A node with a target but no rules in `target_data_source_condition` is refused with **400**. Fix it by adding a condition. If the user really wants every record updated, stop and ask first, then send `"match_all": true` ([what to ask](references/trigger-and-node-catalog.md#updating-without-a-condition)). Never add it just to get past the error.
- **`--triggerType` (on `automation create`) is camelCase** (`recordCreated`) and is **not validated** — a wrong value is stored verbatim and silently breaks the trigger (no 422). **`--type` (on `create-trigger`/`create-node`) is kebab-case** (`record-created`) and **is** normalized server-side. Don't cross them.
- **Create responses are minimal.** `automation create`, `create-trigger`, and `create-node` echo little more than `{id}` — `status`, `triggers[]`, node `type`/`target`/mappings come back null/empty in the *create* response but **are** persisted. Always **GET/list to validate**, never trust the create response's blanks.
- **An automation is born with its first trigger.** You cannot create a triggerless automation — `--triggerType` is required on `create`.
- **Nodes/triggers require an existing automation.** Every node/trigger op first asserts the automation exists (404 otherwise). Create the automation first.
- **Complex node config goes in `--data`/`--from-file`, never flags.** Flags only carry scalar ids/strings/bools.
- **Graph order is `parent`-linked**, not insertion order. Wire `parent` to control sequence and branches.
- **On a chained node, the trigger's data is `metadata.history[0].record`, not the top level.** A rule `field` can't hold a path, so reach trigger values with a `#FIELD=` marker or an `expression`. Before writing paths, check them against the node's `input-schema` (see the conditions reference).
- **Validation failures return HTTP 422** (`"Invalid data received for parameters"`), not 400. Service-layer rejections (e.g. external-action schema checks) return 400/404. (See the catalog for the external-action 400/404 rules.)
- **Unknown JSON keys are NOT rejected** (the API runs `whitelist:false`) — a mistyped `data` key passes validation and is silently ignored. Spell keys exactly (snake_case top-level; some nested `data` objects use camelCase — see catalog).
- **`status` is the integer `1` (on) or `2` (off), not a boolean** (anything else is a 422). Per-trigger/per-node enable is the `active` boolean.
- **`external-action` needs a real `action_type_id`** (a `core_action` of group `externalAction`); internal node types auto-assign their `action_type_id` from the kebab `--type`.
- **`agent tasks`/`recurring-tasks` ≠ automations.** Scheduling recurring *work* is the `recurrence` trigger here; the `kiva agent tasks` group is unrelated (and currently non-functional).
- **Validate then test, every time.** Re-read the graph and fire the trigger once. Delete throwaway records/automations you create.

## Shared automations

An automation an account lists may be **shared by another account**: the product's own, or the development account that publishes the app. It is read-only there (writes answer 403), and the account can pause it for itself or copy it to customize. Details, endpoints and how to share one: [references/shared-automations.md](references/shared-automations.md).

## Validate

After authoring, confirm the graph is exactly what you intended:

1. `kiva automation get --appSlug <app> --automationId <id> --json` — confirm `name`, `status`, `source_data_source_id`, and the embedded `triggers[]`.
2. `kiva automation list-triggers --appSlug <app> --automationId <id> --json` — confirm each trigger's `type`, watched data source, and per-type config (`recurrence_*`, `modified_columns`, …).
3. `kiva automation list-nodes --appSlug <app> --automationId <id> --json` — confirm every node's `name`, `parent` (sequence), `condition`, `data`, and `field_mapping`. ⚠️ Every internal node's `type` reads back as `"action"` (the generic node type) — the specific action identity is the auto-assigned `action_type_id`, not the kebab `--type` you passed. Use `get-node` to confirm `data`/`field_mapping`/`target_data_source_id` landed (the create response omits them).
4. If the graph has a request node, confirm that it names who can answer, that its `input_data_source_id` is set when it asks for `fields`, and that every child of a `request-approval` has a condition on `status` ([guide](references/approval-and-input-requests.md)).
5. If the graph has an `execute-script` node, confirm that no built-in node can do its work ([Built-in nodes first](#built-in-nodes-first)).

Detailed "what correct looks like" checklist is in [references/workflow-examples.md](references/workflow-examples.md#validation-checklist).

## Test

Prove it fires:

1. **Record/button/manual triggers:** create or modify a record in the watched data source (`kiva ds create … `) so the trigger condition matches, then read back the side effects (the created/updated record, a notification, etc.).
2. **Recurrence:** confirm the schedule fields; for an immediate check, also attach a `manual-activation` trigger and run it, or lower the interval temporarily.
3. **Webhook/emailhook/webform:** confirm the auto-created `tenant_webhook`/webform binding exists, then post to it. If a node has a condition on the payload, post one matching and one non-matching payload, and confirm only the first one produced side effects. A webhook with Basic Auth or signed deliveries refuses a plain post (`401`/`403`): send the credentials or a valid signature, as shown in [references/securing-inbound-webhooks.md](references/securing-inbound-webhooks.md#testing-a-protected-webhook).
4. **Approval and input requests:** the run waits until you answer. Put yourself among the people asked, answer once with approve and once with reject, and confirm that only the matching branch ran ([how](references/approval-and-input-requests.md#test-it)).
5. **Clean up:** answer open test requests, delete throwaway records, then `kiva automation delete --appSlug <app> --automationId <id>` for any test automation.

Full test playbook is in [references/workflow-examples.md](references/workflow-examples.md#test-playbook).

## References

- **[references/trigger-and-node-catalog.md](references/trigger-and-node-catalog.md)** — Every trigger type and action-node type: when to use it, its scalar flags, and its `data`/mapping shape (with key casing). Plus the validation/casing gotchas per type.
- **[references/conditions-and-trigger-data.md](references/conditions-and-trigger-data.md)**: node conditions and trigger data. Covers the context a node evaluates against (`metadata.history[0]` = trigger), each trigger type's payload shape, query vs memory mode, rule fields vs `#FIELD=`/`#FORMULA=`/`#TEMPLATE=` markers vs JSONata `expression`, in-memory operator limits, `skipped`/`invalid` outcomes, and how to inspect a node's `input-schema`.
- **[references/approval-and-input-requests.md](references/approval-and-input-requests.md)**: `request-approval` and `request-input`. Covers the payload, who can answer and the `assignees` rules (also used by `send-email` and `send-notification`), what the next node receives, several approvals, limits, testing, and the endpoints to show and answer requests in your own app.
- **[references/securing-inbound-webhooks.md](references/securing-inbound-webhooks.md)**: protecting the webhook a `webhook` trigger listens on: Basic Auth, signed deliveries (`standard-webhooks`, `hmac-hex`, `hmac-base64`, `stripe`, `slack`), write-only and once-shown credentials, replay limits, and how to send a test post that passes them.
- **[references/shared-automations.md](references/shared-automations.md)**: automations that run in other accounts: `read_only`, pause, copy, sharing from the product's own or a development account, and the credential rule.
- **[references/workflow-examples.md](references/workflow-examples.md)**: end-to-end worked automations (record trigger + conditional multi-node graph; webhook payload gating root and chained nodes), the validation checklist, and the run/test playbook.
- **kiva-platform** → `references/automation-and-workflows.md` — the conceptual catalog (what each trigger/node *means*). **kiva-cli-app** — CLI command index; `kiva automation … --help` for exhaustive flags. For `data-source-query`/`custom-query` node payloads and field mappings, see **kiva-api-dev** → `references/data-source-query-guide.md` and `references/formula-design-guide-llm.md`. For replacing scripts with built-in nodes, see [references/trigger-and-node-catalog.md](references/trigger-and-node-catalog.md#replacing-a-script-with-built-in-nodes). When a script is really needed, its in-sandbox SDK (`api.query` DSQL + `api.ds.*` CRUD, injected `record`/`data`) is in [references/trigger-and-node-catalog.md](references/trigger-and-node-catalog.md#execute-script-in-sandbox-sdk); for `api.query` DSQL syntax see the **kiva-dsql-query-design** skill.
