'use strict';

(function () {
  function initPasswordToggle() {
    const toggle = document.querySelector('[data-toggle-password]');
    const input = document.getElementById('login-password');
    if (!toggle || !input) return;
    toggle.addEventListener('click', () => {
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      toggle.textContent = showing ? 'Show' : 'Hide';
      toggle.setAttribute('aria-pressed', String(!showing));
      toggle.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    });
  }

  function showStatus(text, isError = false) {
    const status = document.getElementById('clerk-status');
    if (!status) return;
    status.textContent = text;
    status.className = isError ? 'login-message login-message--error' : 'login-message';
    status.hidden = false;
  }

  function loadClerkScript(fapi, publishableKey) {
    return new Promise((resolve, reject) => {
      if (window.Clerk) {
        resolve(window.Clerk);
        return;
      }
      const script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://${fapi}/npm/@clerk/clerk-js@5/dist/clerk.browser.js`;
      script.setAttribute('data-clerk-publishable-key', publishableKey);
      script.addEventListener('load', () => resolve(window.Clerk));
      script.addEventListener('error', () => reject(new Error('Could not load Clerk sign-in script.')));
      document.head.appendChild(script);
    });
  }

  async function initClerk() {
    const root = document.getElementById('clerk-auth-root');
    const mountEl = document.getElementById('clerk-sign-in');
    if (!root || !mountEl) return;

    const publishableKey = root.dataset.clerkPk;
    const fapi = root.dataset.clerkFapi;
    if (!publishableKey || !fapi) return;

    let exchanging = false;

    async function exchangeSession(clerk, session) {
      if (!session || exchanging) return;
      exchanging = true;
      showStatus('Verifying your account…', false);
      try {
        const token = await session.getToken();
        if (!token) throw new Error('Could not obtain a Clerk session token.');
        const response = await fetch('/newsroom-admin/', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ action: 'clerk-login', token }),
        });
        const payload = await response.json().catch(() => null);
        if (response.ok && payload?.ok) {
          window.location.assign(payload.redirect || '/newsroom-admin/');
          return;
        }
        await clerk.signOut().catch(() => {});
        showStatus(payload?.error || 'This account is not authorized for the newsroom.', true);
      } catch (error) {
        showStatus(error?.message || 'Sign-in verification failed. Please retry.', true);
      } finally {
        exchanging = false;
      }
    }

    try {
      const clerk = await loadClerkScript(fapi, publishableKey);
      if (!clerk) throw new Error('Clerk failed to initialize.');
      await clerk.load();

      if (clerk.session) {
        await exchangeSession(clerk, clerk.session);
        return;
      }

      mountEl.textContent = '';
      clerk.mountSignIn(mountEl, {
        fallbackRedirectUrl: '/newsroom-admin/',
        appearance: {
          variables: {
            colorPrimary: '#153a5a',
            colorText: '#152135',
            colorTextSecondary: '#586578',
            colorBackground: '#fffdf9',
            borderRadius: '6px',
            fontFamily: 'Inter, system-ui, sans-serif',
          },
          elements: {
            card: {
              boxShadow: 'none',
              border: '1px solid #dce3eb',
              width: '100%',
              maxWidth: '100%',
            },
            rootBox: { width: '100%' },
            cardBox: { width: '100%', boxShadow: 'none' },
            headerTitle: { display: 'none' },
            headerSubtitle: { display: 'none' },
            footerAction: { display: 'none' },
          },
        },
      });

      clerk.addListener(({ session }) => {
        if (session) exchangeSession(clerk, session);
      });
    } catch (error) {
      mountEl.textContent = '';
      showStatus(
        error?.message || 'Clerk sign-in is temporarily unavailable. Use the password option below if enabled.',
        true
      );
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    initPasswordToggle();
    initClerk();
  });
})();
