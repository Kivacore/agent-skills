---
name: kiva-web-app-webmcp-guide
description: Implement, review, or troubleshoot browser-native WebMCP in a Kiva web app. Use for document.modelContext registration, the required app-wide route tools, route-scoped tools, and discovery from direct browser agents, Kiva Desktop, or an embedded Kiva web shell. Kiva CLI app AI tool definitions and remote MCP servers are separate integrations.
---

# WebMCP for Kiva web apps

Every Kiva web app that implements WebMCP exposes the same three app-wide tools. Add page or business tools where the app needs them. The browser runs the tools in the open app document, with its current router and existing Kiva sign-in.

## Required app-wide tools

| Tool | Input | Successful result |
| --- | --- | --- |
| `list_routes` | `{}` | `{ routes: [{ path, title }] }` for the app's addressable routes. Include detail route templates and localized titles. |
| `get_current_route` | `{}` | `{ path, route, title }` with the actual pathname, matched route template, and localized title. Use `route: null` for an unmatched location. |
| `navigate_to_route` | `{ path }` | `{ path }` with the pathname reached by the existing router. Input is a concrete app pathname with any record ID substituted. |

Register all three at the app root so navigation and discovery work across route changes, including public entry pages where available. Keep the names and field shapes stable across apps. Mark the first two as read-only. Read route metadata from the router rather than maintaining a second route catalog. Skip pathless layouts and catch-all entries. Use pathnames in results and keep authentication query parameters and fragments out of tool responses.

Validate navigation input against the application's router. Accept a root-relative app pathname that exactly matches a registered route. Reject external URLs, protocol-relative paths, unmatched paths, and unsubstituted parameters. Use the existing router so access guards and redirects still apply. Disclose any effect beyond navigation in the description and preserve the app's confirmation flow for consequential routes.

## Register tools in the app

- Reuse the app's router, authenticated client, permissions, queries, and mutation functions. The required navigation tools work without workspace data. Add search or form-opening tools app-wide where the app already offers those capabilities. Register tools for the current record or view only while that page is active.
- Feature-detect `document.modelContext?.registerTool` in the browser. Register in a client lifecycle hook or bootstrap step. Await registration and handle permission errors so the ordinary app remains usable. If `waitForToolsUntil` is available, pass the pending registration promise.
- Pass a registration `AbortSignal` and abort it on unmount or when a route's tool scope changes. Workspace tools wait for the authenticated client and the verified user and tenant for that client. A session or tenant change invalidates prior workspace tools and outstanding work. Keep workspace tools scoped to the current context even if a tool call starts before cleanup.
- Give each tool a stable name, a localized title, and a description that states its scope and effects. Use strict object input schemas with bounds and validate the same rules in the handler. Use explicit query columns and pagination. Return small plain objects and actionable domain errors such as `{ code: 'INVALID_ARGUMENTS', error: 'Use an app pathname.' }`. Apply `untrustedContentHint` to results containing user or third-party content. Keep responses below the Kiva tool adapter's 60,000-character truncation boundary.
- Link the registration and per-call signals for work tied to the current view. Pass the combined signal to cancellable requests and recheck the scope before returning data or applying a change. Preserve existing authorization, review, idempotency, and revision checks.
- Mark every tool that creates, changes, sends, or deletes something with `consequentialHint: true`. Before applying it, show the person the proposed change in the app with Save and Cancel, using the app's existing review and save flow where it has one. KIVA Work Agent lists such a tool on the app's own page as `reviewedInApp` and calls it without asking for its own approval, so this review is the person's only check. Report success after the app's command succeeds. Fail the call with a domain error such as `REVIEW_CANCELED` when the person cancels or leaves the page.

Use the [WebMCP draft](https://webmachinelearning.github.io/webmcp/) for the contract and the [Chrome Imperative API documentation](https://developer.chrome.com/docs/ai/webmcp/imperative-api) for current browser support and registration examples.

## Configure the target host

| Host | Setup |
| --- | --- |
| Direct browser or browser agent | Open the app tab in a browser integration that supports WebMCP. Both shell variables can stay unset. |
| Kiva Desktop | Open the app in a top-level Desktop guest tab. Desktop discovers tools inside that page. Both shell variables can stay unset. `kiva-agent://app` is the Desktop renderer and `kiva-agent://auth/callback` handles sign-in. |
| Kiva web shell embedding a cross-origin app | In the app build, set `VITE_WEBMCP_SHELL_ORIGINS` to the exact trusted shell origins and pass them as `registerTool`'s `exposedTo` option. In the shell build, set `VITE_WEBMCP_APP_ORIGINS` to the exact embedded app origins. The shell delegates the iframe's `tools` feature and calls `getTools({ fromOrigins: [appOrigin] })`, matching each tool to the selected iframe. |

For iframe deployments, use comma-separated HTTPS origins, with ports where applicable. Keep each environment's trust list in deployment configuration. An origin includes the scheme and host, so `https://kiva.work/?canvas=1` has the origin `https://kiva.work`. Keep the app's existing sign-in and `frame-ancestors` permissions in sync with the intended host. Derive `exposedTo` from explicit configuration. Browser referrers, query strings, and incoming messages are insufficient to establish a trusted origin.

Check whether the deployed shell actually embeds Kiva apps. KIVA Work at `kiva.work` opens app links in separate browser tabs: it frames apps only on a KIVA host (`*.kiva.app`, `*.docyrus.app`), which `kiva.work` is not. Setting the two variables alone cannot enable iframe discovery there. The KIVA Work desktop app draws apps itself and needs neither. Consult the [Chrome cross-origin rules](https://developer.chrome.com/docs/ai/webmcp/imperative-api#cross-origin-iframes) and verify browser feature or origin-trial availability on the deployed origins independently of iframe delegation.

## Verify the integration

1. Open the app in a supported browser with shell settings unset. Discover tools with `await document.modelContext.getTools()` in the app document. Exercise all three common tools before and after a route change. Check an unknown route, an external URL, and a detail template without a record ID.
2. For workspace or page tools, exercise sign-out or a tenant switch, route changes during a read, denied access, invalid input, and canceling a pending write. Use a mock or test workspace for writes.
3. For Kiva Desktop or an embedding web shell, call `kiva_webmcp_list` for the selected app item and `kiva_webmcp_call` with the returned handle and arguments. Verify two tabs with different routes return their own data and rediscover after navigation. Check that each consequential tool is listed with `reviewedInApp: true`, that calling it shows the app's review in its tab, and that Cancel fails the call with nothing saved. For iframe configurations, test that denying `tools` or removing the configured exposure blocks shell discovery while the app UI still loads.
