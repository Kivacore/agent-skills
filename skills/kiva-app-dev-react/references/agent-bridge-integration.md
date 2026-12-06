<!--
Agent bridge integration for `@kivacore/signin` — making an embedded KIVA app
navigable and drivable by the host's agents (today, the shell's Support Agent).
Source of truth: `kiva-devkit/packages/signin` (core/agent-bridge.ts,
core/auth-manager.ts, hooks/use-host-messages.ts, types.ts). For all other host
messaging (host navigation, notifications, route sync, navigation requests) see
`host-communication-integration.md`. Refresh this file if the package changes.
-->

# Agent Bridge Integration (`@kivacore/signin`)

Make an embedded KIVA app **reachable by the host Agent**: the KIVA shell's Support Agent
can then guide users *through* the app — point at, annotate, and click real in-app
controls, and navigate the app to its own pages. This is the **app side only**; the host
shell already ships the other end.

The bridge is **iframe-mode only** and a **no-op in standalone / React-Native modes**. It is
strictly **opt-in** — bumping the package version does nothing until you set
`enableAgentBridge`.

## How it works (1-minute model)

The shell embeds apps as cross-origin `<iframe>`s. Its agents run in the shell and cannot
read from or draw into a cross-origin iframe, so a small runtime in `@kivacore/signin`
(`AgentBridge`) runs **inside the app** and talks to the host over the same
origin-validated `postMessage` channel used for auth.

```text
app  → host :  agent:elements   { path, elements: [{ id, label, tag }] }  (auto-scanned from the DOM)
app  → host :  agent:routes     { routes: [{ path, label }] }             (declared by the app)
host → app  :  agent:scan       re-request inventory + routes
host → app  :  agent:point      { id, click?, message? }  → scroll, highlight, annotate, (click)
app  → host :  agent:point-ack  { id, ok }
host → app  :  navigation       { url }  → app navigates its own router (for declared routes)
```

The host namespaces in-app element ids with an `app:` prefix and turns declared routes into
`/apps/<slug>/<path>` deep links. **You never deal with the prefix or the deep-link path** —
that's host-side. Your job is the three steps below.

## Prerequisites

- The app renders `<KivaAuthProvider>` from `@kivacore/signin` at its root.
- Package versions:
  - Elements / point / click: **`>= 0.13.0`**.
  - **Routes**: **`>= 0.14.0`**.
  - The **Agent names** in this file come with the first release after **0.22.0**, which
    renamed the bridge (a breaking change).
- The app actually runs **embedded** in the shell (iframe mode). The bridge is a no-op in
  standalone / RN — that's expected.

### Signin 0.22 and older: the Guidy names

Until that release, the same bridge is called **Guidy**. Use the names the installed package
has — check with `grep -l enableAgentBridge node_modules/@kivacore/signin/dist/*.d.ts`:

| Agent name (after 0.22)   | Guidy name (0.22 and older) |
| ------------------------- | --------------------------- |
| `enableAgentBridge`       | `enableGuidyBridge`         |
| `agentRoutes`             | `guidyRoutes`               |
| `useKivaAgentRoutes`      | `useKivaGuidyRoutes`        |
| `setAgentRoutes`          | `setGuidyRoutes`            |
| `AgentRoute`, `AgentElement`, `AgentBridge` | `GuidyRoute`, `GuidyElement`, `GuidyBridge` |
| `agent:*` messages        | `guidy:*` messages          |
| reserved id prefix `agent-bridge-` | reserved id prefix `guidy-` |

The KIVA shell speaks both, so an app works with either. Upgrading is the rename above and
nothing else.

---

## Step 1 — Opt in (`enableAgentBridge`, required)

Set the boolean prop. This is the entire activation; the bridge auto-starts in iframe mode,
scans the DOM, pushes the inventory, and handles host commands.

```tsx
<KivaAuthProvider apiUrl={apiUrl} clientId={clientId} enableAgentBridge>
  <App />
</KivaAuthProvider>
```

