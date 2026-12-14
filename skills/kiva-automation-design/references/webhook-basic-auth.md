# Basic Auth on a webhook trigger

An inbound `webhook` trigger listens on a webhook of the account. A webhook can require **HTTP Basic Auth** from its sender, in addition to the secret token in its URL. Webhooks live at `/v1/dev/webhooks` (scope `Architect.ReadWrite.All` to write, `Architect.Read.All` to read). Basic Auth is for webhooks of type `WEBHOOK` only, not `EMAIL`.

## Turn it on

```bash
# new webhook with Basic Auth; the server generates the username and secret
kiva curl /v1/dev/webhooks -X POST -d '{"name":"orders","auth_type":"basic"}'

# existing webhook (from `kiva automation list-triggers`, or GET /v1/dev/webhooks)
kiva curl /v1/dev/webhooks/<webhookId> -X PATCH -d '{"auth_type":"basic"}'
```

Answer (`data`): `id`, `name`, `type`, `url` (`https://hooks.kiva.app/<id>/<token>`), `auth_type: "basic"`, `auth_username`, `has_auth_secret: true` and, **only in the answer that generated it, `auth_secret`**. The secret is write-only: it is never returned again. Copy it from that answer, or regenerate it.

Body fields (create and update):

| Field | Rule |
|---|---|
| `auth_type` | `"basic"` turns it on and fills a missing username and secret; `null` turns it off and clears both |
| `auth_username` | 1–128 characters, no colon, no control characters; generated when left out |
| `auth_secret` | 16–256 characters; generated when left out |
| `regenerate_auth_secret` | `true` makes a new secret and shows it once; not together with `auth_secret` |

## Errors on save (400)

- `Basic Auth is only available for webhooks of type WEBHOOK.`
- `Basic Auth is off: send auth_type "basic" with the credentials.` (sent `auth_username`/`auth_secret`/`regenerate_auth_secret` while it is off)
- `Send either auth_secret or regenerate_auth_secret, not both.`
- `Turning Basic Auth off takes no credentials.` (`auth_type: null` sent with a username, secret or `regenerate_auth_secret`)

## What the sender does

```bash
curl -u '<auth_username>:<auth_secret>' -X POST 'https://hooks.kiva.app/<id>/<token>' \
  -H 'content-type: application/json' -d '{"event":"order.paid","order_id":"SO-1042"}'
```

Missing or wrong credentials answer **401** with `WWW-Authenticate: Basic realm="webhook", charset="UTF-8"` and the same message as any other failed webhook lookup (`Webhook authentication failed.`), so the answer does not say which check failed. The `Authorization` header is never kept in the stored delivery, the headers the nodes see, or the logs. Signature checks (`encryption_method`, `signing_key`, `signature_param`) work as before and can be combined with it.

Changing a webhook's credentials takes effect at once: update the sender before you regenerate.

## App-event triggers: one connection only

An `app-event` trigger (a connector's webhook event) normally runs for the deliveries of every connection of that provider in the account. To limit it to one connection (for example one store), set `tenant_connection_id` through `--data`:

```bash
kiva automation create-trigger --appSlug crm --automationId <id> --type app-event \
  --dataProviderId <provider-id> --dataProviderWebhookId <event-id> \
  --data '{"tenant_connection_id":"<connection-id>"}' --json
```

It must be a live connection of this account to the provider of the trigger's event, else **400**. `null` runs it for every connection.
