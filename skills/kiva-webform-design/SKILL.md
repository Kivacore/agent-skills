---
name: kiva-webform-design
description: Use when designing, publishing, embedding, or testing a generic KIVA webform in Webforms Studio or with kiva studio. Covers public intake, contact, lead, and survey forms, data-source binding, builder schema and options, hosted links, CAPTCHA, server submissions, and submission-triggered automations.
---

# KIVA Webform Design

Design a generic KIVA webform in Webforms Studio or with `kiva studio`. A completed submission creates a record in the bound data source or, for an unbound form, in the tenant's webform records. Either can trigger an automation.

## Workflow

1. **Confirm the destination.** For a bound form, identify the app and data source and list its fields. Map every question except Sections and internal fields to its own writable column: set the child's `sourceFieldId` to the column ID, or give the question the column's slug. Studio won't activate a bound form with an unmapped question, and the queue rejects answers it can't map. For an unbound form, choose stable slugs and review responses in Studio's per-form Submissions view.

   ```bash
   kiva auth who --json
   kiva apps list --json
   kiva studio list-fields --appSlug crm --dataSourceSlug leads --json
   ```

2. **Design and validate.** Use separate `schema` and `options` documents. Follow the [builder specification](references/webform-design-schema.md) and check renderer support for the fields and layout you choose.
3. **Create and verify.** Use [Create a webform](#create-a-webform), then read back the design and binding with `get-webform`. Draft is `0`, active is `1`, and inactive is `2`. Publish when the form is ready for respondents.
4. **Share.** Copy the hosted link from **Publish** and the website embed from **Preview** (`#preview`). The hosted page uses `/w/<workspaceSlug>/<formSlug>` when both slugs exist, or `/s/<formId>/<formToken>` using the paired webhook's short ID and token. See [publishing and embed](references/webform-model-and-submission.md#publishing-and-embed) for the API handles and address behavior.
5. **Test the respondent journey.** Open the live page or the embed on an allowed website, complete the CAPTCHA, submit, and verify the queued record. For a server integration, use the form's [server-to-server URL](references/webform-model-and-submission.md#server-to-server-submission).

## Builder schema specification (read when authoring JSON)

Use the [Webforms builder specification](references/webform-design-schema.md) when authoring Studio-compatible JSON.

1. Read [references/webform-design-schema.md](references/webform-design-schema.md) for `schema`, `options`, all 30 palette field types, validation tokens, value shapes, Studio-side `json_schema`, submission behavior, and renderer compatibility notes.
   These are webform question types, not data source field types: for example, bind a `field-percent` question to a `number` column, since a data source has no percent type.
2. Validate the two persisted documents independently with [references/schemas/webform-builder.schema.json](references/schemas/webform-builder.schema.json) and [references/schemas/webform-options.schema.json](references/schemas/webform-options.schema.json). The same Draft 2020-12 schemas are served at their `$id` URLs, such as `https://webforms.kiva.app/schemas/webform-builder.schema.json`, for validators that resolve `$id` or `$ref` over HTTP.
3. Use [references/schemas/webform-design-output.schema.json](references/schemas/webform-design-output.schema.json) only for a documentation/test wrapper containing both documents; the API stores them as separate properties.
4. Validate the public POST wrapper with [references/schemas/webform-submission-envelope.schema.json](references/schemas/webform-submission-envelope.schema.json), then check `data` against the intended field slugs and values. See [derived schemas](references/webform-design-schema.md#9-derived-json_schema) before using `json_schema` for local validation.
5. Use [references/examples/webform-design.full.example.json](references/examples/webform-design.full.example.json) as the exhaustive palette example. Reduce it to the fields the user needs; do not copy unrelated fields into a production form.

The native builder shape is `{ "version": 1, "children": [{ "type", "field", "sourceFieldId"?, "enumOptions"?, "layout" }] }`. The runtime supplies the submit button and CAPTCHA.

## Command cheat-sheet

Use `--appId` or `--appSlug` to resolve a data-source slug. Write commands accept camelCase flags and JSON input via `--data` or `--from-file`. Flags override matching JSON fields.

Use the admin UUID for `get`, `update`, and `delete`. The optional public slug belongs to a brand workspace. `list-webforms` can filter by data source.

### Create a webform

```bash
kiva studio create-webform --appSlug crm --dataSourceSlug leads \
  --name "Website lead form" --status 0 \
  --schema '{"version":1,"children":[
    {"type":"field-text","field":{"id":"lead-name","name":"Name","slug":"name","type":"field-text","validations":["required"]},"layout":{"colSpan":1,"rowSpan":1}},
    {"type":"field-email","field":{"id":"lead-email","name":"Email","slug":"email","type":"field-email","validations":["required"]},"layout":{"colSpan":1,"rowSpan":1}}
  ]}' --json
# Capture data.id (the admin UUID) for subsequent commands.
```

For a bound form, map each question to a destination column by ID. Take each column's `id` from `list-fields` and put it in the question's `sourceFieldId`. The answer slug can then differ from the column slug:

```bash
kiva studio create-webform --appSlug crm --dataSourceSlug leads \
  --name "Website lead form" --status 0 \
  --schema '{"version":1,"children":[
    {"type":"field-text","field":{"id":"lead-name","name":"Your name","slug":"your_name","type":"field-text","validations":["required"]},"sourceFieldId":"<id of the name column>","layout":{"colSpan":1,"rowSpan":1}},
    {"type":"field-email","field":{"id":"lead-email","name":"Work email","slug":"work_email","type":"field-email","validations":["required"]},"sourceFieldId":"<id of the email column>","layout":{"colSpan":1,"rowSpan":1}}
  ]}' --json
```

Give every question except Sections and internal fields its own writable column. If any child has `sourceFieldId`, the others are still matched by slug, so set it on all of them to avoid mixing.

- Create requires `name`, a JSON object for `schema`, and an explicit `status` (0, 1, or 2). The Webforms Studio UI defaults to draft.
- Binding via `dataSourceId` is optional and create-only. Use `--dataSourceSlug` with the app selector to resolve it. Recreate the form to change the destination data source.
- In `--data` or `--from-file`, use `dataSourceId` and `options`. The corresponding options flag is `--webformOptions`. Use a JSON payload for API fields with no dedicated flag, such as `slug`, `tenantBrandId`, and `allowedOrigins`.

### Manage and inspect

```bash
kiva studio list-webforms --appSlug crm --dataSourceSlug leads --json
kiva studio get-webform --webformId <id> --json
kiva studio update-webform --webformId <id> --status 1 --json
```

To list forms, pick the endpoint by who reads the result. See [listing webforms](references/webform-model-and-submission.md#listing-webforms):

- `GET /v1/dev/webforms` (what `list-webforms` calls) is the Studio admin list. Each row carries the form's public ID and token (`form_id`, `form_token`, `form_url`, `form_submit_url`), so handle it as a secret. It includes archived forms.
- `GET /v1/webforms` is a token-free list of live forms for any signed-in member. It has no tokens, form URLs, embed code, or keys. Use it to show or pick forms outside Studio.

Updates are partial. Confirm `name`, `status`, `schema`, `options`, and `tenant_data_source_id` in the returned record. For a bound form, cross-check each question's `sourceFieldId` or slug with `list-fields`. Keep existing slugs and choice IDs stable to preserve response mappings.

## Test

1. For a respondent test, open the live hosted page or the embed on an allowed origin. Complete the CAPTCHA and submit a uniquely identifiable response on a test form. An accepted submission is queued for record creation. An empty `data` ping stores no record.
2. Verify a bound submission in the destination data source after the queue processes it.

   ```bash
   kiva ds list crm leads --columns "name,email" \
     --filters '{"rules":[{"field":"email","operator":"=","value":"jane@example.com"}]}' --json
   ```

   For an unbound form, use the per-form Submissions view or `kiva curl "/v1/webforms/<webformId>/items"`.
3. If the form is connected to an automation, verify a run for the test submission. Use **kiva-automation-design** to configure a `webform` trigger.

## References

- **[references/webform-design-schema.md](references/webform-design-schema.md)** — Authoritative Webforms builder specification: persisted `schema` and `options`, all 30 palette types, validation/value contracts, derived `json_schema`, submission envelope, round-trip rules, and current renderer compatibility gaps.
- **[references/schemas/webform-builder.schema.json](references/schemas/webform-builder.schema.json)** — Draft 2020-12 schema for the persisted builder `schema` document.
- **[references/schemas/webform-options.schema.json](references/schemas/webform-options.schema.json)** — Draft 2020-12 schema for normalized persisted `options`.
- **[references/schemas/webform-design-output.schema.json](references/schemas/webform-design-output.schema.json)** — Documentation wrapper that references both persisted-document schemas.
- **[references/schemas/webform-submission-envelope.schema.json](references/schemas/webform-submission-envelope.schema.json)** — Static schema for `{ data, captchaToken? }`, including the legacy token alias.
- **[references/examples/webform-design.full.example.json](references/examples/webform-design.full.example.json)** — Complete example containing every native builder palette type.
- **[references/webform-model-and-submission.md](references/webform-model-and-submission.md)** — Backend webform model, CLI/API casing, public submission flow, bound vs unbound record mapping, publishing, CAPTCHA, server submission, and automation linkage. For the current builder-generated JSON shape, defer to `webform-design-schema.md`.
- **kiva-data-source-design** — the data source the form writes into (its field slugs = the form field slugs). **kiva-automation-design** — the `webform` trigger that fires on submission. **kiva-cli-app** — CLI command index; `kiva studio …-webform --help` for flags.