Once running, the bridge:

- **Scans the live DOM** for `<a id>` / `<button id>` elements and pushes the inventory
  (`agent:elements`) to the host on mount, on route change (`popstate` / `hashchange`), and
  on DOM mutation (debounced ~250 ms via a `MutationObserver` watching `id`, `hidden`,
  `aria-label`, `title`, `style`).
- **Answers `agent:scan`** by re-posting elements + routes (recovers from a late host mount
  that missed the proactive push).
- **Executes `agent:point`**: scrolls the target into view, highlights it (~5.2 s pulsing
  blue outline it draws itself), optionally shows an annotation bubble (`message`), and — if
  `click: true` — calls the real element's `.click()` after ~450 ms (so the highlight is seen
  first), then replies `agent:point-ack { id, ok }`.

Without this flag the app is invisible to the host Agent.

## Step 2 — Make controls targetable (required for point / click)

The scan only collects elements that are **all** of:

1. **`<a>` or `<button>`** (a `div[role=button]` is *not* scanned),
2. **visible** — non-zero box, not `display:none` / `visibility:hidden`,
3. carry a **stable `id`**, and
4. expose an **accessible label** — `aria-label` → trimmed text content → `title`
   (first non-empty wins).

Ids beginning with `agent-bridge-` are reserved for the bridge's own highlight and bubble and
are skipped; duplicate ids are de-duped (first wins).

```tsx
<button id="new-lead">New Lead</button>                                   {/* ✅ id + text label */}
<button id="save-record" aria-label="Save record"><SaveIcon /></button>   {/* ✅ icon-only needs aria-label */}
<a id="reports-link" href="/reports">Reports</a>                          {/* ✅ anchor with label */}
<button>New Lead</button>                                                 {/* ❌ no id → invisible */}
<div id="new-lead" role="button" onClick={…}>New Lead</div>               {/* ❌ not an <a>/<button> */}
```

Guidelines:

- **Ids must be stable across renders** — the model references a control by id between
  turns; a regenerated/random id breaks targeting.
- **Ids must be unique** — duplicates are ambiguous (first wins).
- Use real `<button>` / `<a>` for primary actions; render custom controls *as* (or wrap the
  action in) a `button`/`a`, or they won't be seen.
- **Labels should read like what the user sees** ("New Lead", "Convert to Deal"), so the
  host Agent can map the user's words to the right control.
- Dynamically-rendered controls need no extra wiring — the re-scan picks them up; just give
  them an id + label.

Nothing to wire for clicking: `agent:point { click: true }` calls the real element's
`.click()`, so your normal click handler fires.

## Step 3 — Declare navigable routes

