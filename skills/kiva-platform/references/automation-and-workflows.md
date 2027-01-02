# Automation & Workflows

## Automation Engine

Define event-driven workflows with triggers and action chains. Each automation belongs to a tenant app and combines one or more triggers with a graph of typed action nodes.

## Trigger Types

The runtime supports ten trigger types. The dev API exposes each as a typed endpoint, and the CLI exposes the same set under `kiva automation create-trigger --type <kebab-case>`.

- `record-created` — fires when a record is inserted into the source data source
- `record-modified` — fires when specific columns change (with `all` / `any` match mode)
- `record-deleted` — fires when a record is removed from the source data source
- `recurrence` — fires on a cron-like schedule (hour / day / week / month / year, with run-at time and weekday/month-day options)
- `app-event` — fires from a connector or core data-provider event (with optional webhook binding)
- `webhook` — fires when an external HTTP webhook is received
- `emailhook` — fires when a tenant-bound inbound email is received
- `webform` — fires when a public webform is submitted
- `button-activation` — fires when a user activates an in-UI button on a record
- `manual-activation` — fires when a record is manually activated via the UI

The platform also tracks `max_run_per_record` for record-* and recurrence triggers to prevent re-firing on the same record.

## Action Node Types

Action nodes are the building blocks of an automation's execution graph. The dev API exposes each as a typed endpoint, and the CLI exposes the same set under `kiva automation create-node --type <kebab-case>`.

- `external-action` — invokes a registered `core_action` against a connector (requires `action_type_id`; backend validates payload against `core_action.input_json_schema` and provisions the `tenant_action` row)
- `send-email` — sends an email through a tenant email account or template
- `send-notification` — pushes an in-app or device notification
- `create-record` — inserts a record into a target data source
- `update-records` — updates the matching records in a target data source, at most 100 per execution; saving it without a condition needs the user's approval
- `request-approval` — asks people to approve or reject, optionally with fields to fill in, and waits for the answer (see [Approval & Input Requests](#approval--input-requests))
- `request-input` — asks people to fill in fields of an input data source, and waits for the answer
- `http-request` — fires an HTTP request (supports batch mode, transformers, and connection auth)
- `data-source-query` — runs a data source query and emits the result into the chain
- `custom-query` — runs a saved custom SQL query
- `generate-document` — renders an HTML/PDF/DOCX template against a record
- `ai-prompt` — runs a stored prompt against an AI provider
- `ai-agent` — invokes a KIVA AI agent
- `execute-script` — runs a sandboxed JavaScript snippet. Last resort: it starts a sandbox per execution and reaches data over HTTP, so use the nodes above for record writes, reads, HTTP calls, and conditions (see **kiva-automation-design**)
- `wait-for` — bridge action that delays the next step. Does no work itself; forwards input data unchanged and queues the next step(s) with `tenant_job_queue.process_after = clock_timestamp() + delaySeconds` so the worker defers execution. Configure via `data.delaySeconds` (integer, ≤ 30 days) or the `data.delayValue` + `data.delayUnit` (`seconds`/`minutes`/`hours`/`days`) pair.

## Approval & Input Requests

The human step of a workflow. A request node stops the flow, asks the chosen people, and continues with their answer.

- **Who can answer:** fixed users, the users in a field of the record, or rules resolved on each run (role, team, team manager, hierarchy unit, the unit above the record owner). Only active users count.
- **First answer wins:** one answer completes the request. Several approvals are several request nodes in a chain.
- **Notification:** everybody asked gets an in-app and push notification that opens the request. People answer in the web app or through the API.
- **What is asked:** approve or reject, fields of an input data source, or both, plus an optional comment.
- **What follows:** the next nodes receive the decision, the values, who answered and when, and the record that started the run. They run after a rejection too, so they branch on the status. Writing the answer to a record is a node of its own.
- **Kept on the request:** the question, the fields as they were asked, and the answer stay on the request as its history.
- **Access:** the people asked and the user who started the run see a request; only the people asked can answer. Who may change the approvers is the `automations` permission.
- **Endpoints for apps:** `GET /v1/requests`, `GET /v1/requests/{id}`, `PUT /v1/requests/{id}/answer`.

It has no deadline, reminder, delegation or "everybody must approve". The `approvalStatus` field type is a separate, older feature and is not connected to requests.

→ How to build, test and integrate one: **kiva-automation-design** → `references/approval-and-input-requests.md`.

## Composition Features

- Conditional branches via per-node `condition` payloads
- Action chains with parent/child wiring (`parent` node id)
- Field mappings (`field_mapping`, `dynamic_field_mapping`) for record-shaped nodes
- Request lifecycle hooks (`pre_action_request`, `post_action_request`) on external-action nodes
- Input/output transformers (`input_template`, `input_transformer`, `output_transformer`, `batch_transformer`, `error_transformer`) on http-request nodes
- Custom headers (`custom_headers`) for http-request nodes
- Target data source conditions (`target_data_source_condition`) on update-records and external-action nodes
- Soft-delete (archiving) for both automations and individual nodes
