# Export and import of records

## Export a list to Excel or CSV

```
POST /v1/edge/run/query-export        (scope: DS.Read.All)
```

The body is the same query payload as the list endpoint (`columns`, `filters`, `filterKeyword`, `orderBy`, …, see `data-source-query-guide.md`) plus the data source id and export options. The answer is the **file** (`Content-Disposition: attachment`), not JSON.

```bash
curl -X POST "$API/v1/edge/run/query-export" -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -o deals.csv -d '{
    "dataSourceId": "<data-source-uuid>",
    "columns": "name,amount,stage,owner(name),city(id,name)",
    "filters": {"combinator":"and","rules":[{"field":"stage","operator":"=","value":"won"}]},
    "format": "csv",
    "layout": "requested",
    "headers": {"name":"Deal","owner.name":"Owner","city.name":"City"},
    "booleanLabels": {"true":"Evet","false":"Hayır"}
  }'
```

| Field | Meaning |
|---|---|
| `dataSourceId` | **Required**, a uuid. |
| `format` | `"xlsx"` (default) or `"csv"`. The CSV is UTF-8 with a byte-order mark so Excel reads non-ASCII text. |
| `layout` | Omit for the default layout (the rows' own columns, the record id as `UUID`, a relation's label followed by its other values). `"requested"` writes exactly the columns you asked for in `columns`, one column per requested column or sub-field (`city` alone is one column with its label; `city(id,name)` is two), and the record id only when you ask for it. `requested` needs `columns`. |
| `headers` | Header labels by column path as written in `columns`: `"city"`, `"city.name"`, `"city.country.name"`; `owner(name)` is the key `owner.name`. A column without a label is headed with its field's name. Each label at most 255 characters. |
| `booleanLabels` | `{"true": "...", "false": "..."}`, each at most 32 characters; default `YES` / `NO`. |

Behaviour:

- **Permission:** the caller needs `view` **and** `export_bulk` on the data source (the single-record `export` is not enough). Denied: **403**. A bad request is **400**. Every error message starts with `Query failed: ` (also the 403 and the 400s), e.g. `Query failed: Invalid export options: format: …`.
- Limits: at most **10,000 rows** (`limit` is capped) and **500 columns**.
- A query without a match writes the header row only.
- Multiple-selection and tag values are written by option name, multiple-user values by user name; numbers (money included) as numbers, durations in hours.
- Date-times are written in the **reader's time zone** (their profile time zone, else their language's default); a date stays its own day. XLSX cells use Excel's built-in date formats; a CSV gets text: `YYYY-MM-DD` for dates and `YYYY-MM-DD HH:MM:SS` for date-times (reader's zone). A CSV text cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading apostrophe, so Excel does not run it as a formula.
- File name: `<data-source-name>-<yyyymmddThhmmss>.<format>`.

To decide whether to show an Export button, read the data source: `GET /v1/apps/{appSlug}/data-sources/{dataSourceSlug}` answers `data.allowedOperations`, the data source operations the caller may run (`export_bulk` among them).

## Import records or comments from a file (web app only)

**Import is available in the web app's import wizard only; an agent or app cannot call it with an API token.** The import routes are hidden from the public API and refused for app tokens, and the file is read from a staging area that only the wizard writes (the API has no upload route). Do not plan an API-driven import: for bulk loads from code, create records through the item routes. This section only describes what the wizard accepts and reports, so you can explain it to a user.

- Files: `.xlsx`, `.xls` or `.csv`, **first sheet only, at most 10,000 data rows**; a UTF-8 CSV without a byte-order mark is read as UTF-8. The user needs the `import` operation on the data source.
- A date-time without a zone in the file is read in the **importing user's time zone**; an explicit offset in the cell wins; a `date` field takes the date as written.
- An unreadable cell never fails the whole batch.

### What a records import reports

`{ error: [...], totalSuccessfulRecords, totalWarningRecords, duplicates, ... }`. `success` is `false` whenever `error` has entries, even when rows were written; read the counts. Each `error` entry is `{ "label", "error": { "message" } }`. The list of labels is open-ended; the common ones are `value not read` (the cell could not be read for its field type: the row is written with the field empty or its default, or the next autonumber), `row skipped`, `relation not resolved`, `update on unique fields not supported`, `autonumber counter not moved` / `autonumber counter not advanced`, `duplicate entry`, `foreign key constraint fails` and `undefined error`. A batch the database refuses is reported as `Rows from row N on were not written: <reason>`; an import that cannot start answers `The import could not start: <reason>`. The response does not echo the file's rows.

### Comment (note) import

The wizard can write a file's rows as comments on **existing** records (simple or advanced data sources) with `options.target = "comments"`. Author and date of the source system are kept, nobody is notified, and change logging and automations are off. File columns map to `record_id` and `message` (required) and `id`, `parent_id`, `created_by`, `created_on`, `external_id` (optional; map `id` so the same file can be imported again, an already stored id is skipped). The result has `error` entries like `{"label":"row skipped","error":{"message":"Row 7: …"}}` (the header is row 1) and, **only for comment imports**, `totalSkippedRecords` (comments already stored) next to `totalSuccessfulRecords`. A reply attaches to a top-level comment of the same record; a reply to a reply is refused.
