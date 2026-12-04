# DSQL Query Patterns

## Basic patterns

### Simple select with ordering

```sql
select p.id, p.name, p.status
from base.project p
order by p.created_on desc
limit 25
```

### Filter by current user's own records

```sql
select t.id, t.subject, t.status
from base.task t
where t.record_owner = tenant.current_user_id()
order by t.created_on desc
limit 50
```

### Filter by team membership (show records owned by anyone in my teams)

```sql
select t.id, t.subject
from base.task t
where tenant.user_in_current_teams(t.record_owner)
order by t.created_on desc
```

### Filter by hierarchy scope (records owned by users in my org branch)

```sql
select t.id, t.subject
from base.task t
where tenant.user_in_current_hierarchy_scope(t.record_owner)
```

---

## Join patterns

### Join with `tenant.user` (resolve owner name + email)

```sql
select t.id, t.subject, u.name as owner_name, u.email as owner_email
from base.task t
left join tenant.user u on u.id = t.record_owner
order by t.created_on desc
limit 50
```

### Join with `tenant.enum` (resolve status label and color)

```sql
select t.id, t.subject, e.name as status_label, e.color
from base.task t
left join tenant.enum e on e.id = t.status
order by t.created_on desc
limit 50
```

### Join two data sources

```sql
select t.id, t.subject, p.name as project_name
from base.task t
left join base.project p on p.id = t.project
where t.subject is not null
order by t.created_on desc
limit 50
```

### Join a simple data source's reference (a `text` column)

A custom field of a simple data source reads as `text` (its schema line says `text references …`), while ids are `uuid`. Compare them as they are: DSQL casts the reference where it meets an id, and a stored value that is not a uuid reads as null.

```sql
select n.id, n.subject, c.name as client_name, u.name as owner_name
from crm.note n
left join crm.client c on c.id = n.client
left join tenant.user u on u.id = n.owner
where n.status in (select e.id from tenant.enum e where e.name = 'Open')
limit 50
```

### Same source joined twice (use explicit aliases)

```sql
select c.id, c.name, m.name as manager_name
from crm.contact c
left join crm.contact m on m.id = c.manager
limit 50
```

---

## Aggregate patterns

### Count records by status

```sql
select e.name as status, count(t.id) as task_count
from base.task t
left join tenant.enum e on e.id = t.status
group by e.name
order by task_count desc
```

### Tasks per project with owner name

```sql
select p.name as project, u.name as owner, count(t.id) as task_count
from base.task t
left join base.project p on p.id = t.project
left join tenant.user u on u.id = p.record_owner
group by p.name, u.name
order by task_count desc
limit 25
```

### Sum a numeric field grouped by a category

```sql
select e.name as priority, sum(t.estimated_hours) as total_hours
from base.task t
left join tenant.enum e on e.id = t.priority
group by e.name
order by total_hours desc
```

---

## Date range patterns

### Records created in the last 30 days

```sql
select t.id, t.subject, t.created_on
from base.task t
where t.created_on >= now() - interval '30 days'
order by t.created_on desc
limit 100
```

### Truncated by week (weekly counts)

```sql
select date_trunc('week', t.created_on) as week, count(t.id) as count
from base.task t
where t.created_on >= now() - interval '90 days'
group by week
order by week desc
```

### Filter by a specific date range

```sql
select t.id, t.subject, t.created_on
from base.task t
where t.created_on between '2026-01-01' and '2026-06-30'
order by t.created_on desc
```

---

## CTE patterns

### Tasks with project-level counts

```sql
with task_counts as (
  select t.project, count(t.id) as task_count
  from base.task t
  group by t.project
)
select p.id, p.name, coalesce(task_counts.task_count, 0) as task_count
from base.project p
left join task_counts on task_counts.project = p.id
order by task_count desc
limit 25
```

### Multi-CTE: top assignees this month

```sql
with recent as (
  select t.record_owner, count(t.id) as completed
  from base.task t
  where t.status_slug = 'done'
    and t.updated_on >= date_trunc('month', now())
  group by t.record_owner
)
select u.name, r.completed
from recent r
left join tenant.user u on u.id = r.record_owner
order by r.completed desc
limit 10
```

---

## Performance patterns

Queries time out after 8 seconds. Custom fields of simple data sources are read out of each record's JSON, and every read decompresses the whole record, so on sources with large records (long text, big JSON fields) the number of rows times fields read decides the speed. System columns (`id`, `name`, `created_on`, `last_modified_on`, `record_owner`) are cheap.

### Per-row totals: aggregate once, then join

A subquery that refers to the outer row (a correlated subquery) runs once for every outer row, and reference fields have no index, so each run reads the whole inner source again. With 20k products and 4k ledger entries that is 80M row reads, and the query times out. Aggregate the inner source once with `group by`, then `left join` the result. Use the joined column in both `select` and `where` instead of repeating the subquery.

```sql
-- slow: two subqueries per product, each reading every ledger entry
select p.id, p.name,
  (select sum(l.quantity) from inventory.stock_ledger l where l.product = p.id) as stock
from inventory.product p
where (select sum(l.quantity) from inventory.stock_ledger l where l.product = p.id) > 0

-- fast: one pass over the ledger
with stock as (
  select l.product, sum(l.quantity) as stock
  from inventory.stock_ledger l
  group by l.product
)
select p.id, p.name, coalesce(s.stock, 0) as stock
from inventory.product p
left join stock s on s.product = p.id
where coalesce(s.stock, 0) > 0
limit 50
```

