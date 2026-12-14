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
    "headers": {"name":"Deal","owner":"Owner","city.name":"City"},
    "booleanLabels": {"true":"Evet","false":"Hayır"}
  }'
```

| Field | Meaning |
|---|---|
| `dataSourceId` | **Required**, a uuid. |
| `format` | `"xlsx"` (default) or `"csv"`. The CSV is UTF-8 with a byte-order mark so Excel reads non-ASCII text. |
| `layout` | Omit for the default layout (the rows' own columns, the record id as `UUID`, a relation's label followed by its other values). `"requested"` writes exactly the columns you asked for in `columns`, one column per requested column or sub-field (`city` alone is one column with its label; `city(id,name)` is two), and the record id only when you ask for it. `requested` needs `columns`. |
| `headers` | Header labels by column path as written in `columns`: `"city"`, `"city.name"`, `"city.country.name"`. A column without a label is headed with its field's name. Each label at most 255 characters. |
| `booleanLabels` | `{"true": "...", "false": "..."}`, each at most 32 characters; default `YES` / `NO`. |

Behaviour:

- **Permission:** the caller needs `view` **and** `export_bulk` on the data source (the single-record `export` is not enough). Denied: **403**. A bad request is **400**; a message like `Invalid export options: format: …` names the field.
- Limits: at most **10,000 rows** (`limit` is capped) and **500 columns**.
- A query without a match writes the header row only.
- Multiple-selection and tag values are written by option name, multiple-user values by user name; numbers (money included) as numbers, durations in hours.
- Date-times are written in the **reader's time zone** (their profile time zone, else their language's default); a date stays its own day. XLSX cells use Excel's built-in date formats; a CSV gets ISO text.
- File name: `<data-source-name>-<yyyymmddThhmmss>.<format>`.

To decide whether to show an Export button, read the data source: `GET /v1/apps/{appSlug}/data-sources/{dataSourceSlug}` answers `data.allowedOperations`, the data source operations the caller may run (`export_bulk` among them).

## Import records or comments from a file

The import is the web app's wizard flow: the file (`.xlsx`, `.xls` or `.csv`, **first sheet only, at most 10,000 data rows**) is uploaded by the wizard first (the API has no upload route), then:

```
GET  /v1/apps/{appSlug}/data-sources/{dataSourceSlug}/import/details?fileName=<name>   # read the file: columns and rows
POST /v1/apps/{appSlug}/data-sources/{dataSourceSlug}/import                          # write it, 201
```

The caller needs the `import` operation on the data source. An unknown file answers **404** `The import file was not found, upload it again`. A UTF-8 CSV without a byte-order mark is read as UTF-8.

Body: `{ "fileName": "<name>", "options": { "fieldMapping": { "<file column>": "<field slug>" }, "fieldOptions": { "<file column>": { "format": [...] } } } }`. A date-time without a zone in the file is read in the **importing user's time zone**; an explicit offset in the cell wins; a `date` field takes the date as written.

### Result

```json
{ "error": [ { "label": "value not read", "error": { "message": "NO: \"Taslak\" is not a record number, the next number was used (rows 3, 4)" } } ],
  "totalSuccessfulRecords": 998, "totalSkippedRecords": 0, "totalWarningRecords": 0, "duplicates": {} }
```

`success` is `false` whenever `error` has entries, even when rows were written; read the counts. Each `error` entry has a `label` and only a `message`. Labels: `value not read` (the cell could not be read for its field type; the row is written with the field empty or its default, or the next autonumber), `row skipped`, `undefined error`, `duplicate entry`, `foreign key constraint fails`. An unreadable cell never fails the whole batch; a batch the database refuses is reported as `Rows from row N on were not written: <reason>`. An import that cannot start answers a finished import's shape with `The import could not start: <reason>`. The response does not echo the file's rows.

### Import comments (notes) to existing records

Send `"options": { "target": "comments", "fieldMapping": {...}, "externalProvider": "kiva-crm" }`. Each row becomes a comment on an **existing** record of the data source (a simple or advanced data source) instead of a new record. The author and date of the source system are kept, and **nobody is notified**; change logging and automations are off.

`fieldMapping` maps file columns to these comment fields (a column mapped to anything else answers **400** `"<x>" is not a comment field, expected one of: …`; one field from two columns also answers 400):

| Field | Required | Meaning |
|---|---|---|
| `record_id` | yes | uuid of the record |
| `message` | yes | the text |
| `id` | no | uuid of the comment; **map it to make the import repeatable** (a comment whose id is already stored is skipped and counted in `totalSkippedRecords`) |
| `parent_id` | no | uuid of a top-level comment of the same record, in the file or already stored (a reply to a reply is refused) |
| `created_by` | no | user uuid; an empty cell leaves the comment without an author; leaving the column unmapped makes the importing user the author |
| `created_on` | no | date-time; unmapped means now |
| `external_id` | no | the id in the source system; stored with `externalProvider` |

Rows that cannot be written are reported as `{"label":"row skipped","error":{"message":"Row 7: …"}}` (row numbers count the header as row 1): no text, `record_id` that is not a record of the data source, unknown user, missing parent, `id` that is not a uuid or repeated in the file.
