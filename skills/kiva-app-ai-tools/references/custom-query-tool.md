# `custom_query` tool

Runs a **read-only** SQL `SELECT` you hand-write, rendered from a Handlebars template with the LLM's arguments and tenant/user context. Use when a single data source query isn't enough — joins, aggregations, window functions, CTEs.

Write the query in **DSQL** (`dsql_query`): logical `appSlug.dataSourceSlug` tables, as in **kiva-dsql-query-design**. The template is compiled once, rendered per call, then run by the DSQL runner, which applies the user's access rules, runs read-only, and times out after 8 seconds. `custom_query_sql_query` is the legacy raw-SQL form (physical tables, same 8-second timeout); use it only to maintain old tools, and `dsql_query` wins when both are set. Either way the query is wrapped as `SELECT * FROM (<your sql>) _q LIMIT <limit> OFFSET <offset>`. Result returned to the LLM:

```json
{ "type": "custom_query_result", "data": [ /* rows */ ], "meta": { "count": <n> } }
```

The tool runs every time the agent calls it, so it must stay fast. Write the SQL with the performance patterns of **kiva-dsql-query-design** (aggregate once and join, narrow first, read only the fields you need). When you test it, if a run takes more than 5 seconds, rewrite it (at most twice) before saving; don't add separate timing runs.

## Config fields

| Flag | Key | Required | Meaning |
| --- | --- | --- | --- |
| — (`--from-file` / `--data` only) | `dsql_query` | **Yes**, or the legacy key below | Handlebars-templated DSQL `SELECT`. There is no convenience flag; put it in the JSON payload. |
| `--customQuerySqlQuery` | `custom_query_sql_query` | Legacy | Handlebars-templated raw-SQL `SELECT`, for old tools only. |
| `--inputJsonSchema` | `input_json_schema` | **Yes** | LLM argument schema. The model may also supply `limit`/`offset` (numbers) — include them in the schema if you want the model to page; otherwise they default to limit 1000 (max 50000), offset 0. |
| `--customQueryFilters` | `custom_query_filters` | No | Author "inline" filters exposed as `{{FILTERS.<field>}}`; the LLM cannot override a field an inline filter already claims. |

## Template variables

| Variable | Value |
| --- | --- |
| `INPUT` | The LLM's validated arguments object. `{{INPUT.customerId}}`. |
| `FILTERS` | Merged inline + LLM filters keyed by field → `{ operator, field, value }`. `{{FILTERS.status.value}}`. |
| `TENANT_ID`, `TENANT_SCHEMA` | Current tenant id / schema name. |
| `USER_ID`, `USER_EMAIL`, `USER_FIRSTNAME`, `USER_LASTNAME`, `USER_FULLNAME` | The acting user. |
| `{{q <value>}}` helper | Renders a **safe single-quoted SQL string literal**, or `NULL` for null/undefined. |

## SQL-injection contract (read carefully)

Inputs are sanitized by doubling single quotes only. That is **only** safe when every interpolated value is a quoted string literal. Two safe forms:

```sql
WHERE name = '{{INPUT.name}}'      -- explicit quotes
WHERE name = {{q INPUT.name}}      -- q helper quotes + handles NULL
```

**Never** bare-interpolate identifiers, numbers, or operators (`WHERE id = {{INPUT.id}}`, `SELECT {{INPUT.col}} …`, `ORDER BY {{INPUT.sort}}`). The read-only transaction limits blast radius (no writes/DDL) but does **not** stop data exfiltration via crafted input. For numeric inputs, validate the range/`type` in `input_json_schema` and still wrap or cast explicitly.

## Example: `revenue_by_month`

`revenue-by-month.json`:

```json
{
  "name": "Revenue by month",
  "key": "revenue_by_month",
  "type": "custom_query",
  "description": "Total paid invoice revenue grouped by month for a given year. Pass the 4-digit year.",
  "input_json_schema": {
    "type": "object",
    "properties": { "year": { "type": "integer", "minimum": 2000, "maximum": 2100 } },
    "required": ["year"]
  },
  "dsql_query": "select date_trunc('month', i.paid_on) as month, sum(i.amount) as revenue from finance.invoice i where i.status in (select e.id from tenant.enum e where e.name = 'Paid') and i.paid_on >= make_date({{q INPUT.year}}::int, 1, 1) and i.paid_on < make_date({{q INPUT.year}}::int + 1, 1, 1) group by 1 order by 1"
}
```

```bash
kiva apps ai-tools create --appSlug finance --from-file revenue-by-month.json
```

Note `{{q INPUT.year}}::int`: the value is rendered as a quoted literal then cast, never bare-interpolated. The year filter is a date range on the bare `paid_on` column rather than `extract(year from i.paid_on) = …`, so the column is not computed for every row (see the performance patterns in **kiva-dsql-query-design**). Tenant scoping and access rules are applied by DSQL; don't add a tenant filter.
