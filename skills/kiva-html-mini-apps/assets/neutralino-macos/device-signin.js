import { AuthManager as WebAuthManager } from '@atlas/web-signin';
import { OAuth2Client } from '@kivacore/api-client';

// Both pages use the regular KIVA session manager after the device grant completes.
export class AuthManager extends WebAuthManager {
  static usesDeviceAuthorization = true;

  constructor(config) {
    super(config);
    this.deviceConfig = {
      baseURL: config.apiUrl,
      clientId: config.clientId,
      defaultScopes: config.scopes
    };
  }

  async signIn() {
    if (this.deviceAttempt) return this.deviceAttempt;
    const controller = new AbortController();
    this.deviceController = controller;
    this.deviceAttempt = this.authorizeDevice(controller);
    try {
      await this.deviceAttempt;
    } finally {
      this.deviceAttempt = null;
      this.deviceController = null;
    }
  }

  destroy() {
    this.deviceController?.abort();
    super.destroy();
  }

  async authorizeDevice(controller) {
    const { signal } = controller;
    const cancel = () => controller.abort();
    const oauth = new OAuth2Client({
      ...this.deviceConfig,
      fetch: (url, options) => fetch(url, { ...options, signal })
    });
    const dialog = document.createElement('dialog');
    dialog.className = 'device-signin';
    dialog.setAttribute('aria-labelledby', 'atlas-device-title');
    dialog.innerHTML = `
      <h2 id="atlas-device-title">Approve sign-in in your browser</h2>
      <p role="status">Requesting a device code…</p>
      <section hidden>
        <p>Confirm this code in your browser, then return here.</p>
        <p><strong></strong></p>
        <p><a target="_blank" rel="noopener noreferrer">Open approval in browser</a></p>
      </section>
      <button type="button" class="kiva-secondary">Cancel</button>`;
    document.body.append(dialog);
    dialog.querySelector('button').addEventListener('click', cancel);
    dialog.addEventListener('cancel', cancel);
    window.addEventListener('pagehide', cancel);
    try {
      dialog.showModal();
      const grant = await oauth.startDeviceAuthorization();
      signal.throwIfAborted();
      const verification = new URL(grant.verification_uri);
      const approval = new URL(grant.verification_uri_complete || verification.href);
      if (verification.protocol !== 'https:' || approval.origin !== verification.origin ||
          approval.username || approval.password || !grant.user_code || !grant.device_code) {
        throw new Error('KIVA returned an invalid device authorization response.');
      }
      const external = dialog.querySelector('a');
      external.href = approval.href;
      dialog.querySelector('strong').textContent = grant.user_code;
      dialog.querySelector('section').hidden = false;
      dialog.querySelector('[role=status]').textContent = 'Waiting for approval…';
      // Neutralino hands new-window links to the OS default browser.
      external.click();

      const polling = oauth.pollDeviceAuthorization(grant.device_code, grant.interval, grant.expires_in, { signal });
      // The SDK can be asleep between polls when the user cancels.
      const cancelled = new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
      const tokens = await Promise.race([polling, cancelled]);
      signal.throwIfAborted();
      await this.signInWithTokens(tokens);
    } catch (error) {
      if (!signal.aborted) throw error;
    } finally {
      window.removeEventListener('pagehide', cancel);
      dialog.close();
      dialog.remove();
    }
  }
}
