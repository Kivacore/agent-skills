# Sharing an app with other accounts

An app built in one account can be installed by others. The parts of an app are shared by **ownership**: a `CUSTOM` row belongs to the account that made it, an `APP` row is also served to the accounts that install the app. Nothing is copied. The definitions stay in the account that keeps the app, so its later changes hold for the installers too.

Only a **development account** can share (403 `This operation is only allowed for development accounts` elsewhere). There is no CLI command yet; use `kiva curl`.

## Contents

1. [Share the app and its parts](#share-the-app-and-its-parts)
2. [What each group brings](#what-each-group-brings)
3. [What stays with the author](#what-stays-with-the-author)
4. [What stops a sharing](#what-stops-a-sharing)
5. [Records that come with the app](#records-that-come-with-the-app)
6. [Install and uninstall](#install-and-uninstall)
7. [What the installing account can change](#what-the-installing-account-can-change)
8. [Before you share: checklist](#before-you-share-checklist)

## Share the app and its parts

```bash
kiva curl /v1/dev/apps/<appId>/ownership -X PATCH -d '{
  "ownership": "APP",
  "owner_product_id": ["<productId>"],
  "cascade": ["dataSources", "automations", "roles", "agents"]
}'
# → { "id", "ownership": "APP", "owner_product_id": [...],
#     "cascaded": { "dataSources": 3, "fields": 24, "enums": 6, "automations": 2, "roles": 1, "agents": 1, "aiTools": 2 },
#     "warnings": [...] }
```

- `owner_product_id` names the products whose accounts may install the app. Required with `APP`.
- `cascade`: `true` for every group, or some of `dataSources`, `enumSets`, `automations`, `roles`, `agents`. Without it only the app itself is shared, and an account that installs it finds an empty app.
- It is one transaction: when one part is refused, nothing is shared.
- `enumSets` needs exactly one product (400 with more): an enum set carries a single product. Leave the group out when you name several. `cascaded.pendingEnumSetIds` lists sets that shared fields use and that are still private.
- **Share again after you add something.** A data source, field, automation, role, agent or tool added later is `CUSTOM` until the app is shared again. Parts that are shared already keep the products they have and get the new ones. The app itself gets exactly the products you send, so send all of them: `GET /v1/dev/apps/<appId>` answers the current `owner_product_id`.
- `{"ownership":"CUSTOM"}` takes the app back; it has no cascade.

## What each group brings

| Group | What the installing account gets |
|---|---|
| `dataSources` | the data sources with their fields and options. Each account keeps its own records in them. |
| `enumSets` | the option sets of the app |
| `automations` | the app's automations run there on that account's own data, read-only, and can be paused or copied. See **kiva-automation-design**, [shared automations](../../kiva-automation-design/references/shared-automations.md). |
| `roles` | the app's roles, to give to members and not to change. See **kiva-acl-design**, "Roles of an installed app". |
| `agents` | the app's AI agents, their sub-agents and the app's AI tools. An agent appears in the lists once its development status is Released or Beta. A base assistant is never shared this way. See **kiva-agent-design**. |

## What stays with the author

No group shares these, so an account that installs the app does not see them:

- **forms, form rules and saved views** of the data sources. The installing account starts with the automatic form and the default list, and can design its own.
- print and email templates, webforms, quick actions, menus, saved queries (custom queries) and reports.
- connections, and the documents an agent searches by meaning.

So an automation step, a button or an agent tool that names one of them by id fails in the installing account. Tell the user when their app depends on one.

## What stops a sharing

| Answer | Reason | What to do |
|---|---|---|
| 400, naming the automation and the step | a step holds a credential written in it | move it to a connection |
| 400 `A shared (APP) tool is readable in every account of its products and cannot hold credentials…` | an AI tool has a key in its headers, URL, query, body or code | remove it |
| 409 `ROLE_RIGHT_OUTSIDE_APP`, naming the rights | a role of the app has a right on something outside the app | put that right in a separate role |
| 409 `ROLE_SLUG_TAKEN_IN_PRODUCT_TENANTS` | accounts of these products already have a role with that slug | rename the role's slug |
| 403 | automations are shared by an Administrator only | ask one |

A `warnings` entry does not stop the sharing: a step that uses a connection of your account fails in the other accounts, because a connection belongs to one account.

## Records that come with the app

Lists the app cannot start without (leave types, stages, categories) can travel as **installation data**. The author marks existing records of the app's **simple** data sources; each account that installs the app gets a copy of them.

```bash
# mark records; kind is "example" (default) or "required"
kiva curl /v1/dev/apps/<appId>/installation-data/snapshot -X POST \
  -d '{"dataSourceId":"<id>","kind":"required","recordIds":["<recordId>"]}'

kiva curl "/v1/dev/apps/<appId>/installation-data?dataSourceId=<id>"                 # what is marked
kiva curl /v1/dev/apps/<appId>/installation-data/<id> -X PATCH -d '{"kind":"example"}'  # change one
kiva curl /v1/dev/apps/<appId>/installation-data/<id> -X DELETE                      # stop bringing it
```

- **A snapshot holds the values of that moment.** Edit the record later and take the snapshot again; the same record is updated, not added twice.
- The record's own values travel, and it has the same id in every account. A relation is kept when the app brings the related record too, or when it points to a global data source; otherwise the field is left empty. Files, images, passwords, conversation channels, approval states, read-only fields, the record owner and the number stay behind.
- A record without any content of its own is refused with 400.
- `required`: the installing account may edit the record but cannot delete it (409, reason `app_required`; a bulk delete skips it). `example`: it may delete it.
- Record automations and notifications do not run for these records.
- They are written at installation. An account that installed the app earlier does not get records you mark now.

## Install and uninstall

```bash
kiva curl /v1/store/apps/<appId>/install -X POST
kiva curl /v1/store/apps/<appId>/uninstall -X POST -d '{"confirm":"<app-slug>"}'
```

**Uninstalling permanently deletes every record the account holds in the app's data sources.** `confirm` must equal the app's slug. Never run it on an account with real data without an explicit yes from the user. Members keep a role of the app that was given to them, and it grants nothing until the app is installed again.

## What the installing account can change

| Part | Can | Cannot |
|---|---|---|
| Automations | pause in this account, copy to customize | edit or delete the shared one |
| Roles | give them to members, beside roles of its own | change the role, its rights, field rules or row filters |
| Agents and tools | deploy an agent with its own instructions, model and tools | edit or delete the shared agent |
| `required` records | edit, hide from its lists | delete |

**Hide a required record** the account does not use (tenant administrators only, at most 200 ids a call):

```bash
kiva curl /v1/apps/<appSlug>/data-sources/<dsSlug>/items/visibility -X POST \
  -d '{"recordIds":["<recordId>"],"hidden":true}'      # "hidden": false brings it back
```

A hidden record is left out of the record lists, the search and the export of that account; `GET …/items?hidden=true` returns the hidden ones. It still opens by its id, and records that use it keep showing its name. `POST …/items/capabilities` answers `deleteBlockedBy: "app_required"` for the records this applies to. Only those can be hidden: other ids are left out of the answer, and a call that names none of them answers 400, because the account can simply delete such a record.

## Before you share: checklist

1. Every data source, automation, role, agent and tool belongs to **this** app. A part filed under another app is not reached.
2. No credential is written into an automation step or an AI tool.
3. Automations and agent tools hold **no ids that exist only in your account**: a fixed user, record, connection, template, saved query or data source outside the app means nothing in another account. Data sources every account has are fine.
4. The app's roles have rights on this app and its data sources only.
5. The lists the app needs are marked as installation data, and their snapshots are up to date.
6. Agents are set to Released or Beta.
7. Test it for real: install the app in a second account of the product, add a record, watch the automation run there, give the role to a plain member and check what they can see.
