class KivaHeader extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        :host { display: block; }
        header { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem 1.5rem; padding-block: 1.1rem; border-bottom: 1px solid var(--line); }
        .brand { display: block; height: 24px; width: auto; }
        nav { display: flex; flex-wrap: wrap; gap: .4rem 1rem; flex: 1; }
        a { color: var(--link); text-underline-offset: .25em; }
        a:hover { color: var(--link-hover); }
        a:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; }
        a[aria-current="page"] { color: var(--ink); font-weight: 600; text-decoration-thickness: 2px; }
        @media (max-width: 34rem) {
          nav { order: 1; flex-basis: 100%; }
          ::slotted([slot="account"]) { margin-inline-start: auto; }
        }
      </style>
      <header>
        <img class="brand" src="https://brand-kits.kiva.app/kiva/01_Logo/SVG/kiva-wordmark-blue.svg" alt="KIVA" width="75" height="24">
        <nav aria-label="Mini apps">
          <a href="./index.html">Country atlas</a>
          <a href="./capitals.html">Capital cards</a>
        </nav>
        <slot name="account"></slot>
      </header>`;

    const currentPath = location.pathname.replace(/\/$/, '/index.html');
    for (const link of root.querySelectorAll('nav a')) {
      if (link.pathname === currentPath) link.setAttribute('aria-current', 'page');
    }
  }
}

class KivaFooter extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = `
      <style>
        :host { display: block; }
        footer { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; border-top: 1px solid var(--line); margin-top: 2.5rem; padding-block: 1rem; color: var(--quiet); font-size: .875rem; }
        a { color: var(--link); text-underline-offset: .25em; }
        a:hover { color: var(--link-hover); }
        a:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; }
      </style>
      <footer>
        <span>KIVA mini apps</span>
        <a href="#top">Back to top</a>
      </footer>`;
  }
}

customElements.define('kiva-header', KivaHeader);
customElements.define('kiva-footer', KivaFooter);
