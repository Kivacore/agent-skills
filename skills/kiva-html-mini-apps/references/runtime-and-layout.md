# Browser runtime and layout

## Load the components

The [Atlas import map and app module](../assets/country-atlas/index.html) are the executable reference. Put the import map before the first module that uses it. Write Preact with `h()`, `render()` and `preact/hooks` directly in a module script. The published npm libraries already contain JavaScript. The consuming app needs no npm install, Vite, JSX transform or Tailwind compiler.

| Import | Version and browser entry used in Atlas |
| --- | --- |
| `preact`, `preact/hooks` | jsDelivr, Preact 11.2.0, `dist/preact.mjs` and `hooks/dist/hooks.mjs` |
| `react`, `react-dom`, `react/jsx-runtime` | The same Preact version, using `compat/dist/compat.mjs` for both React aliases and `jsx-runtime/dist/jsxRuntime.mjs` for JSX |
| `@kivacore/shadcn/` | esm.sh, 2.0.0. Import individual `button`, `input` and `dialog` modules. |
| `@kivacore/bklit/` | esm.sh, 0.1.0. Dynamically import `pie-chart` when the disclosure opens. |
| `@kivacore/signin/core` | jsDelivr, 0.21.5, `dist/core-index.js` |
| `@kivacore/api-client` | jsDelivr, 0.5.2, `dist/index.js` |

Copy the map's full URLs when reusing it. The esm.sh prefix mappings end in a slash on both sides, with build options in the path, e.g. `https://esm.sh/@kivacore/shadcn@2.0.0&bundle&external=react,react-dom&target=es2022/`. This keeps subpath resolution valid and lets React peer imports use the app's single Preact runtime. For a version change, confirm the release is public, check each entry point and exercise the affected component in a browser. A locally built tarball can help develop a library, but it cannot verify the public CDN path.

## Make UI behavior visible

- Use the Base UI edition of `@kivacore/shadcn`. Import from its public component subpaths. The official Command component remains available if requested and can bring in Radix indirectly through `cmdk`. The Atlas uses Button, Input and Dialog. It needs no DiceUI or ReUI sync.
- Copy the scoped set of precompiled utilities in `style#component-styles`, including its license notices. JavaScript brings component behavior. The stylesheet supplies layout, overlays, focus and state styling. A different component may need additional precompiled utilities or equivalent plain CSS. Inspect its open, closed, focused and disabled states.
- Use the Base UI trigger's `render` prop to compose a button. Give dialogs accessible titles and descriptions. Use unique trigger/title/description IDs where separate Preact roots share a document. Test the portal and focus return on Escape.
- The Atlas filter normalizes accents and searches country name, code, capital, region and currency. Keep the result count, rows and chart on the same filtered dataset. Give each region a stable color across searches.
- Load `PieChart` and `PieSlice` on the first open of the region disclosure. Pass each slice its index into the same data array. Keep a labeled text legend with counts so the data is readable while loading and if the chart CDN fails. Handle an empty filter result.

## Share HTML blocks across pages

Use [layout.js](../assets/country-atlas/layout.js) as a classic deferred script. Its `<kiva-header>` and `<kiva-footer>` custom elements own the shared markup. Each page places its account mount inside the header's named `account` slot. Render account state in that light-DOM mount. CSS custom properties defined in [brand.css](../assets/country-atlas/brand.css) inherit across the shadow boundary; ordinary page selectors do not.

For a third app, copy the relevant page bootstrap, set its own title, accessible main content and data query, and add one relative link to the shared header. Keep functional links for the current page (`aria-current="page"`) and Back to top (`#top`). Use ordinary same-tab links and the same canonical callback, storage namespace, API origin and public client across the suite. If the user asks to split an existing one-file app later, extract the inlined layout and theme, then keep the original callback and storage keys.
