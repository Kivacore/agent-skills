---
name: kiva-acl-design
description: Design, configure, and validate a KIVA tenant ACL (Access Control Layer) end-to-end using the `kiva acl` CLI commands. Use when the user wants to define permission roles, assign operation-level permissions to roles for data sources / apps / AI tools / settings / devtools, set up row-level record filters (role queries), build an organizational hierarchy (hierarchy units), or look up available system operations. Triggers on "create a role", "set permissions for a role", "grant access to a data source", "role query", "row-level filter", "hierarchy unit", "org-chart access", "acl rules", "what operations", `kiva acl roles`, `kiva acl rules`, `kiva acl role-queries`, `kiva acl hierarchy-units`, `kiva acl operations`, or any ACL role/permission design + configuration task in KIVA.
---

# KIVA ACL Design

Configure tenant access control with `kiva acl`, then **validate** the setup before handing it off. The KIVA ACL system has five concepts:

| Concept | What it is |
|---|---|
| **Role** | Named permission group assigned to users |
| **Hierarchy Unit** | Org-tree node for org-chart-aware row-level security (RLS) |
| **Role Query** | Row-level filter attached to one or more roles for a data source |
| **Operation** | System-defined permission slug (read-only — you can't create these) |
| **Rule** | Binds a role to a target (data source / app / AI tool / settings) with a list of allowed operation slugs |

For platform concepts see the **kiva-platform** skill. For CLI flag tables see the **kiva-cli-app** skill. This skill is the ACL-specific workflow.

## Workflow

Follow in order. A role without rules grants nothing useful.

1. **Confirm auth.**
   ```bash
   kiva auth who --json          # confirm session + tenant
   ```
   No session → stop and ask the user to run `kiva auth login`.

2. **Survey available operations.** Before creating rules, know which operations exist per target type:
   ```bash
   kiva acl operations list --targetType data_source --json
   kiva acl operations list --targetType settings --json
   kiva acl operations list --targetType devtools --json
   ```
   The full catalog is in [references/operation-catalog.md](references/operation-catalog.md).

3. **Create roles.** See [Roles](#roles). One role per logical access level (e.g. "Viewer", "Editor", "Admin"). If the role is app-scoped pass `--tenantAppId`. A role whose row is `readOnly` is kept elsewhere: give it to members, and add a role of your own beside it for anything more.

4. **Create hierarchy units** (skip if org-chart RLS is not needed). See [Hierarchy Units](#hierarchy-units). Build parent units before children.

5. **Create role queries** (skip if row-level record filtering is not needed). See [Role Queries](#role-queries). Each role query narrows which records a role can see in a specific data source.

6. **Create rules.** Each rule grants a role a set of operations on one specific target. See [Rules](#rules). Start with `data_source` rules, then `settings`, `devtools`, `app`, `ai_tool` as needed.

7. **Validate.** Re-read each object to confirm it landed with the right values. See [Validate](#validate).

A full worked example (two-role CRM setup with data-source rules, a settings rule, and a role query) is in [references/workflow-examples.md](references/workflow-examples.md).

## Roles

```bash
# List roles (optionally filter by name/slug)
kiva acl roles list --json
kiva acl roles list --search "editor" --json

# Get one role
kiva acl roles get --roleId <uuid> --json

# Create a role
kiva acl roles create --slug "crm-viewer" --name "CRM Viewer" --json
kiva acl roles create --slug "crm-editor" --name "CRM Editor" \
  --tenantAppId <app-uuid> --json

# Update a role (PATCH — any subset of fields)
kiva acl roles update --roleId <uuid> --name "CRM Viewer (Read-Only)" --json

# Delete a role and all its assignments
kiva acl roles delete --roleId <uuid> --json
```

Key fields:
- `--slug` and `--name` are **required** on create.
- **Leave `--ownership` out.** A new role is always `CUSTOM`; any other value answers **400** `ROLE_OWNERSHIP_FIXED`, and so does changing it with `update`. Only a development account shares a role, see [below](#sharing-a-role-with-its-app).
- The slug is unique in the account, compared without case, archived roles included. **409** `ROLE_SLUG_TAKEN` (`details.role` says who has it) → pick another. **409** `ROLE_SLUG_ARCHIVED` → bring the archived role back with `kiva curl /v1/users/acl/roles/<roleId>/restore -X POST`.
- `--tenantAppId` files the role under an app of the account or of the platform (400 for any other).
- `--disableLogin` (int 0/1): sign-in is refused (**403** `ROLE_LOGIN_DISABLED`) when **every** active role of the member has it.
- `--activitySummaryReportQueryId` points to a custom query UUID for the role's activity summary dashboard.
- `--data '<json>'` / `--from-file ./payload.json` override individual flags.

### A member's roles add up

A member has one primary role and any number of extra roles, and all of them count together everywhere: rights, row filters, record shares and the `in_role` filter operators. What one role allows, another does not take away. An archived or inactive role grants nothing.

```bash
kiva curl /v1/users/acl/users/<userId>/roles                                             # the member's roles
kiva curl /v1/users/acl/users/<userId>/roles -X POST -d '{"roleIds":["<roleId>"]}'         # add, keep the others
kiva curl /v1/users/acl/users/<userId>/roles/<roleId> -X DELETE                           # take one away
```

`PUT …/roles` with the same body **replaces** the full set.

### Roles of an installed app

An app can bring its own roles. In the account that installed it they are listed with `ownership: "APP"` and `readOnly: true`:

- **Give them** to members like any other role, as the primary or an extra role. A role of an app that is not installed answers 404.
- **They cannot be changed here.** Writing the role, its rules, field rules or row filters answers **409** `ROLE_NOT_EDITABLE`. The rules of the platform's own roles are refused the same way; row filters and field rules on platform roles stay the account's to write.
- What the author changes in the role holds here at once.
- The role gives rights on its own app and the app's data sources, nothing else. For anything more, give the member a second role of your own. To change what the app's role does, create a role of your own with the rules you want and give that instead.
- After an uninstall the members keep the role and it grants nothing.

### Sharing a role with its app

In a development account, `kiva curl /v1/users/acl/roles/<roleId>/ownership -X PATCH -d '{"ownership":"APP","owner_product_id":["<productId>"],"tenantAppId":"<appId>"}'` shares one role; the `roles` group of the app's own sharing shares all of its roles (**kiva-create-app**, `references/sharing-an-app.md`).

- **An app's role has rights on that app and on the account's data sources in it, only.** Anything else (a platform list such as contacts, another app, `settings`, `devtools`, `ai`) answers **409** `ROLE_RIGHT_OUTSIDE_APP`, both when the role is shared and when such a right is saved later. Keep those in a separate role. Field rules and row filters are free: they only narrow.
- **409** `ROLE_SLUG_TAKEN_IN_PRODUCT_TENANTS`: accounts of these products already use the slug. Rename it before sharing.
- **409** `ROLE_HELD_ELSEWHERE`: members of other accounts hold the role, so it cannot be archived, switched off, unshared or deleted.
- A row filter on a shared role must not name one of your own users or teams: it matches nobody elsewhere. Use the operators of the signed-in user (`active_user`, …).

## Hierarchy Units

Hierarchy units form an org-chart tree. Users are then assigned to units, and data-source `data_access`/`unit_peer_access` rules use that tree for RLS.

```bash
# List units (optionally filter by parent or name)
kiva acl hierarchy-units list --json
kiva acl hierarchy-units list --parentId <uuid> --json
kiva acl hierarchy-units list --search "sales" --json

# Get one unit
kiva acl hierarchy-units get --unitId <uuid> --json

# Create (build parents before children)
kiva acl hierarchy-units create --name "Sales" --json
kiva acl hierarchy-units create --name "Sales East" --parentId <sales-unit-uuid> --json

# Update
kiva acl hierarchy-units update --unitId <uuid> --name "Sales West" --json

# Delete (fails if the unit has children — delete children first)
kiva acl hierarchy-units delete --unitId <uuid> --json
```

- `--name` is **required** on create.
- `--parentId` is optional; omit for a root unit.

## Role Queries

A role query is a DSQL-style filter object attached to one or more roles for a specific data source. Users whose active role matches are restricted to only the rows that match the query.

```bash
# List role queries
kiva acl role-queries list --json
kiva acl role-queries list --dataSourceId <uuid> --json
kiva acl role-queries list --roleId <uuid> --json
kiva acl role-queries list --restrictionLevel hidden --json

# Get one
kiva acl role-queries get --roleQueryId <uuid> --json

# Create
kiva acl role-queries create \
  --roleIds "<role-uuid-1>,<role-uuid-2>" \
  --dataSourceId <ds-uuid> \
  --query '{"combinator":"and","rules":[{"field":"status","operator":"=","value":"active"}]}' \
  --restrictionLevel "read-only" \
  --json

# Update
kiva acl role-queries update --roleQueryId <uuid> \
  --query '{"combinator":"and","rules":[{"field":"status","operator":"in","value":["active","pending"]}]}' --json

# Delete
kiva acl role-queries delete --roleQueryId <uuid> --json
```

Key fields:
- `--roleIds` comma-separated UUIDs — **required** on create.
- `--query` JSON string of the filter object — **required** on create. It is a group, `{"combinator":"and|or","rules":[…]}`, whose `rules` hold rules (`{field, operator, value}`) or nested groups. A bare rule at the top level (`{"field":…,"operator":…}`) has no `rules`, so it filters nothing. Operators are the ones in the filter reference of **kiva-api-dev** (`=`, `in`, `active_user`, `shared_to_me`, …); `eq`, `neq`, `gt`, `gte`, `lt`, `lte` are read as `=`, `!=`, `>`, `>=`, `<`, `<=`. There is no `{{userId}}` placeholder: to limit rows to the signed-in user's own, use the owner operator, e.g. `{"field":"record_owner","operator":"active_user"}`.
- `--dataSourceId` the data source the query filters — **required** on create. There is no global role query; create one per data source.
- `--restrictionLevel` ∈ `hidden | read-only | not-deletable`.
- `--filterChildRelations` boolean — also apply the filter to child-relation queries.

### A role query is checked when it is saved

A query that would break every list its members open is refused, not stored. `create` and `update` answer **422** with the first problem and its place, e.g. `query.rules[1].rules[0].operator: "contains" is not a filter operator`. Writes through the generic record routes answer **400** with the same text and need `manage_roles_and_permissions`.

- Refused: a rule without a `field`; an unknown `operator`; `rules` that is not an array of objects; a `combinator` other than `and`/`or`; any `rfield` (the server sets it); groups nested more than 10 deep or holding more than 100 items; a field the data source does not have, or a value of the wrong kind (`query.rules[0]: Invalid filter value for 'id': '=' needs uuid values`). An empty starter row such as `{"field":"id","operator":"=","value":""}` is refused for that reason: fill it in or remove it.
- `"not": true` on a group turns the group around. Rows where the group cannot be decided (an empty field) then match too.
- An update that does not widen the row (a rename, a role taken off, the same query sent again) is accepted without a new check.

### What a row filter also covers

The rows a member may see (role queries and the data source's `data_access`) decide more than the list:

- **Search** (`POST /v1/apps/search`) finds only what the lists show.
- **Files** of a record that is hidden from the member are not listed, and opening one answers 404 `File not found`.
- **Comments** of such a record are not listed; reading one answers 404, and writing one answers 404 `Record not found`.
- **AI threads**: a request that names a thread the filters hide from the member answers 404 (see **kiva-agent-design**, "Threads").

## Operations

Operations are system-defined and **read-only** — you can list them but cannot create, modify, or delete them.

```bash
# List all operations
kiva acl operations list --json

# Filter by target type
kiva acl operations list --targetType data_source --json
kiva acl operations list --targetType settings --json
kiva acl operations list --targetType devtools --json
kiva acl operations list --targetType ai --json
kiva acl operations list --targetType ai_tool --json
kiva acl operations list --targetType field --json

# Search by name or slug
kiva acl operations list --search "delete" --json
kiva acl operations list --search "manage" --targetType settings --json
```

`--targetType` values: `data_source`, `field`, `ai`, `settings`, `devtools`, `app`, `ai_tool`.
The full operation catalog (slugs + names per target type) is in [references/operation-catalog.md](references/operation-catalog.md).

## Rules

A rule grants a role a set of operations on exactly one target. One rule = one (role × target) binding.

```bash
# List rules
kiva acl rules list --json
kiva acl rules list --roleId <uuid> --json
kiva acl rules list --targetType settings --json
kiva acl rules list --dataSourceId <uuid> --json
kiva acl rules list --appId <uuid> --json
kiva acl rules list --aiToolId <uuid> --json
kiva acl rules list --includeArchived --json     # default: archived rules are hidden

# Get one rule
kiva acl rules get --ruleId <uuid> --json

# Create a rule
# data_source target (default)
kiva acl rules create \
  --roleId <role-uuid> --dataSourceId <ds-uuid> \
  --allowedOperations "view,create,edit,delete" --json

# settings target (no FK — omit dataSourceId/appId/aiToolId)
kiva acl rules create \
  --roleId <role-uuid> --targetType settings \
  --allowedOperations "manage_users,manage_teams" --json

# devtools target
kiva acl rules create \
  --roleId <role-uuid> --targetType devtools \
  --allowedOperations "cody,studio" --json

# ai_tool target
kiva acl rules create \
  --roleId <role-uuid> --targetType ai_tool --aiToolId <tool-uuid> \
  --allowedOperations "allow" --json

# Update a rule (PATCH — supply only what changes)
kiva acl rules update --ruleId <uuid> \
  --allowedOperations "view,create,edit,delete,export" --json

# Archive a rule (soft disable — still visible with --includeArchived)
kiva acl rules update --ruleId <uuid> --archived true --json

# Restore an archived rule
kiva acl rules update --ruleId <uuid> --archived false --json

# Hard-delete a rule
kiva acl rules delete --ruleId <uuid> --json
```

Key fields:
- `--roleId` is **required** on create.
- `--targetType` defaults to `data_source`; valid values: `data_source`, `field`, `ai`, `settings`, `devtools`, `app`, `ai_tool`.
- `--allowedOperations` comma-separated list of operation slugs; must match real slugs for the target type.
- FK fields are mutually exclusive per rule row: set `--dataSourceId` for `data_source` targets, `--appId` for `app` targets, `--aiToolId` for `ai_tool` targets. Leave all three null for `settings`, `devtools`, `ai`, `field` targets.

## Critical rules

- **All payload keys are camelCase.** `--roleId`, `--dataSourceId`, `--allowedOperations`, `--roleIds`, `--targetType` — never snake_case. The backend ACL DTOs are camelCase and `GlobalValidationPipe` does NOT transform snake_case → camelCase.
- **One rule per (role × target FK).** A unique database constraint prevents two rules for the same `(tenant, role, dataSource)`, `(tenant, role, app)`, or `(tenant, role, aiTool)`. Attempting to create a duplicate returns a 500 constraint error. Check with `rules list --roleId <id>` first.
- **`targetType` defaults to `data_source`** on `rules create` — always pass it explicitly when creating non-data-source rules to avoid accidentally creating a `data_source` rule with null FK.
- **`--allowedOperations` is comma-separated** on the CLI — it becomes a `string[]` in the request. Spaces around commas are stripped.
- **`--roleIds` is comma-separated** for role queries (same pattern).
- **`--query` must be a JSON string** for role queries — wrap in single quotes: `--query '{"combinator":"and","rules":[{"field":"record_owner","operator":"active_user"}]}'`.
- **Operations are read-only.** You cannot create or modify `core_acl_operation` rows — only a superadmin can. Use `acl operations list` to discover slugs; pass them into `--allowedOperations`.
- **Hierarchy unit delete rejects units with children.** Delete leaves first, then parents.
- **Archive ≠ delete.** `rules update --archived true` soft-disables a rule (the row stays and is hidden from normal list results). `rules delete` hard-removes it. Prefer archive when you may want to restore later.
- **`--targetType` uses underscores** (`data_source`, `ai_tool`), not hyphens.
- **`--restrictionLevel` for role queries uses hyphens** (`read-only`, `not-deletable`), not underscores.
- **Rules of an app's role and of the platform's roles are not yours to change** (409 `ROLE_NOT_EDITABLE`): add a role beside them.
- **Validate then test.** After configuring roles + rules, log in as a user with that role and confirm the access behaves as expected.

## Validate

After authoring, confirm each object landed correctly:

1. **Roles:**
   ```bash
   kiva acl roles list --json            # count matches
   kiva acl roles get --roleId <id> --json   # slug, name, ownership, tenantAppId
   ```

2. **Hierarchy units:**
   ```bash
   kiva acl hierarchy-units list --json          # tree structure
   kiva acl hierarchy-units list --parentId <id> --json  # children of a node
   ```

3. **Role queries:**
   ```bash
   kiva acl role-queries list --roleId <id> --json   # confirm query + restrictionLevel
   ```

4. **Rules:**
   ```bash
   kiva acl rules list --roleId <id> --json       # all rules for the role
   kiva acl rules get --ruleId <id> --json         # confirm allowedOperations, targetType, FK
   ```
   Confirm `allowed_operations` matches the slugs you passed. Check `target_type` is correct and exactly one of `tenant_data_source_id`, `tenant_app_id`, `tenant_ai_tool_id` is set (rest null) for FK-targeted types.

## References

- **[references/operation-catalog.md](references/operation-catalog.md)** — All operation slugs grouped by target type, with display names and intended use.
- **[references/workflow-examples.md](references/workflow-examples.md)** — End-to-end worked example: create two roles with data-source and settings rules, add a role query, validate, and test.
