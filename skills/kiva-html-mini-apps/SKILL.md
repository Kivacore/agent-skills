---
name: kiva-html-mini-apps
description: Build standalone KIVA HTML mini apps with Preact, CDN-loaded @kivacore/shadcn Base UI components and @kivacore/bklit charts, live API data and shared sessions. Use for single-file or multi-page web apps with no frontend build, or for packaging them as Neutralino macOS apps with external-browser OAuth device authorization.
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

**Desktop delivery.** For a macOS executable, package either starter with the [Neutralino desktop guide](references/neutralino-desktop.md). It covers the runnable wrapper, external-browser device approval, and the loopback origin to add to the OAuth client's redirect URI list.

## Adapt and verify

1. Choose the pages, data and interactions the user needs. Use native import maps, plain JavaScript, Preact and the published component subpaths. Preserve the included utility CSS for the components you keep. Use the [runtime and layout guide](references/runtime-and-layout.md) for CDN pins, Base UI dialogs, Bklit charts and adding sibling apps.
2. Discover the active CLI environment, tenant, available public client and data source. Show the user the eligible clients when they ask to choose. Set the API origin and selected client consistently across pages. For web delivery, verify the folder-specific `index.html` callback. Follow the [sign-in and data guide](references/signin-and-data.md) for CLI discovery, browser PKCE, shared sessions and API paging.
3. Apply the requested visual identity across the page, navigation, chart and account control. For the default treatment or a custom brand, use the [brand guide](references/branding.md).
4. Exercise the delivered app, including sign-in from a sibling page when delivering a suite. Use the [browser checks](references/browser-checks.md) for static hosting and the [desktop checks](references/neutralino-desktop.md#verify-the-packaged-app) for the executable. Record whether you verified live tenant data, an isolated OAuth fixture, or the signed-out sample.

Hand off the files or URL, which file to edit, the public configuration still needed and the checks actually run. Give the exact web callback or desktop origin for the selected client. To reuse a session, open sibling pages in the same browser tab or desktop window.
