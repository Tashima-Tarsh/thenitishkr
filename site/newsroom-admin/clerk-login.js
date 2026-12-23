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
    status.className = isError ? 'login-glass-message login-glass-message--error' : 'login-glass-message';
    status.hidden = false;
  }

  function loadScript(src, attrs = {}) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = src;
      for (const [key, value] of Object.entries(attrs)) {
        script.setAttribute(key, value);
      }
      script.addEventListener('load', () => resolve());
      script.addEventListener('error', () => reject(new Error(`Could not load ${src}`)));
      document.head.appendChild(script);
    });
  }

  async function loadClerkCore3(fapi, publishableKey) {
    if (!window.__internal_ClerkUICtor) {
      await loadScript(`https://${fapi}/npm/@clerk/ui@1/dist/ui.browser.js`);
    }
    if (!window.Clerk) {
      await loadScript(`https://${fapi}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, {
        'data-clerk-publishable-key': publishableKey,
      });
    }
    return window.Clerk;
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
      const clerk = await loadClerkCore3(fapi, publishableKey);
      if (!clerk) throw new Error('Clerk failed to initialize.');
      await clerk.load(
        window.__internal_ClerkUICtor ? { ui: { ClerkUI: window.__internal_ClerkUICtor } } : undefined
      );

      if (clerk.session) {
        await exchangeSession(clerk, clerk.session);
        return;
      }

      mountEl.textContent = '';
      clerk.mountSignIn(mountEl, {
        fallbackRedirectUrl: '/newsroom-admin/',
        appearance: {
          variables: {
            colorPrimary: '#d79a42',
            colorPrimaryForeground: '#0f1724',
            colorForeground: '#f8fafc',
            colorText: '#f8fafc',
            colorMutedForeground: 'rgba(241, 245, 249, 0.80)',
            colorTextSecondary: 'rgba(241, 245, 249, 0.80)',
            colorTextOnPrimaryBackground: '#0f1724',
            colorBackground: 'transparent',
            colorInput: 'rgba(255, 255, 255, 0.12)',
            colorInputBackground: 'rgba(255, 255, 255, 0.12)',
            colorInputForeground: '#ffffff',
            colorInputText: '#ffffff',
            colorNeutral: 'rgba(255, 255, 255, 0.65)',
            colorDanger: '#fca5a5',
            borderRadius: '10px',
            fontFamily: 'Inter, system-ui, sans-serif',
            fontSize: '0.94rem',
          },
          elements: {
            rootBox: {
              width: '100%',
              display: 'flex',
              justifyContent: 'center',
            },
            cardBox: {
              width: '100%',
              maxWidth: '410px',
              background: 'rgba(11, 18, 30, 0.30)',
              backdropFilter: 'blur(18px) saturate(145%)',
              WebkitBackdropFilter: 'blur(18px) saturate(145%)',
              border: '1px solid rgba(255, 255, 255, 0.28)',
              borderRadius: '18px',
              boxShadow: '0 24px 68px rgba(0, 0, 0, 0.34)',
              overflow: 'hidden',
            },
            card: {
              background: 'transparent',
              boxShadow: 'none',
              border: 'none',
              padding: '32px 28px 26px',
            },
            headerTitle: {
              fontFamily: 'Georgia, serif',
              fontSize: '1.65rem',
              fontWeight: '700',
              color: '#ffffff',
              letterSpacing: '-0.01em',
              textShadow: '0 2px 12px rgba(0, 0, 0, 0.30)',
            },
            headerSubtitle: {
              color: 'rgba(241, 245, 249, 0.84)',
              fontSize: '0.9rem',
            },
            formFieldLabel: {
              color: 'rgba(248, 250, 252, 0.92)',
              fontWeight: '600',
              fontSize: '0.84rem',
            },
            formFieldInput: {
              background: 'rgba(255, 255, 255, 0.14)',
              border: '1px solid rgba(255, 255, 255, 0.30)',
              color: '#ffffff',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
            },
            formButtonPrimary: {
              background: 'linear-gradient(135deg, #e0a650 0%, #bf7f2e 100%)',
              color: '#101826',
              fontWeight: '700',
              border: 'none',
              boxShadow: '0 8px 22px rgba(191, 127, 46, 0.36)',
            },
            identityPreview: {
              background: 'rgba(255, 255, 255, 0.12)',
              border: '1px solid rgba(255, 255, 255, 0.24)',
              borderRadius: '10px',
            },
            identityPreviewText: {
              color: '#ffffff',
            },
            identityPreviewEditButton: {
              color: '#f3c677',
            },
            otpCodeFieldInput: {
              background: 'rgba(255, 255, 255, 0.14)',
              border: '1px solid rgba(255, 255, 255, 0.34)',
              color: '#ffffff',
            },
            formResendCodeLink: {
              color: '#f3c677',
            },
            formHeaderTitle: {
              color: '#ffffff',
            },
            formHeaderSubtitle: {
              color: 'rgba(241, 245, 249, 0.84)',
            },
            backLink: {
              color: 'rgba(248, 250, 252, 0.85)',
            },
            alertText: {
              color: '#fee2e2',
            },
            footer: {
              background: 'rgba(11, 18, 30, 0.18)',
              borderTop: '1px solid rgba(255, 255, 255, 0.14)',
            },
            footerAction: {
              display: 'none',
            },
            footerPagesLink: {
              color: 'rgba(241, 245, 249, 0.65)',
            },
          },
        },
      });

      clerk.addListener(({ session }) => {
        if (session) exchangeSession(clerk, session);
      });
    } catch (error) {
      mountEl.textContent = '';
      showStatus(error?.message || 'Clerk sign-in is temporarily unavailable. Please try again.', true);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    initPasswordToggle();
    initClerk();
  });
})();
