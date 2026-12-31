# Sign-in and live data

For a Neutralino executable, use the same client discovery and data reads below. Follow the [desktop guide](neutralino-desktop.md#configure-the-client) for origin registration and device sign-in.

## Choose the public client in the right environment

```sh
kiva env which --format json
kiva apps list-api-clients --format json
```

Read the API base URL and tenant from the active CLI context. To narrow the list to an app, add `--app-slug <slug>`. Present the client name, public `client_id`, assigned app(s), authorized redirect URIs and relevant scopes. Reuse a client the user already selected. If listing fails, verify login, active environment and CLI command support with `kiva apps list-api-clients --help`. An endpoint error in one environment is different from a successful empty list.

Set `meta[name=kiva-api-url]` on **every page** to the chosen API origin. Set `meta[name=kiva-client-id]` everywhere to the chosen public client ID, or leave it blank and enter the ID through Atlas → Sign in with KIVA → Connection settings. A browser client uses authorization code with PKCE. Keep client secrets, CLI tokens and stored browser credentials out of the deliverable.

For browser PKCE, register the exact URL obtained from `new URL('./index.html', location.href).href` on either app page. For a local server that might be `http://127.0.0.1:8000/index.html`; for a deployment it might be `https://example.org/tools/atlas/index.html`. Scheme, hostname, port, folder and filename matter. A registration for `localhost` does not cover `127.0.0.1`. Use the existing registered URI when practical. When a registration change is needed, identify the chosen client and exact URI before making a change within the user's authorization. A loopback HTTP origin or HTTPS enables Web Crypto. Opening the HTML from disk is useful only for the signed-out directory where the browser permits external modules.

## Share a same-tab session

The [callback page](../assets/country-atlas/index.html) and [sibling bootstrap](../assets/country-atlas/capitals.html) implement the following contract:

The snippet mirrors the starter’s scope list. When provisioning a client for a one-source app, choose the exact `DS.Read.<ScopeSlug>` grant from the tenant catalog and update the scope list on both pages. [OAuth2 app and scope workflow](../../kiva-api-dev/SKILL.md#oauth2-apps-clients-and-scopes)

```js
const callback = new URL('./index.html', location.href);
const storageKey = 'kiva:country-atlas:' + apiUrl + ':' + callback.pathname;
const id = sessionStorage.getItem(storageKey) || configuredId;
// If id is empty, show the configuration UI before constructing a manager.
const manager = new AuthManager({
  apiUrl, clientId: id, callbackPath: callback.pathname, redirectUri: callback.href,
  forceMode: 'standalone',
  scopes: ['openid', 'User.Read', 'DS.Read.All', 'offline_access'],
  tokenStorage: new BrowserOAuth2TokenStorage(sessionStorage, storageKey + ':' + id)
});
```

- Keep a stable suite namespace for related pages. A new unrelated suite can choose its own name. Preserve the existing namespace on upgrades. The API URL, canonical callback path and client ID separate different sessions.
- Before calling `manager.signIn()`, store the chosen public ID under `storageKey` so the callback can recover the right client. Subscribe to manager status and render from `manager.getClient()`. Await `initialize()` on each page load, including the callback. On client changes, unsubscribe and destroy the previous manager first.
- Let the SDK create and verify PKCE/state, exchange the code, restore the initiating page and manage bearer tokens and refresh. Request the minimum scopes required. The sample uses the listed data-read and identity scopes and requests `offline_access` for refresh. Surface denial, invalid redirect and callback errors and offer sign-in again.
- Sign out with `manager.signOut()`, discard protected rows, and recheck auth when coming back from the browser history cache. The starter reloads on a persisted `pageshow`. A regular reload retains this tab's session. This design promises same-origin navigation in the same tab. A new tab is a separate session-storage context.

## Discover the route and read all intended rows

```sh
kiva ds get base country --format json
kiva ds list base country --columns 'id,name,iso2,capital,region,currency' --limit 2 --full-count --format json
```

In the Atlas example, `base.country` maps to `GET /v1/apps/base/data-sources/country/items`. The former guess `dataset.country` returned 404 on Alpha. For a new app, look up the actual app slug, data source and fields. Check the selected environment, tenant and the current browser user's access. CLI discovery can use a different identity from the browser.

Use the authenticated client's `get(path, query, { signal })`. Validate the `data` array, request only needed columns, and page in stable `id` order. On the tested Alpha directory the API capped pages at 100. A single `limit=300` missed rows. Atlas requested 100 at offsets 0, 100 and 200 for the observed 250 records. Set the page size within the service's verified cap and stop on a short **raw** page, before filtering malformed rows. When available, compare the final count with the independent `meta.total`. Capital Cards intentionally requests a bounded set of 24 rows and skips rows without capitals.

Keep loading, empty workspace, no search results, network/permission error with retry, and signed-out sample states distinct. Abort in-flight requests on an auth change or unmount, and render results only for the current client and request. On 401/403 check sign-in, scopes and access to the data source. On 404 check the exact environment and app/data-source slugs. Show a live-data failure clearly instead of substituting sample rows under a workspace label.
