# Form rules of a data source

A form's layout holds its own actions (`fieldActions`, `formActions`). A data source can also hold **form rules**: they run in **every form of the data source**, before the form's own actions. Use one when the behavior belongs to the data ("when Status becomes Won, show Contract date and require it"), not to one form.

There is no CLI command yet; use `kiva curl`. A rule is saved as a whole: the trigger, its blocks and their conditions in one call.

```bash
R=/v1/dev/apps/<appId>/data-sources/<dataSourceId>/form-rules
kiva curl $R                                    # the account's own rules, oldest first
kiva curl $R -X POST -d "$(cat rule.json)"      # 201, answers the stored rule with its ids
kiva curl $R/<ruleId> -X PUT -d "$(cat rule.json)"
kiva curl $R/<ruleId> -X DELETE                 # 204
```

## The rule

```jsonc
{
  "triggerType": "fieldOnChange",
  "triggerSourceFieldId": "<id of the Status field>",  // fieldOnChange only
  "status": 1,                                         // 1 active, 0 off
  "blocks": [
    {
      "name": "Won",
      "actions": [],                                   // steps that always run
      "items": [
        {
          "condition": {
            "combinator": "and",
            "rules": [{ "field": "status", "operator": "=", "filterType": "LIST", "value": [{ "id": "<option id>", "name": "Won" }] }]
          },
          "actions": [
            { "selected_field": "<id of Contract date>", "formulaType": "hidden", "booleanValue": false },
            { "selected_field": "<id of Contract date>", "formulaType": "required", "booleanValue": true }
          ]
        }
      ],
      "elseActions": [
        { "selected_field": "<id of Contract date>", "formulaType": "hidden", "booleanValue": true }
      ]
    }
  ]
}
```

- **`triggerType`**: `fieldOnChange`, `formOnLoad`, `formBeforeSubmit`, `formAfterSubmit`.
- **Steps and the trigger name fields by id; conditions name them by slug.** Both come from `kiva studio list-fields`.
- Blocks run in the order they are sent. In a block the plain `actions` run first, then the steps of **every** item whose condition holds, and `elseActions` when none does. An item without a condition, or a block without conditions, has no else case.
- An option in a condition is its id, as `[{ "id", "name" }]`, never its label alone.
- The part of a field that holds several values is named `<fieldId>_<part>`: `_currency` (money), `_country` (phone), `_html` (rich email text), `_secondary`, `_description`, `_followup_date` (status).

| `formulaType` | Does | Setting |
|---|---|---|
| `static` | writes a value; empty clears the field | `static__inner` |
| `dynamic` | writes the result of a formula (JSONata) | `dynamic` |
| `label` | changes the label to the result of a formula | `dynamic` |
| `hidden` | hides (`true`) or shows (`false`) the field | `booleanValue` |
| `readOnly` | locks or unlocks it | `booleanValue` |
| `required` | makes it required or optional | `booleanValue` |
| `disable` | disables or enables it | `booleanValue` |

## Changing a rule

`PUT` **replaces** the rule. Read it first, change it and send all of it back:

- blocks and items sent **with their `id`** are kept, those without one are new, and those left out are **deleted**;
- send the `lastModifiedOn` you read. When somebody changed the rule since then the answer is **409** `This rule was changed after you opened it. Reload it and try again.` and nothing is written.

## What is refused

**400** names the place, e.g. `blocks[0].actions[1].selected_field is not a field of this data source`: an unknown trigger or step, a field the data source does not have, an `id` in a new rule, and a step that writes a value (`static`, `dynamic`) under `formAfterSubmit`, because the record is already saved then.

## Limits

- An account sees and changes only its own rules, also on a data source it shares with others (404 for another account's rule). Rules do not travel with a shared app.
- **Older form screens run less:** only `fieldOnChange` rules, and of a block only its plain steps and the items whose condition holds. They fail to open on a condition operator they do not know, so keep to `=`, `<>`, `<`, `<=`, `>`, `>=`, `like`, `not like`, `starts with`, `ends with`, `empty`, `not empty`, `true`, `false`, `active_user`.
- Rules shape the form on the screen. They are no server-side check: a write through the API does not run them.