The same applies to `exists` / `not exists` written inside `select`, `case`, `count(*) filter (where ...)` or an `or`: there it runs once per row. Group the inner source once by the reference (e.g. `select v.product, count(*) filter (where v.attribute = 'color') as color_count ... group by v.product`), join it, and test the joined column. A plain `where ... and exists (...)` is fine: Postgres turns it into a join.

### Narrow first, read wide columns last

With `order by … limit`, Postgres computes every selected column for every row before it sorts and cuts. Pick the ids in a CTE, then join back for the columns to show, so they are read only for the rows returned. On 1,000 large records this took a 6-field list from 1.06s to 0.04s (sorted by `created_on`) and to 0.19s (sorted by a custom field).

```sql
with page as (
  select q.id, q.created_on
  from sales.quote_line q
  where q.status = 'Open'
  order by q.created_on desc
  limit 50
)
select w.id, w.product, w.quantity, w.unit_price, w.discount, w.total
from page
join sales.quote_line w on w.id = page.id
order by page.created_on desc
```

### Read only the custom fields you need

List the columns you use instead of `t.*`, and don't read the same field in several expressions when one will do (compute it once in a CTE). This matters most on sources with long text or JSON fields.

### Keep the column side bare

Filters and joins on a bare column can use an index (record ids always have one); a function or cast around the column cannot, and is evaluated for every row.

```sql
-- slow
where date_trunc('month', t.created_on) = '2026-06-01'
join base.project p on p.id::text = t.project
-- fast
where t.created_on >= '2026-06-01' and t.created_on < '2026-07-01'
join base.project p on p.id = t.project
```

### Narrow before text search

`ilike '%x%'` and `lower(t.field) = …` read every row of the source. On large sources, combine them with a cheaper filter (a date range, a status, an owner) so fewer rows are tested.

---

## Custom data source patterns

### Query a simple data source by field slug

```sql
select s.id, s.name, s.email, s.phone
from crm.contact s
where s.email ilike '%@example.com'
order by s.created_on desc
limit 50
```

### Join custom source with base source

```sql
select d.id, d.name as deal_name, c.name as company
from crm.deal d
left join crm.contact c on c.id = d.company
order by d.created_on desc
limit 50
```

---

## AI-assisted patterns

### Natural language → generate only (review before running)

```bash
kiva dsql generate "show me all overdue tasks with their owners and project names"
# Returns: { prompt, query }  — inspect the SQL, then run it manually
```

### Natural language → generate + run in one shot

```bash
kiva dsql ask "how many tasks were completed per project last month?"
# Returns: { prompt, query, data: [...], meta: { count: N } }
```

### Override the DSQL generator agent

```bash
kiva dsql ask "sales pipeline by stage" --agentId <custom-agent-id>
```

---

## Validation checklist

After writing a query, confirm:

- [ ] Every table uses `appSlug.dataSourceSlug` notation
- [ ] Every table has an explicit alias
- [ ] All columns are qualified with an alias in multi-table queries
- [ ] No bare `*` with multiple sources in scope
- [ ] No INSERT/UPDATE/DELETE/DDL
- [ ] Only approved PostgreSQL functions used (no schema-qualified calls)
- [ ] `tenant.*` pseudo-functions used for session-identity filters
- [ ] LIMIT is set (or the default 100 is acceptable)
- [ ] No subquery per outer row for totals or `exists` checks in `select` — aggregate once in a CTE and join
- [ ] Only the needed columns are selected; with `order by … limit` over wide rows, ids are picked first
- [ ] No function or cast around the column side of a filter or join
- [ ] Schema was inspected — field slugs verified

---

## Error reference

| Error | Cause | Fix |
|---|---|---|
| `Unknown field "xyz"` | Field slug doesn't exist on the source | Fetch schema and check exact slugs |
| `Ambiguous column "name"` | Same column name in two joined sources, no alias | Qualify: `t.name`, `p.name` |
| `Unsupported statement` | Non-SELECT SQL (INSERT, UPDATE, etc.) | DSQL is read-only — use SELECT only |
| `Direct table access not allowed` | Physical table name used (`public.tenant_user`) | Use `tenant.user` logical source |
| `Function not supported: md5` | Unsupported Postgres function | Check the approved function list |
| `Query result exceeds max rows` | Result > 1000 rows | Add a LIMIT or aggregate |
| `ambiguous bare *` | `SELECT *` with multiple joined sources | Use `alias.*` or list columns |
| `operator does not exist: uuid = text` (or `text = uuid`) | A `text` value DSQL cannot tell is a reference (a computed expression, a CTE column cast to text) compared with a `uuid` id | Compare the reference column itself (`u.id = n.owner`), or cast the id side: `u.id::text = x.owner_text` (slower: the id index is not used); never `n.owner::uuid` |
| `canceling statement due to statement timeout` | The query ran longer than 8 seconds | Apply the performance patterns above: aggregate once and join, narrow first, read fewer fields, keep the column side bare |
| Schema returns empty `schema` string | Data source exists but is not DSQL-queryable | Use only queryable (non-external) sources |
