# Default and custom branding

Use KIVA's identity when the user gives no visual direction. Apply a requested palette, typeface, mark, sign-in treatment or complete white label directly. A request for a different accent alone can keep the existing sign-in treatment. A request to remove all KIVA branding includes the sign-in control and login dialog. A neutral “Sign in” can start the same KIVA OAuth flow. The hosted identity provider controls its own screen.

## KIVA defaults

Follow the official guide and sign-in example when using the KIVA identity. The starter includes a matching functional control, an accessible login dialog and the shared theme. [Brand guide, section 13](https://brand-kits.kiva.app/kiva/brand-guide#13-sign-in-with-kiva) · [Official sign-in markup and variants](https://brand-kits.kiva.app/kiva/12_Sign_In/sign-in-with-kiva.html) · [Color tokens](https://brand-kits.kiva.app/kiva/04_Color/colors.css)

- On light surfaces use ink `#111827`, white text and the supplied blue KV mark with its original gray folds. Keep the label “Sign in with KIVA”, or “KIVA ile Giriş Yap” for Turkish. The mark is decorative inside the button. The actual button text carries the accessible name.
- The button is 44 px high with an 8 px radius, 20 px horizontal padding, a 10 px gap and a 27 × 16 px mark. Use 14 px medium Geist. Hover is `#1F2937`. Keyboard focus uses a 2 px `#0672D4` outline with a 2 px offset. Disabled opacity is 0.5. Use the official white variant on a dark field or the outline variant beside other providers.
- The login card uses a 400 px maximum width, 40 px vertical and 32 px horizontal padding, a 12 px radius, the 28 px wordmark, the app name, a short instruction and a full-width submit button. Keep the optional public client settings accessible and label the dialog.
- For the rest of Atlas use white surfaces, ink text, blue links and focus rings, Geist for general text and Geist Mono for codes. Pair status colors with words and chart colors with a numeric legend. The starter's emerald workspace status and brand-color slices are examples.

## Change the identity

| Surface | Where to edit |
| --- | --- |
| Colors, fonts, button states and sign-in icon | The shared `brand.css` including the font URLs and the sign-in pseudo-element |
| Header wordmark, accessible name and footer text | The custom elements in `layout.js` |
| Page title, favicon, browser theme color, copy, provider label | Each HTML document |
| Dialog wordmark, trigger, submit label, overlay and chart palette | The Atlas module and page styles; match the sibling account control and its setup text |

For a one-file delivery, those same sources are inlined in `index.html`. When an entirely independent identity is requested, search the finished files for `brand-kits.kiva.app`, `KIVA`, `Geist` and hard-coded palette values to locate remaining visual references. Keep the SDK imports, selected API origin, redirect URI and session keys functional. Check focus visibility, text contrast and accessible names after changing colors or artwork.
