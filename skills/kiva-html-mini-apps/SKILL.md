---
name: kiva-html-mini-apps
description: Build or update standalone HTML mini apps backed by KIVA with no app build step. Use for a single HTML file or sibling pages using Preact, CDN-loaded @kivacore/shadcn Base UI components and @kivacore/bklit charts, KIVA sign-in, live API data, a shared same-tab session or a shared header and footer. Includes the Country Atlas and Capital Cards starters, optional KIVA branding, and browser verification.
---

# KIVA HTML mini apps

Deliver editable HTML that runs directly on a static host. Start with the smallest version the user requests. **Use the KIVA brand kit by default. When the user supplies a brand or asks for a different look, apply their choice, including a fully white-label interface.** The same sign-in and data code works with either design.

## Start from the working example

Run the following from this skill's directory. Choose a new destination for a new app. When updating an existing app, adapt the relevant pieces in place to preserve its configuration, callback and sessions.

**One HTML file.** This one-time copy helper inlines the shared styles and layout into `index.html` and removes the sibling link. Edit and serve the resulting file directly. It still loads its pinned libraries and default brand assets from the network.

```sh
python3 scripts/make_single_html.py ./my-mini-app
```

**Two or more pages.** Copy the [Country Atlas starter](assets/country-atlas/index.html) with its [Capital Cards sibling](assets/country-atlas/capitals.html), [layout](assets/country-atlas/layout.js) and [theme](assets/country-atlas/brand.css). Each page is a native navigation destination.

```sh
mkdir ./my-mini-app
cp assets/country-atlas/index.html assets/country-atlas/capitals.html assets/country-atlas/layout.js assets/country-atlas/brand.css ./my-mini-app/
```

Serve either form with an ordinary static server, for example:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory ./my-mini-app
```

Open `http://127.0.0.1:8000/index.html`. Match the host and port to an existing registered redirect when available. With no client selected, Atlas immediately offers a searchable eight-country sample. The starter API URL points to Live and the public OAuth client ID is intentionally empty.

## Adapt and verify

1. Choose the pages, data and interactions the user needs. Use native import maps, plain JavaScript, Preact and the published component subpaths. Preserve the included utility CSS for the components you keep. Use the [runtime and layout guide](references/runtime-and-layout.md) for CDN pins, Base UI dialogs, Bklit charts and adding sibling apps.
2. Discover the active CLI environment, tenant, available public client and data source. Show the user the eligible clients when they ask to choose. Set the API origin and selected client consistently across pages. Register or verify the exact folder-specific `index.html` callback. Follow the [sign-in and data guide](references/signin-and-data.md) for the CLI commands, PKCE, shared session and API paging.
3. Apply the requested visual identity across the page, navigation, chart and account control. For the default treatment or a custom brand, use the [brand guide](references/branding.md).
4. Test the result in a real browser from the static server. Exercise the user-visible flow, including a direct sign-in from the sibling when delivering a suite. Record whether you verified real tenant data, an isolated OAuth fixture, or the signed-out sample. Use the [browser checks](references/browser-checks.md).

Hand off the relative files or URL, which file to edit, the public configuration still needed and the checks actually run. For a deployed app, give the exact HTTPS redirect to register. For an existing session, open the new page in the same tab.