Elements are auto-discovered; **routes cannot be**, so the app declares which pages the host
Agent may send the user to. `path` is **app-internal** (your router's path); the host builds
the deep link. Two ways:

**Static — `agentRoutes` prop** (routes known up front):

```tsx
<KivaAuthProvider
  apiUrl={apiUrl}
  clientId={clientId}
  enableAgentBridge
  agentRoutes={[
    { path: '/leads',     label: 'Leads' },
    { path: '/leads/new', label: 'New Lead' },
    { path: '/deals',     label: 'Deals' },
    { path: '/reports',   label: 'Reports' },
  ]}
>
  <App />
</KivaAuthProvider>
```

**Dynamic — `useKivaAgentRoutes` hook** (routes depend on permissions / runtime state):

```tsx
import { useKivaAgentRoutes, useKivaAuth } from '@kivacore/signin';
import { useMemo } from 'react';

function AgentRouteRegistrar() {
  const { hasPermission } = useKivaAuth();

  const routes = useMemo(() => {
    const list = [{ path: '/leads', label: 'Leads' }];
    if (hasPermission('view', REPORTS_DS_ID)) list.push({ path: '/reports', label: 'Reports' });
    return list;
  }, [hasPermission]);

  useKivaAgentRoutes(routes); // re-posts agent:routes whenever the array identity changes
  return null;
}
```

- Type: `AgentRoute[]` where `AgentRoute = { path: string; label: string }`.
- **Both `agentRoutes` and `useKivaAgentRoutes` require `enableAgentBridge`** — they do
  nothing on their own.
- The hook replaces the whole list on each change (not a merge) and re-syncs whenever the
  **array identity** changes — so **`useMemo` the array** (or keep it referentially stable),
  or it re-posts every render. You can seed the initial list with the prop and update it with
  the hook, or use the hook alone.
- Imperative equivalent (rarely needed): `setAgentRoutes(routes)` from `useKivaAuth()`.

### Routes also require inbound host-navigation handling

Driving a declared route sends a **host → app `navigation` message** — so declaring routes
without applying that message to your router makes them *appear* to the host Agent but *not*
navigate. Wire `useKivaHostNavigation` (documented in full in
`host-communication-integration.md`):

```tsx
import { useKivaHostNavigation } from '@kivacore/signin';
import { useNavigate } from 'react-router-dom';

function HostNavBridge() {
  const navigate = useNavigate();
  useKivaHostNavigation(({ url }) => navigate(url)); // normalize absolute/relative — see host-communication doc
  return null;
}
```

If the shell can already deep-link into your app on load (or you use `syncRouteToHost` with
existing deep-link handling), this is effectively wired and routes will work.

### Only declare concrete, statically-navigable paths

**Never declare parameterized / templated routes** — `/leads/$leadId`, `/leads/:id`,
`/deals/*`. The model has no real id to fill and would navigate to a literal broken URL.
Declare the index page and let the host Agent reach a specific record by **clicking** its
row/link (an element target), not by route-jumping.

```tsx
agentRoutes={[
  { path: '/leads',     label: 'Leads' },     // ✅ concrete
  { path: '/leads/new', label: 'New Lead' },  // ✅ concrete
  // { path: '/leads/$leadId', label: 'Lead' } ❌ skip — no real id to fill
]}
```

If a specific dynamic destination is genuinely needed ("open lead 42"), expose it as a real
concrete route at the moment it's relevant via `useKivaAgentRoutes` — never as a
templated path.

---

## What you do NOT need to do

- **No message handling, highlight rendering, or overlay code** — the bridge does scanning,
  the pulsing highlight, the annotation bubble, and the click.
- **No `app:` prefixing or `/apps/<slug>/…` path building** — host-side.
- **No manual "push inventory" calls** — it auto-posts on mount, route change, and DOM
  mutation, and answers `agent:scan`.

## Security posture

Intentionally narrow and **do not try to widen it per-app**:

- Only **already-visible** `<a>` / `<button>` elements are exposed (labels + ids only).
- Only a **fixed command vocabulary** runs — scan / point / click. **No arbitrary script is
  ever accepted from the host.**
- All traffic rides the same **origin-validated** `postMessage` channel as auth.
- Cross-origin is by design: the app draws its own highlight/bubble; the host never reaches
  into the iframe.
- The bridge stops automatically on sign-out and on provider teardown.

## Minimal complete example

```tsx
import { KivaAuthProvider, useKivaHostNavigation } from '@kivacore/signin';
import { useNavigate } from 'react-router-dom';

function HostNavBridge() {
  const navigate = useNavigate();
  useKivaHostNavigation(({ url }) => navigate(url));
  return null;
}

export function Root() {
  return (
    <KivaAuthProvider
      apiUrl={import.meta.env.VITE_KIVA_API_BASE_URL}
      clientId={import.meta.env.VITE_KIVA_CLIENT_ID}
      enableAgentBridge
      agentRoutes={[
        { path: '/leads',     label: 'Leads' },
        { path: '/leads/new', label: 'New Lead' },
        { path: '/deals',     label: 'Deals' },
      ]}
    >
      <HostNavBridge />
      <App /> {/* buttons/links carry stable ids + labels */}
    </KivaAuthProvider>
  );
}
```

That's the complete app-side surface for the host Agent: opt in, give controls ids + labels,
declare routes, and handle host navigation.

## Implementation task prompt (paste this)

> **Connect this embedded KIVA app to the host Agent using `@kivacore/signin`'s Agent bridge.**
>
> The app runs inside the KIVA super-app shell iframe. First check which names the installed
> `@kivacore/signin` has: 0.22 and older use the Guidy names (`enableGuidyBridge`,
> `guidyRoutes`, `useKivaGuidyRoutes`) in place of the Agent names below. Then do all of:
>
> 1. **Opt in** — set `enableAgentBridge` on `<KivaAuthProvider>`.
> 2. **Targetable controls** — give every control the host Agent should reach a **stable,
>    unique `id`** and an accessible **label** (`aria-label`, text, or `title`). Use real
>    `<button>` / `<a>` elements (not `div[role=button]`).
> 3. **Declare routes** — pass `agentRoutes` for statically-known pages, or use
>    `useKivaAgentRoutes(routes)` with a `useMemo`'d array if the set is permission-dependent.
>    Declare **concrete paths only** — never parameterized ones like `/leads/$leadId`; use the
>    index page + element clicks to reach records.
> 4. **Handle inbound navigation** — wire `useKivaHostNavigation` to this app's router so
>    declared route jumps actually navigate (resolve absolute/relative URLs against
>    `window.location.origin`). If the app already handles shell deep-links, this may be done.
>
> Do not write any message-handling, highlight, or overlay code — the bridge handles it. Match
> the repo's router / code style and run typecheck/build afterward.

## Testing checklist

Embedded in a KIVA shell (local or live), devtools open:

1. **Opt-in** — on load an outbound `agent:elements` fires (and `agent:routes` if declared).
2. **Elements** — ask Support Agent "show me where I create a lead" → the New Lead control
   highlights with an annotation bubble.
3. **Click** — ask Support Agent "create a new lead for me" → the control highlights, then
   actually clicks (your handler runs).
4. **Re-scan** — navigate within the app → a fresh `agent:elements` posts; newly visible
   controls become targetable.
5. **Navigation** — ask Support Agent "go to Reports" → the app's router navigates to the
   declared route (shell address bar shows `/apps/<slug>/reports`).
6. **Dynamic routes** — flip a permission → `useKivaAgentRoutes` re-posts an updated
   `agent:routes`.
7. **Negative** — a control with no id/label is *not* offered by Support Agent (expected).

With signin 0.22 and older the messages are `guidy:*` instead.

## Gotchas & rules

- **Opt-in only.** Without `enableAgentBridge` nothing happens — updating the package isn't enough.
- **Iframe mode only.** Standalone / RN are no-ops; test embedded.
- **Match the installed signin.** The Agent names need the release after 0.22.0; with 0.22
  and older use the Guidy names (table above). On an old signin `enableAgentBridge` fails
  the typecheck, and in plain JS it is ignored, so the app stays invisible.
- **`agentRoutes` / `useKivaAgentRoutes` require `enableAgentBridge`** — no bridge, no effect.
- **Routes need both** the declaration *and* an inbound-navigation handler
  (`useKivaHostNavigation`); declaring routes alone makes them appear but not navigate.
- **Stable, unique ids + meaningful labels** are the whole element contract — most "the
  Agent can't find it" issues are a missing id, a missing label, or a non-`button`/`a`
  element.
- **Memoize dynamic routes** passed to `useKivaAgentRoutes`, or it re-posts every render.
- **No parameterized routes.** Declare only concrete paths; use the index page + an in-app
  click to reach a record.
- **Cross-origin is by design** — the app draws its own highlight/bubble; don't try to widen
  the exposed surface per-app.
- **Other host messaging** (notifications, route→host sync, app→host navigation requests)
  lives in `host-communication-integration.md`.
