# Approval & Input Requests

`request-approval` asks people to approve or reject something. `request-input` asks them to fill in fields. Both **stop the flow** until one of the people asked answers, and then hand the answer to the next node. Read this before you build either one.

## Table of Contents

1. [How it behaves](#how-it-behaves)
2. [The node](#the-node)
3. [Who can answer](#who-can-answer)
4. [What the next node receives](#what-the-next-node-receives)
5. [Worked example: approve a discount](#worked-example-approve-a-discount)
6. [Several approvals](#several-approvals)
7. [Limits and gotchas](#limits-and-gotchas)
8. [Test it](#test-it)
9. [Show and answer requests in your own app](#show-and-answer-requests-in-your-own-app)

## How it behaves

1. The node runs and creates **one request per input row**. Everybody asked gets a notification (in-app and push) that opens the request.
2. The run waits, and the run history shows it as `running`. There is no time limit.
3. **The first answer completes the request**, whoever of the people asked gives it. A second answer is refused (`409`).
4. The child nodes run with the answer as their input row. **After an approval request they also run when it was rejected**, so gate them on `status`. An input request cannot be rejected.

People answer on the **Requests** page of the KIVA web app, from the notification, or through the [API](#show-and-answer-requests-in-your-own-app).

Nothing is written to a record by itself, neither the decision nor the values. Add an `update-records` or `create-record` child for that.

## The node

Both types take the same payload:

```json
{
  "input_data_source_id": "<data source the fields come from>",
  "data": {
    "subject": "Approve the discount for {{name}}",
    "message": "{{discount}}% on {{amount}}, customer {{customer.name}}",
    "assign_to": ["record_owner"],
    "assign_to_users": ["<user id>"],
    "assignees": [{ "type": "role", "roleId": "<role id>" }],
    "fields": [
      { "selected_field": "approved_discount", "required": true },
      { "selected_field": "approval_note" }
    ]
  }
}
```

- **`subject`, `message`**: Handlebars, rendered against the node's **input row** only, as plain text (no HTML). `metadata` is not available in them. Without a subject, the node's `name` is used.
- **`fields`**: what the person fills in. `selected_field` is a field **slug** of the input data source, and `required` defaults to `false`. Optional for an approval. For `request-input` it is the point of the node: without it the person gets an empty form.
- **`input_data_source_id`** (flag `--inputDataSourceId`): where `fields` come from. Always set it when there are `fields`. It is a top-level key, not part of `data`. It only describes the form: no record is created in it.
- ⚠️ A slug that does not exist there is **left out without an error**. Read the node's child `input-schema` back: `values` lists the fields that were really found.
- The fields are copied when the request is created. Later changes to the data source do not change an open request.

## Who can answer

Everybody from all four places can answer. Use at least one:

| Key in `data` | Names people by |
|---|---|
| `assign_to_users` | user ids. Find them with `kiva account users --search <name> --json` |
| `assign_to` | slugs of **user fields on the input row**, e.g. `["record_owner", "account_manager"]`; single and multi-user fields both work |
| `assignees` | rules that are resolved on each run, see below |
| `assign_to_user`, `assign_to_followers` | older keys the editor may have saved; they still count. Use `assign_to_users` in new nodes |

Prefer a field or a rule to fixed user ids: fixed ids go stale when people leave, and mean nothing in another account.

### `assignees` rules

The same rules work in `send-email` and `send-notification`. Keys are camelCase.

| `type` | Who | Keys (**bold** = required) |
|---|---|---|
| `user` | these users | **`userId`** or **`userIds`** |
| `field` | the users in a record field; `parent.<relation>.<field>` reads a related record, on a root node that reads its record | **`fieldSlug`** |
| `role` | everybody with the role | **`roleId`** (the `id` from `kiva acl roles list`) |
| `team_members` | members of the team | `teamId` |
| `team_manager` | the team's manager and default assignee | `teamId` |
| `role_in_team` | people with the role in that team | **`roleId`**, `teamId` |
| `org_unit` | people in the hierarchy unit | **`unitId`** (from `kiva acl hierarchy-units list`), `includeDescendants` |
| `org_unit_in_team` | people in the unit who are also in the team | **`unitId`**, `teamId`, `includeDescendants` |
| `org_unit_parent` | people in the units above the anchor user's unit | `immediateOnly` (only the direct parent) |

**Anchor user:** without a `teamId`, a team rule uses the primary team of the record's `record_owner`, and `org_unit_parent` always starts from that person's unit. `"anchorField": "<user field slug>"` starts from another person. So "the manager of the record's owner" is `{ "type": "team_manager" }` or `{ "type": "org_unit_parent", "immediateOnly": true }`, depending on how the account models managers. Ask the user which one it is.

### When nobody is left

- Suspended and archived users are left out. **If nobody active remains, the step fails** with `Nobody active can answer this request. Choose who can answer in the step.`
- A rule that is invalid or finds nobody is skipped without an error. If the others still name somebody, the request goes only to them. Check the people asked when you test.
- The people come from the node's own settings. Whoever starts the run cannot add themselves through a webhook body or a run parameter.

## What the next node receives

The child's input row is the answer:

| Key | Value |
|---|---|
| `status` | `approved` or `rejected` for an approval, `submitted` for an input request |
| `values` | the filled-in fields by slug, e.g. `values.approved_discount`; can be empty after a rejection |
| `comment` | text or `null` |
| `answered_by` | `{ id, firstname, lastname, email }` |
| `answered_on` | ISO date and time |
| `record_id`, `data_source_id` | the record that **started the run**; `null` when it was not started by a record (webhook, email, schedule) |
| `request_id`, `type` | the request, and `approval` or `input` |

- There is **no `id`**. To update the record that started the run, match `id` `=` `#FIELD=record_id`.
- `status` is a top-level key, so a plain rule works: `{"field":"status","operator":"=","value":"approved"}`. `values.x` is a path, so use it in an `expression`, a marker or a formula, never as a rule's `field`.
- The trigger record is at `metadata.history[0].record`, as on every chained node. It is **as it was when the run started**, which can be days ago. Read the record again with `data-source-query` when its current values matter.
- **Further down the chain**, the answer is in the history too. For a request that is the root node, it is `metadata.history[1].record` from the second node after it. In general: the input row of step *i* is `metadata.history[i].record`.

## Worked example: approve a discount

When a deal is created with a discount above 20, the owner's team manager approves it and sets the final discount. Approved: write it to the deal. Rejected: tell the owner.

```bash
# 1. automation + trigger
kiva automation create --appSlug crm --name "Discount approval" \
  --triggerType recordCreated --sourceDataSourceId DEALS_DS_ID --json            # → AUTO_ID

# 2. root: ask
kiva automation create-node --appSlug crm --automationId AUTO_ID \
  --type request-approval --name "Approve discount" --inputDataSourceId DEALS_DS_ID \
  --data '{
    "condition": { "combinator": "and", "rules": [
      { "field": "discount", "operator": ">", "value": 20 } ] },
    "data": {
      "subject": "Approve the discount for {{name}}",
      "message": "{{discount}}% on {{amount}}",
      "assignees": [ { "type": "team_manager" } ],
      "fields": [ { "selected_field": "approved_discount", "required": true } ]
    }
  }' --json                                                                      # → ASK_ID

# 3a. approved: write the answer to the deal
kiva automation create-node --appSlug crm --automationId AUTO_ID \
  --type update-records --name "Save approved discount" --targetDataSourceId DEALS_DS_ID \
  --data '{
    "parent": "ASK_ID",
    "condition": { "combinator": "and", "rules": [
      { "field": "status", "operator": "=", "value": "approved" } ] },
    "target_data_source_condition": { "combinator": "and", "rules": [
      { "field": "id", "operator": "=", "value": "#FIELD=record_id" } ] },
    "dynamic_field_mapping": [
      { "parameter_name": "approved_discount", "mapping_type": "formula", "formula": "values.approved_discount" },
      { "parameter_name": "approved_by", "mapping_type": "formula", "formula": "answered_by.id" }
    ]
  }' --json

# 3b. rejected: read the deal again, then notify its owner
kiva automation create-node --appSlug crm --automationId AUTO_ID \
  --type data-source-query --name "Read rejected deal" --targetDataSourceId DEALS_DS_ID \
  --data '{
    "parent": "ASK_ID",
    "condition": { "combinator": "and", "rules": [
      { "field": "status", "operator": "=", "value": "rejected" } ] },
    "data": { "columns": "id, name, record_owner(id, name)", "limit": 1, "runPerRecord": true,
      "filters": { "combinator": "and", "rules": [
        { "field": "id", "operator": "=", "value": "#FIELD=record_id" } ] } }
  }' --json                                                                      # → READ_ID
kiva automation create-node --appSlug crm --automationId AUTO_ID \
  --type send-notification --name "Tell the owner" \
  --data '{
    "parent": "READ_ID",
    "data": { "subject": "Discount rejected", "message": "{{name}}", "notify_to": ["record_owner"] }
  }' --json
```

`3b` needs the query because `{{name}}` and `record_owner` are read from the input row, and directly after the request that row is the answer, not the deal.

## Several approvals

- **One of several people:** one node with all of them. The first answer counts.
- **One after another:** chain the requests, and gate the second on `status = approved`. The second request's input row is the **first answer**, so `assign_to`, `field` rules, the record owner and `{{name}}` find nothing there. Put a `data-source-query` with `runPerRecord: true` and `id` `=` `#FIELD=record_id` between them, with the `status` condition on the query node. After both, `record_id` is still the record that started the run.
- **Everybody must approve:** not supported in one node. Chain one request per person. Do not use siblings: branches never join again, so nothing can wait for both.

## Limits and gotchas

- **No deadline, reminder, delegation or withdrawal.** If the user needs one, say so before you build. Do not fake it with a script.
- **The next nodes run as the user who started the run**, not as the person who answered. Use `answered_by` to record who decided.
- **Changing the automation while requests are open:** nodes added later are not picked up by open requests, deleted ones do not run, and changed settings of existing ones apply. If the automation or the next node is switched off when the answer comes, nothing continues; the answer stays on the request.
- **Deleting the automation leaves its open requests in people's lists**, and answering them starts nothing. Have them answered first.
- **Writing back can start the automation again.** With a `record-modified` trigger on the same data source, the write creates a new request. Use `--modifiedColumns` without the fields you write, or a condition that is false after the answer.
- **Buttons go before a request, never after it.** Only the answer starts the nodes after a request. Starting one directly (a button on it, or the action run endpoint) is refused with **403**, `code` `P6302`.
- **Types are checked when you write, not when people answer.** Text in a number field is accepted in the answer, and the `create-record`/`update-records` node then fails.
- **A user field inherited from a base data source names nobody** in `assign_to` and in `field` rules, because it is read without the user's id. `record_owner` and the data source's own user fields work.
- **The answer is trusted, so protect the step.** Whoever may edit automations can change who approves: administrators, no-code architects and roles with the `automations` permission (**kiva-acl-design**).
- **Not for AI agents:** an agent cannot use a request node as an action tool.
- **The `approvalStatus` field type is a separate, older feature.** It is not connected to these requests. Store the outcome in a `status`/`select` field.

## Test it

You can only answer a request you are asked. For the test, put yourself in `assign_to_users` (`kiva auth who --json` → `data.id`). `update-node` replaces `data` as a whole, so send all of it, and put the real approvers back afterwards.

```bash
# 1. start the run, then find the request (it can take up to a minute)
kiva curl /v1/requests --json                                    # requests that wait for you → REQUEST_ID
kiva curl /v1/requests/REQUEST_ID --json                         # check subject, message, assignees, fields

# 2. answer it
kiva curl /v1/requests/REQUEST_ID/answer -X PUT -H 'content-type: application/json' \
  -d '{"decision":"approve","values":{"approved_discount":22},"comment":"Fine"}' --json

# 3. see the run continue
kiva curl /v1/dev/apps/<appId>/automations/AUTO_ID/runs --json          # → data.items[].id, result
kiva curl /v1/dev/apps/<appId>/automations/AUTO_ID/runs/RUN_ID --json   # every step with its input and output
```

Check all of these:

- [ ] The right people are in `assignees`, with the **real** settings too, and every field is in `fields`.
- [ ] **Approve** runs the approved branch only.
- [ ] **Reject** (a second run) runs the rejected branch only.
- [ ] The record holds the submitted values.
- [ ] No second request appears after the write.

Answer every open test request **before** you delete the automation.

## Show and answer requests in your own app

| Call | Does |
|---|---|
| `GET /v1/requests?view=toAnswer\|answered\|created&limit=50&before=<last id>` | Lists your requests, newest first. `toAnswer` (default) wait for you, `answered` are done, `created` come from runs you started. Fewer items than `limit` means there are no more |
| `GET /v1/requests/{id}` | One request with `assignees`, `fields`, `response` and `can_answer` |
| `PUT /v1/requests/{id}/answer` | `{ "decision": "approve" \| "reject", "values": {…}, "comment": "…" }` → `200` with the answer |

- **Scopes:** `User.Read` or `Users.Read.All` to read, `User.ReadWrite` or `Users.ReadWrite.All` to answer.
- **Who sees it:** the people asked and the user who started the run. Everybody else gets `404`. Only the people asked can answer (`403`).
- `decision` is required for an approval and refused for an input request. Required fields must be filled in, except on a rejection. `false` and `0` count as filled in; `null`, `""` and `[]` do not.
- Show the form when `can_answer` is `true`. Build it from `fields` (`slug`, `name`, `type`, `required`, `options`, `relation_data_source_id`).
- **Errors:** `400` names the unknown or empty slugs in `details.fields`. `409` means somebody was faster: load the request again and show their answer.
- **From a notification:** `tenant_request_id` in `GET /v1/notifications`, or `tenantRequestId` in a push message. When it is set, open the request and not the record.
