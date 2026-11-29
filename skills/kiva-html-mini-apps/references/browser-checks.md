# Verify the delivered HTML

Serve the actual output folder on loopback or HTTPS and open its public entry URL in a real browser. The checks below distinguish what the end user experienced from what a fixture simulated.

| Exercise | What to observe |
| --- | --- |
| Fresh tab, signed out | Atlas shows “Sample directory” and eight countries. Search `turkiye` to find Türkiye, open its details, dismiss with Escape, clear the search, and try a query with no matches. With no preset ID, Connection settings opens and the submit button enables after an ID is entered. |
| Component and chart delivery | Inspect the Network panel for the pinned public CDN modules. Expand “Countries by region”, verify the SVG slices and text counts, then filter the table and verify both change. If the chart request is blocked, the legend and directory still work. |
| One-file delivery | Serve only the generated `index.html`. The header, footer, input, dialog, chart, and sign-in still work. No local layout, stylesheet, sibling page or package installation is required. CDN access is required. |
| Suite layout | Follow the shared header in both directions in one tab. The active link announces the current page, the footer goes to the top and account controls remain usable at mobile width and with keyboard focus. |
| OAuth round trip | Start signed out on Capital Cards with the public client configured. Follow the actual consent flow, return through the registered `index.html`, and land back on Capital Cards. Reveal a capital, navigate to Atlas, open a live country, and navigate back. A same-tab reload and both links should reuse the session with no second authorization prompt. |
| Paging and states | Compare the full directory count with the API/CLI total for the same tenant and visibility. Inspect stable offsets and exercise loading, empty, denied/failed request and retry. Capital Cards displays at most 24 entries. A newer live dataset can have a different count from the example. |
| Sign-out | Sign out on either page. Navigate back/forward or reload the sibling. Protected records and account controls update, even if the browser restored a cached document. Test an interrupted or denied sign-in followed by retry. |
| Branding and accessibility | Check both header and dialog sign-in controls, visible focus, Escape, mobile overflow and text alternatives. For a white-label request verify the requested identity also covers the chart, footer, favicon and API setup UI. |

Use an existing signed-in tab when the user asks to test *their* current session. For repeatable isolated tests, drive the published libraries in a fresh browser context and intercept only the OAuth/API host. Have the fixture echo the state, require S256, verify the exchanged verifier against the challenge, serve protected rows only with the fixture token, and count authorize/exchange calls across navigation. Test refresh separately with an expiring fixture when refresh is part of the request. Keep fixture credentials out of the app. State explicitly when real consent, live tenant permissions or refresh were outside the checks that ran.

Report the browser, app URL or deliverable, which interactions passed and any exact configuration still needed. A passing HTTP request or import-map inspection alone does not establish that a dialog, chart or OAuth callback works.
