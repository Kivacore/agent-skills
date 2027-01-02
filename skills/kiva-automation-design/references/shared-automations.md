# Shared automations

An automation can run in accounts other than the one that keeps it. Two kinds of account share:

- **The product's own account.** A product (for example an industry app family) has one. Automations it keeps with ownership `SYSTEM` or `APP` run in **every account of the product that has the automation's app**: all accounts for a system app, only the accounts that installed it for a store app.
- **A development account that publishes an app.** Its `APP` automations of that app run in the accounts that install the app. The app has to be `APP` and kept by the same account, and automation, app and installing account have to be of the same product.

The automation runs on each account's own data. Uninstalling the app, archiving it, or making the app or the automation `CUSTOM` again stops it there at once.

## What an account sees

`GET /v1/dev/apps/{appId}/automations` (and the single GET) list the account's own automations and the shared ones. Each row carries:

| Field | Meaning |
|---|---|
| `ownership` | `CUSTOM` (the account's own), `APP` or `SYSTEM` (shared) |
| `read_only` | `true` for a shared automation in an account that does not keep it |
| `paused_in_tenant` | `true` when this account paused it |
| `ownership_editable` | `true` exactly when the caller may change the sharing (see below) |
| `product_account_count` | how many accounts it runs in; `null` when not computed for the caller |

Which triggers run in the other accounts: **record triggers** (on the account's own writes), **recurrence** (once per account, as the account's creator, else its oldest active member), and **button / manual runs** (in the account of the user who presses). **Webhook, emailhook and webform triggers stay with the account that keeps the automation.** A recurrence does not run in an account that is marked for deletion, suspended, or whose trial ended with no sign of payment.

## Read-only: writes answer 403

Every write to a shared automation (rename, status, triggers, nodes) answers **403** and says that the automation is shared and read-only in this account: pause it here or copy it to customize. Nodes, triggers and the node input schema can still be read.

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

- `cleared.connections`: steps that used a connection of the account that shares it; choose one of this account's.
- `cleared.webforms`: webform triggers on that account's webform, copied off with no webform.
- `cleared.tables`: record triggers on a data source this account does not have, copied off.
- `webhooks_created`: webhook and emailhook triggers get a new webhook of this account, so the sender needs the new address.

## Sharing an automation

An **Administrator** of the account that keeps it calls `PATCH /v1/dev/apps/<appId>/automations/<automationId>/ownership` with `{"ownership":"APP"}` (share) or `{"ownership":"CUSTOM"}` (stop); the list's `ownership_editable` says when. `SYSTEM` is set by the platform team.

- **In the product's own account** the automation has to belong to an app the product provides.
- **In a development account** the automation has to belong to an `APP` app of this account; `owner_product_id` is taken from the app when you leave it out. For any other app it is only marked and runs nowhere else, and the answer says so in `warnings`. Usually you share the automations together with their app, in one step: **kiva-create-app**, `references/sharing-an-app.md`.
- **What you change later runs at the installers too**, on their data, without asking them. Test a change in a copy first.

Write no fixed values of your own account into a step: a user, record, template or connection that exists only there means nothing elsewhere. Use the trigger record's fields, roles, and data sources that every account has or that belong to the app. This includes who can answer an approval or input request: a fixed user of your account is nobody in the others, and the step fails there.

Credentials written into a step (credential headers, `user:pass@` or `?api_key=` URLs, `api_key`/`token`/`secret`/`password` values, keys in scripts) are refused with **400** naming each; keep them in a connection (`{{connection.api_key}}`). A step on this account's connection is shared with a `warnings` entry: it fails in the other accounts, because a connection belongs to one account.
