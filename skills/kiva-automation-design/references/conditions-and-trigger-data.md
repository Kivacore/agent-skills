# Node Conditions & Trigger Data

How to gate an action node on the data its trigger brought in: a webhook body, a webform submission, an inbound email, an app event, or the triggering record. Every node, root or chained, can carry a `condition`, and that condition can read the trigger's values. Read this before writing any `condition`, `target_data_source_condition`, or query `filters` that depends on what the trigger received.

## Table of Contents

1. [Condition shape](#condition-shape)
2. [What a node can read (its context)](#what-a-node-can-read-its-context)
3. [What the trigger record holds, per trigger type](#what-the-trigger-record-holds-per-trigger-type)
4. [Where the condition is evaluated: query mode vs memory mode](#where-the-condition-is-evaluated-query-mode-vs-memory-mode)
5. [Three ways to use trigger data in a condition](#three-ways-to-use-trigger-data-in-a-condition)
6. [The same markers in target conditions and query filters (and trigger data in mappings)](#the-same-markers-in-target-conditions-and-query-filters)
7. [Memory-mode rules and gotchas](#memory-mode-rules-and-gotchas)
8. [Recipes](#recipes)
9. [Inspect and test](#inspect-and-test)

## Condition shape

A node's `condition` goes in `--data` on `create-node`/`update-node` (top-level key `condition`, singular):

```json
{
  "condition": {
    "combinator": "and",
    "rules": [
      { "field": "status", "operator": "=", "value": "paid" },
      { "combinator": "or", "rules": [
        { "field": "amount", "operator": ">", "value": 1000 },
        { "field": "priority", "operator": "=", "value": "high" }
      ] }
    ],
    "expression": "$exists(customer.email)"
  }
}
```

- `rules`: field/operator/value rules and nested `{combinator, rules}` groups. This is the same shape as `ds list --filters`. Always set `combinator` (`and` | `or`).
- `expression` (optional): a JSONata expression that must return `true` or `false`. It is ANDed **after** the rules and only runs if the rules hold.
- Omit `condition`, or pass `null`, to always run. A blank `expression` (`""`) counts as no expression.
- **Checked on save.** The API rejects a malformed shape, a marker that doesn't parse, or an expression with a JSONata syntax error. You get **HTTP 400** with `details.path` (e.g. `condition.rules[1]`), not 422. Operators are **not** checked on save. An operator that can't be evaluated where the node sits only fails at run time (the job ends `invalid`).

## What a node can read (its context)

Every template, transformer, condition marker, and expression of a node is evaluated against one object:

```
{
  ...input row,                      // root node: the trigger record · chained node: the previous node's output
  action:   { ...node static options },
  metadata: {
    index,                           // step number (0 at the root)
    history: [                       // every step that already ran, oldest first
      { record, oldRecord, triggerType, dataSourceId, userId, tenantId, ... },   // [0] = the TRIGGER payload
      { record, ... },                                                           // [1] = step 1's payload
      ...
    ],
    user:         { ...the user the automation runs as },
    organization: { id, no }
  }
}
```

The key fact: **the trigger payload never goes away.**

- On a **root node** (no `parent`), the trigger record *is* the input row. Its keys sit at the top level, so `status` means the trigger's `status`. `metadata.history` is empty there.
- On a **chained node**, the top level holds the **previous node's output**, one row per execution. The trigger record is at **`metadata.history[0].record`**, and step *i*'s record is at `metadata.history[i].record`. On a record-modified trigger, `metadata.history[0].oldRecord` holds the row as it was before the change.

After a `request-approval` or `request-input` node, the previous node's output is the **answer** (`status`, `values`, `answered_by`, `record_id`, …), not the record: see [approval-and-input-requests.md](approval-and-input-requests.md).

So on a chained node, `status` means the previous node's output field. To mean the trigger's `status`, write `metadata.history[0].record.status`.

## What the trigger record holds, per trigger type

| Trigger | The trigger record (root input row / `history[0].record`) |
|---|---|
| `recordCreated` / `recordModified` | The triggering record, read from the data source, keyed by **field slug**. |
| `recordDeleted` | The deleted (OLD) row, projected onto field slugs. The row no longer exists, so conditions run in memory. |
| `webhook` | The parsed request body. JSON keys sit at the top level, plus a `headers` object holding the request headers minus hidden/signature headers. Form-encoded bodies give **string** values. ⚠️ If the body has a top-level `data` key, the record is **`body.data` only** (kept for backward compatibility), so siblings of `data` and `headers` are dropped. A JSON **array** body runs the root node **once per element**. A trigger-level `data.transformer` (JSONata) runs first and reshapes the body. |
| `webform` | The submitted answers, keyed by the form's field keys/slugs. |
| `emailhook` | Exactly these 9 keys: `to`, `cc`, `bcc`, `bodyHtml`, `bodyText`, `fromName`, `fromEmail`, `messageId`, `subject`. There are no headers and no attachments. `fromEmail` is never null. |
| `appEvent` | The provider event's mapped fields (by slug), with the raw event under `payload`. |
| `buttonActivation` / `manualActivation` | With a data source: the targeted record(s), read from it. Without one: `{}`, or the first node's input-transformer output. |
| `recurrence` | `{}`. There is no record. **Rules are refused** (job `invalid`), so use an `expression` only, over `metadata`. |

Not sure of a key or its nesting? Ask the server: see [Inspect and test](#inspect-and-test). The node's `input-schema` returns the exact payload shape as `x-trigger`.

## Where the condition is evaluated: query mode vs memory mode

The engine picks one of two modes per node. The mode decides what a rule's `field` refers to and when markers are compiled.

| Node | Mode | A rule's `field` is… | Markers in `value` are compiled against… |
|---|---|---|---|
| **Root node whose run reads a data source**: record created/modified, button/manual with a data source, or a root node that has its own source data source | **query**: rules are folded into the SQL read, so rows they reject are never read. The `expression` still runs in memory, per row. | a **field slug of the data source being read** | the **trigger context**, once per job (on a record trigger, the triggering record by slug) |
| **Root node under a sourceless trigger**: webhook, webform, emailhook, app event, button without a data source. Also `recordDeleted`. | **memory** | a **top-level key of the trigger record** | that execution's own context |
| **Chained node** (has a `parent`) | **memory** | a **top-level key of the previous node's output** | that execution's own context, with `metadata.history[0]` = trigger |

Two consequences:

- In **query mode**, a marker lets the trigger's value **filter the rows being read**. Example: a webhook-triggered root node that reads `customers` with rule `email = #FIELD=customer_email` reads only the customer the webhook named.
- Hook triggers (webhook, webform, emailhook, app event) are queued **without** a data source. A `--sourceDataSourceId` on such a *trigger* never reaches the engine. Only the root node's own source data source makes it read rows (query mode).

## Three ways to use trigger data in a condition

### A. The rule's `field` names a trigger key (root node, memory mode)

The simplest form. On a root node under a webhook, webform, or emailhook, the trigger's keys are the top-level fields:

```json
{ "condition": { "combinator": "and", "rules": [
  { "field": "event", "operator": "=", "value": "order.paid" },
  { "field": "amount", "operator": ">=", "value": 1000 }
] } }
```

⚠️ **`field` is a single top-level key, never a path.** `{"field": "customer.tier"}` looks up a key literally named `customer.tier`. The key is missing, so the rule is false and the execution is skipped with reason `condition_field_missing`. For nested values, use **C** (`expression`), or flatten the payload with the webhook trigger's `data.transformer`. The same limit applies on chained nodes: `field` only reaches the previous node's output, never `metadata.history…`.

### B. Value markers: put a trigger value on the right-hand side

A rule's `value` string can be a **marker**. The marker is compiled against the node's context before the comparison. It must be the **whole** value, starting with the prefix:

| Marker | Value is… | Example |
|---|---|---|
| `#FIELD=<path>` | a JSONata path into the context | `#FIELD=customer_email`, `#FIELD=metadata.history[0].record.owner` |
| `#FORMULA=<jsonata>` | any JSONata expression | `#FORMULA=$number(amount) * 0.9`, `#FORMULA=$uppercase(code)` |
| `#TEMPLATE=<handlebars>` | a Handlebars template (not HTML-escaped) | `#TEMPLATE={{order.prefix}}-{{order.no}}` |

Use markers to compare **something else** against a trigger value:

- **Root, query mode:** filter the source rows by a trigger value. `{"field":"email","operator":"=","value":"#FIELD=customer_email"}`.
- **Chained, memory mode:** compare the previous step's output with the trigger. `{"field":"assignee","operator":"=","value":"#FIELD=metadata.history[0].record.owner"}` runs only where the row's `assignee` equals the triggering record's `owner`.

Markers are parsed on save (400 if invalid). A marker that fails on the actual data, such as `$number("abc")`, ends the job `invalid`. JSONata paths with non-identifier keys need backticks: ``#FIELD=`order-no` ``.

### C. `expression`: any path, any logic (JSONata → boolean)

Use `expression` when you need a **nested** trigger value, a trigger value on a **chained** node compared with a constant, cross-step logic, or a recurrence trigger:

```json
{ "condition": {
  "combinator": "and", "rules": [],
  "expression": "metadata.history[0].record.priority = 'high' and $number(metadata.history[0].record.amount) > 1000"
} }
```

```json
{ "condition": { "combinator": "and", "rules": [],
  "expression": "customer.tier in ['gold','platinum'] and $contains($lowercase(subject), 'urgent')" } }
```

- The result must be a boolean. A non-boolean result (string, number, `undefined` from a missing path) ends the job `invalid`. Guard optional paths: `$exists(customer.tier) and customer.tier = 'gold'`.
- JSONata comparisons are typed: `"1500" > 1000` is not a number comparison. Wrap webhook/form text in `$number(...)`, and compare booleans to `true`/`false` or text spellings explicitly. Rules (**A**) coerce for you; expressions don't.
- The expression is never folded into SQL. In query mode it runs in memory on each row the rules let through.

**Which to pick:** top-level trigger key vs constant on a root node → **A**. "Rows/outputs that match a trigger value" → **B**. Nested values, chained-node trigger checks, OR-logic across steps, or recurrence → **C**. A and C can be combined in one condition (they are ANDed).

## The same markers in target conditions and query filters

The `#FIELD=` / `#FORMULA=` / `#TEMPLATE=` markers also work in:

- **`update-records` → `target_data_source_condition`**: choose which rows to update by a trigger value, e.g. `{"combinator":"and","rules":[{"field":"order_no","operator":"=","value":"#FIELD=order_id"}]}`.
- **`data-source-query` / `custom-query` → `data.filters`**: query by a trigger value.

Trigger data can also be **written** by a connected action, not only tested: a `dynamic_field_mapping` row with `"mapping_type":"formula"` is JSONata evaluated against the same context. On a chained node, `{"parameter_name":"deal","mapping_type":"formula","formula":"metadata.history[0].record.id"}` links the new record to the triggering one. (`dynamic_field_mapping` is what the runtime executes. `field_mapping` is stored editor metadata and does nothing at run time.)

Markers in target conditions and filters are compiled against the node's **raw context** (input row + `action` + `metadata`), not the input-transformer output. The trigger record and `metadata.history` stay reachable even when the node has an input transformer. Saving does not catch a marker path that resolves to nothing; the read or update can simply come back empty with `success: true`. If a filtered query or update comes back empty, check the marker path first.

## Memory-mode rules and gotchas

Memory mode (chained nodes, sourceless roots, recordDeleted) mirrors SQL semantics but supports fewer operators:

- **Operators:** `=`, `!=`, `<>`, `>`, `>=`, `<`, `<=`, `like`, `not like`, `starts with`, `ends with`, `empty`, `not empty`, `true`, `false`, `active_user`. Also `in` / `not in` with a **list** value, and the aliases `eq`, `neq`, `ne`, `gt`, `gte`, `lt`, `lte`. **Any other operator** (`between`, `contains`, date-range operators, …) ends the job `invalid`. Use an `expression` instead. Query mode accepts every filter operator.
- **Refused in memory:** `rel_<relation>.<field>` fields (they need a join), `valueField` (column-to-column), and `FOLLOWER`/`APPROVAL` filter types.
- **Coercion (as SQL does):** numeric text compares as a number (`"1500" > 1000` holds). Text booleans read with Postgres spellings (`true`/`t`/`yes`/`y`/`on`/`1` and `false`/`f`/`no`/`n`/`off`/`0`, any case); other text matches neither `true` nor `false`. `like`, `starts with`, and `ends with` ignore case. Dates compare by calendar day.
- **Missing or NULL:** a positive operator is false and a negated operator (`!=`, `not like`, `not in`) is true. An empty string is a value (`'' != ''` is false), but `empty` matches it.
- **Missing key → `condition_field_missing`.** When a rule is false only because its `field` is absent from the input, the skip carries `reason: "condition_field_missing"` and the `field` name. This is usually a typo or a path written as a key (see **A**).
- **Job outcomes:** `skipped` means the condition held for no execution. `invalid` means the condition could not be evaluated (bad operator, failing marker, non-boolean expression, recurrence with rules). **Neither is retried.** A skipped execution writes no record log and queues no next steps, so the branch stops there.
- **Branching:** give two nodes the same `parent` with complementary conditions, e.g. `amount >= 1000` vs `amount < 1000`. Each next step is queued and judges its own condition against its own input.

## Recipes

**Webhook → create a record only for paid orders, then notify only for big ones:**

```bash
# root: memory mode, trigger keys are the fields
kiva automation create-node --appSlug shop --automationId AUTO_ID \
  --type create-record --name "Store paid order" --targetDataSourceId ORDERS_DS_ID \
  --data '{
    "condition": { "combinator": "and", "rules": [
      { "field": "status", "operator": "=", "value": "paid" } ] },
    "dynamic_field_mapping": [
      { "parameter_name": "order_no", "mapping_type": "formula", "formula": "order_id" },
      { "parameter_name": "total",    "mapping_type": "formula", "formula": "$number(amount)" }
    ]
  }' --json                                             # → ROOT_ID

# chained: top level = the created order record; the webhook body is metadata.history[0].record
kiva automation create-node --appSlug shop --automationId AUTO_ID \
  --type send-notification --name "Alert on big order" \
  --data '{
    "parent": "ROOT_ID",
    "condition": { "combinator": "and", "rules": [],
      "expression": "$number(metadata.history[0].record.amount) >= 1000" },
    "data": { "subject": "Big order", "message": "Order {{order_no}} paid" }
  }' --json
```

> The notification's `data.subject`/`data.message` are rendered against the node's **row only**, here the created order. `metadata` is not available in them. To show a trigger value in the message, write it onto the record in the root node's mapping, or carry it through a step's output.

**Webhook → update the existing record the payload names:**

```json
{ "target_data_source_condition": { "combinator": "and", "rules": [
    { "field": "external_id", "operator": "=", "value": "#FIELD=id" } ] },
  "dynamic_field_mapping": [
    { "parameter_name": "status", "mapping_type": "formula", "formula": "status" } ] }
```

**Record modified → chained step only when the trigger's owner is the row's assignee:**

```json
{ "condition": { "combinator": "and", "rules": [
    { "field": "assignee", "operator": "=", "value": "#FIELD=metadata.history[0].record.owner" } ] } }
```

**Emailhook → handle only mail from one domain with "invoice" in the subject:**

```json
{ "condition": { "combinator": "and", "rules": [
    { "field": "fromEmail", "operator": "ends with", "value": "@acme.com" },
    { "field": "subject", "operator": "like", "value": "invoice" } ] } }
```

**Recurrence → run only on weekdays** (no record, so expression only; `$millis()` is UTC):

```json
{ "condition": { "combinator": "and", "rules": [],
    "expression": "$fromMillis($millis(), '[F1]') in ['1','2','3','4','5']" } }
```

> Handlebars reads array indexes as `history.[0]`, while JSONata markers and expressions use `history[0]`.

## Inspect and test

1. **See the exact context before writing paths.** The node's input schema describes everything the node can address: the root spread, `metadata.history[…]`, and the trigger payload (`x-trigger`, with its `source`):
   ```bash
   kiva curl "/v1/dev/apps/<appId>/automations/<automationId>/nodes/<nodeId>/input-schema" --format json
   # several triggers? add ?triggerId=<tid>
   ```
   `unknownPaths` lists branches the server cannot derive. For a webhook, the schema is inferred from **recent deliveries**, so send one sample payload first. Check that every `field`, marker path, and expression path exists there.
2. **Read the node back** (`get-node`) and confirm `condition` landed exactly as sent. Unknown keys are silently ignored, e.g. `conditions` instead of `condition`, or `expr` instead of `expression`.
3. **Fire the trigger with a matching payload** and confirm the side effect happened.
4. **Fire it with a non-matching payload** and confirm nothing happened. For a chained node, also confirm the root still ran.
5. **Fire it with the key missing** to see how the condition behaves when a sender omits it. This catches path-vs-key mistakes, which show up as `condition_field_missing`.
6. Clean up the test records and any throwaway automation.
