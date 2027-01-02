# Workflow Examples

A complete design → build → validate → test walkthrough for an automation, then reusable checklists. Commands assume an active session and target the `crm` app. Append `--json` to capture IDs.

## Table of Contents

1. [Worked example: notify + create-task on a new deal](#worked-example-notify--create-task-on-a-new-deal)
2. [Worked example: webhook payload gates root and chained nodes](#worked-example-webhook-payload-gates-root-and-chained-nodes)
3. [Validation checklist](#validation-checklist)
4. [Test playbook](#test-playbook)

An approval from request to write-back is a worked example of its own: [approval-and-input-requests.md](approval-and-input-requests.md#worked-example-approve-a-discount).

## Worked example: notify + create-task on a new deal

Goal: when a `Deal` record is created with `amount > 10000`, (a) notify the record owner and (b) create a follow-up `Task` linked to the deal.

### 1. Resolve the app and the data sources

```bash
kiva apps list --json                                   # → appSlug "crm"
kiva studio list-data-sources --appSlug crm --json      # → deals + tasks data source IDs
```

Capture `DEALS_DS_ID` and `TASKS_DS_ID`.

### 2. Create the automation + its record-created trigger

The create call makes the automation **and** its first trigger atomically. `--triggerType` is **camelCase**.

```bash
kiva automation create --appSlug crm \
  --name "New big deal → notify + task" \
  --triggerType recordCreated --sourceDataSourceId DEALS_DS_ID --json
# → capture data.id as AUTO_ID (there is no slug)
```

### 3. Add the notification node (root, conditional)

Complex config (`data`, `condition`) goes through `--data`; the condition only fires for big deals.

```bash
kiva automation create-node --appSlug crm --automationId AUTO_ID \
  --type send-notification --name "Notify owner" \
  --data '{
    "data": { "subject": "New big deal", "message": "{{name}} worth {{amount}} was created" },
    "condition": { "rules": [ { "field": "amount", "operator": ">", "value": 10000 } ] }
  }' --json
# → capture data.id as NOTIFY_NODE_ID
```

### 4. Add the create-task node, sequenced after the notification

`--targetDataSourceId` is a scalar flag. The mapping goes in `--data` as `dynamic_field_mapping` **rows**. `parent` chains this node after the notification node.

```bash
kiva automation create-node --appSlug crm --automationId AUTO_ID \
  --type create-record --name "Create follow-up task" \
  --targetDataSourceId TASKS_DS_ID \
  --data '{
    "parent": "NOTIFY_NODE_ID",
    "dynamic_field_mapping": [
      { "parameter_name": "name", "mapping_type": "formula",
        "formula": "\"Follow up on \" & metadata.history[0].record.name" },
      { "parameter_name": "deal", "mapping_type": "formula",
        "formula": "metadata.history[0].record.id" }
    ]
  }' --json
```

> ⚠️ This node is **chained**, so its top-level input is the **notification node's output**, not the deal. A bare `name` or `{{id}}` here would read the notification. The triggering deal is `metadata.history[0].record`. See [conditions-and-trigger-data.md](conditions-and-trigger-data.md#what-a-node-can-read-its-context).
>
> `dynamic_field_mapping` is an **array** of `{parameter_name, mapping_type: "static"|"field"|"formula", static_value | mapped_field | formula}` rows. The server compiles them into the node's runtime input transformer; `formula` is JSONata over the node context. An object instead of an array is rejected with 422. `field_mapping` is stored editor metadata only and does not write anything at run time.
>
> The task node has no condition of its own. It still runs only for big deals, because a skipped notification queues no next steps.

### 5. (Optional) a second trigger

If the same actions should also fire on manual run, add a `manual-activation` trigger (kebab `--type`):

```bash
kiva automation create-trigger --appSlug crm --automationId AUTO_ID \
  --type manual-activation --sourceDataSourceId DEALS_DS_ID --json
```

Now validate, then test.

## Worked example: webhook payload gates root and chained nodes

Goal: an external shop posts order events to a webhook. Store an `Order` only for `paid` events. Then, only when the **webhook's** `amount` is ≥ 1000, create a review task linked to the stored order. This exercises trigger data in a root condition (rule field), in a chained condition (`expression` over `metadata.history[0]`), and in a chained mapping. Background: [conditions-and-trigger-data.md](conditions-and-trigger-data.md).

### 1. Automation + webhook trigger

```bash
# existing webhook: bind it on create
kiva automation create --appSlug shop --name "Paid orders from webhook" \
  --triggerType webhook --triggerWebhookId <webhook-id> --json      # → AUTO_ID

# no webhook yet: `create` cannot name one, so add a named trigger and drop the unbound first one
kiva automation create --appSlug shop --name "Paid orders from webhook" --triggerType webhook --json
kiva automation list-triggers --appSlug shop --automationId AUTO_ID --json        # → FIRST_TRIGGER_ID
kiva automation create-trigger --appSlug shop --automationId AUTO_ID \
  --type webhook --webhookName "shop-orders" --json                 # auto-creates the tenant_webhook
kiva automation delete-trigger --appSlug shop --automationId AUTO_ID --triggerId FIRST_TRIGGER_ID --json
```

The payload the shop sends (JSON; no top-level `data` key, which would replace the record with `body.data`):

```json
{ "event": "order.paid", "status": "paid", "order_id": "SO-1042", "amount": "1500.00",
  "customer": { "email": "ana@example.com", "tier": "gold" } }
```

### 2. Root node: gate on a top-level payload key

A webhook root has no data source, so its condition runs **in memory** against the body. `status` is a top-level key, so a plain rule works:

```bash
kiva automation create-node --appSlug shop --automationId AUTO_ID \
  --type create-record --name "Store paid order" --targetDataSourceId ORDERS_DS_ID \
  --data '{
    "condition": { "combinator": "and", "rules": [
      { "field": "status", "operator": "=", "value": "paid" } ] },
    "dynamic_field_mapping": [
      { "parameter_name": "order_no",       "mapping_type": "formula", "formula": "order_id" },
      { "parameter_name": "total",          "mapping_type": "formula", "formula": "$number(amount)" },
      { "parameter_name": "customer_email", "mapping_type": "formula", "formula": "customer.email" }
    ]
  }' --json                                             # → ROOT_ID
```

> Gating on `customer.tier` with a rule would **not** work: `field` is a single key, not a path, so the execution would be skipped with `condition_field_missing`. Use `"expression": "customer.tier = 'gold'"` instead.

### 3. Chained node: gate on the trigger, map from the trigger

This node's top-level input is the **created order record**. The webhook body is `metadata.history[0].record`:

```bash
kiva automation create-node --appSlug shop --automationId AUTO_ID \
  --type create-record --name "Review big order" --targetDataSourceId TASKS_DS_ID \
  --data '{
    "parent": "ROOT_ID",
    "condition": { "combinator": "and", "rules": [],
      "expression": "$number(metadata.history[0].record.amount) >= 1000" },
    "dynamic_field_mapping": [
      { "parameter_name": "name",  "mapping_type": "formula",
        "formula": "\"Review \" & metadata.history[0].record.order_id" },
      { "parameter_name": "order", "mapping_type": "formula", "formula": "id" }
    ]
  }' --json
```

`id` here is the created order's id, the top-level row. `$number(...)` is required because the shop sends `amount` as text, and JSONata comparisons are typed. A rule (`{"field":"total","operator":">=","value":1000}`) would also work here, since `total` is a top-level key of the created record. Rules coerce numeric text themselves.

### 4. Inspect, then test

```bash
# what can each node address? (x-trigger = the webhook payload, inferred from recent deliveries)
kiva curl "/v1/dev/apps/<appId>/automations/AUTO_ID/nodes/<nodeId>/input-schema" --format json
```

Post three payloads to the webhook URL and check the results. If the webhook has Basic Auth or signed deliveries, each post must carry them: see [securing-inbound-webhooks.md](securing-inbound-webhooks.md#testing-a-protected-webhook).

| Payload | Expect |
|---|---|
| `status: "paid"`, `amount: "1500.00"` | order stored **and** review task created, linked to it |
| `status: "paid"`, `amount: "200"` | order stored, **no** task (chained condition false) |
| `status: "pending"` | **nothing** stored (root skipped, so the chain stops) |

Then delete the test orders and tasks, and the automation if it was a throwaway.

## Validation checklist

Run these reads and check each box.

- [ ] **Automation shape:** `kiva automation get --appSlug crm --automationId AUTO_ID --json`
  → `name` correct; `status` = 1 (enabled); `source_data_source_id` resolves to Deals; `triggers[]` contains the recordCreated trigger.
- [ ] **Triggers:** `kiva automation list-triggers --appSlug crm --automationId AUTO_ID --json`
  → each trigger's `type` is the expected camelCase value (`recordCreated`, `manualActivation`); watched data source correct; per-type config (e.g. `modified_columns`) present where applicable.
- [ ] **Nodes & sequence:** `kiva automation list-nodes --appSlug crm --automationId AUTO_ID --json`
  → every node present with the right `type`; the create-task node's `parent` = the notify node's id (correct order); each `condition` and `dynamic_field_mapping` landed as written.
- [ ] **Paths resolve in the right context:** on chained nodes, every reference to trigger data goes through `metadata.history[0].record` (in a marker, an `expression`, or a mapping formula), and no rule `field` holds a dotted path. When in doubt, compare against the node's `input-schema`.
- [ ] **Updates are limited:** every `update-records` node has rules in `target_data_source_condition`. One with `match_all: true` instead was approved by the user, in this conversation or in the editor.
- [ ] **Requests are complete:** every `request-approval`/`request-input` node names who can answer, and the children of an approval have a condition on `status` ([guide](approval-and-input-requests.md)).
- [ ] **No needless script:** no `execute-script` node does work a built-in node can do ([replacements](trigger-and-node-catalog.md#replacing-a-script-with-built-in-nodes)). For any script that remains, you can say why.
- [ ] **No silent drops:** the `data`/mapping you sent reads back intact. (Unknown keys are silently ignored under `whitelist:false`, so a missing key means a typo — re-check casing against the catalog.)

If any box fails, fix with `update-node` / `update-trigger` and re-read.

## Test playbook

Prove it fires, then clean up everything you created.

1. **Fire the trigger** — create a qualifying record:
   ```bash
   kiva ds create crm deals --data '{"name":"Globex Expansion","amount":25000}' --json
   # → capture data.id as DEAL_ID
   ```

2. **Confirm the side effects:**
   - The follow-up task exists and links back:
     ```bash
     kiva ds list crm tasks --columns "name, deal" --expand relation \
       --filters '{"rules":[{"field":"name","operator":"=","value":"Follow up on Globex Expansion"}]}' --json
     ```
   - The notification was produced (check the owner's notifications, or the automation run/job log if exposed).

3. **Test the condition boundary** — create a record that should NOT fire (`amount` below threshold) and confirm no task/notification appears:
   ```bash
   kiva ds create crm deals --data '{"name":"Tiny deal","amount":500}' --json
   # → expect NO follow-up task created
   ```

4. **Manual run** (if you added the manual trigger) — trigger it from the record view / API and confirm the same actions run.

5. **Clean up:**
   ```bash
   kiva ds delete crm deals DEAL_ID
   kiva ds delete crm tasks <task-id>          # any tasks the automation created
   kiva automation delete --appSlug crm --automationId AUTO_ID --json
   ```

Report to the user: which trigger fired, which nodes ran (and in what order), how the condition gated execution, and confirmation that test records and the throwaway automation were removed.

## Notes on what is and isn't enforced

- **DTO validation → 422** (not 400). Out-of-range numbers, bad enum values, missing `name`/`trigger_type` are caught here.
- **`external-action` → service-layer 400/404**: an `action_type_id` that isn't a `core_action` → 404; one whose group isn't `externalAction` → 400; a `data` object that fails the action's `input_json_schema` → 400.
- **`whitelist:false`**: extra JSON keys are accepted and ignored — never assume a key "worked" because the call succeeded; read the node back.
- **Recurrence won't fire instantly** in a test — verify the schedule fields and, if you need an immediate run, use a `manual-activation` trigger instead of waiting.
