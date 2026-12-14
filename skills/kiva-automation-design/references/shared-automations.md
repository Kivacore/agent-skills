# Shared (product) automations

A **product** (for example an industry app family) has its own account. Automations that account keeps with ownership `SYSTEM` or `APP` run in **every account of the product that has the automation's app**: all accounts for a system app, only the accounts that installed it for a store app. An archived app shares nothing. The automation runs on each account's own data.

## What an account sees

`GET /v1/dev/apps/{appId}/automations` (and the single GET) list the account's own automations and the shared ones. Each row carries:

| Field | Meaning |
|---|---|
| `ownership` | `CUSTOM` (the account's own), `APP` or `SYSTEM` (shared) |
| `read_only` | `true` for a shared automation in an account that does not keep it |
| `paused_in_tenant` | `true` when this account paused it |
| `ownership_editable` | `true` exactly when the caller may change the sharing (see below) |
| `product_account_count` | how many accounts it runs in (only filled where the caller can share it) |

Which triggers run in the other accounts: **record triggers** (on the account's own writes), **recurrence** (once per account, as the account's creator, else its oldest active member), and **button / manual runs** (in the account of the user who presses). **Webhook, emailhook and webform triggers stay with the product's account.** A recurrence does not run in an account that is marked for deletion, suspended, or whose trial ended with no sign of payment.

## Read-only: writes answer 403

Every write to a shared automation (rename, status, triggers, nodes) answers **403** `This automation is shared by the product and is read-only in this account. Pause it here or copy it to customize.` Nodes, triggers and the node input schema can still be read.

## Pause it in this account

```bash
kiva curl /v1/dev/apps/<appId>/automations/<automationId>/activation -X PATCH -d '{"active":false}'   # pause here
kiva curl /v1/dev/apps/<appId>/automations/<automationId>/activation -X PATCH -d '{"active":true}'    # run here again
# → { "data": { "id": "<automationId>", "active": false } }
```

Scope `Architect.ReadWrite.All`. Pausing affects this account only; jobs already queued end `skipped` with reason `automation_paused`. The call is for shared automations only: on the account's own automation it answers **400**, switch those with `status` (`kiva automation update --status 2`).

## Copy it to customize

```bash
kiva curl /v1/dev/apps/<appId>/automations/<automationId>/copy -X POST -d '{"name":"My version"}'   # name optional, default "<name> (copy)"
# → 201 { "data": { "id", "name", "status": 2,
#         "cleared": { "connections": 0, "webforms": 0, "tables": 0 }, "webhooks_created": 0 } }
```

The copy is a `CUSTOM` automation of the account with its triggers and nodes. It is **always created off** (`status: 2`): edit it, switch it on, **and pause the shared original**, or both run. Read the answer before switching it on:

- `cleared.connections`: steps that used the product account's connection; choose one of this account's.
- `cleared.webforms`: webform triggers on the product's webform, copied off with no webform.
- `cleared.tables`: record triggers on a data source this account does not have, copied off.
- `webhooks_created`: webhook and emailhook triggers get a new webhook of this account, so the sender needs the new address.

## Sharing from the product's own account

In the product's own account an **Administrator** can share an automation of an app the product provides, or stop sharing it:

```bash
kiva curl /v1/dev/apps/<appId>/automations/<automationId>/ownership -X PATCH -d '{"ownership":"APP"}'      # share
kiva curl /v1/dev/apps/<appId>/automations/<automationId>/ownership -X PATCH -d '{"ownership":"CUSTOM"}'   # stop sharing
```

The list's `ownership_editable` says when this is allowed. `SYSTEM` is set by the platform team, not through this call. Any other account's own `ownership` setting shares with no one.

**Credentials cannot be written into a shared automation.** Its steps are readable in every account that has the app. Creating or updating a step of an `APP`/`SYSTEM` automation, and sharing one, is refused with **400** naming each finding when a step holds a written credential: a credential header (`Authorization`, API-key headers), credentials in a URL (`https://user:pass@host`, `?api_key=`, `?access_token=`), a credential field (`api_key`, `token`, `secret`, `password`) with a written value in a request body, data or field mapping, or a key in a script. Keep credentials in a connection and reference them (`{{connection.api_key}}`). Steps that only work on the account's own data (records, emails, notifications, queries, documents, approvals, AI, waits) are not checked.

A step that uses a connection of the product's account is saved with a `warnings` entry (node writes answer `{ id, warnings? }`): connections belong to one account, so in other accounts that step fails.
