// Normalise the existing GA4 integration in generated HTML only.
// Honour the site's existing opt-outs before any third-party network request.
export const measurement = 'G-YJ314E1YHG';
export const analyticsScript = `<script>
(() => {
  const id = '${measurement}';
  const disabled = () => {
    let internal = false;
    try { internal = localStorage.getItem('tnk-internal') === '1'; } catch {}
    return window['ga-disable-' + id] || internal || navigator.webdriver ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1' ||
      location.hostname !== 'thenitishkr.in';
  };
  if (disabled()) { window['ga-disable-' + id] = true; return; }
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('consent', 'default', {
    ad_storage: 'denied', ad_user_data: 'denied',
    ad_personalization: 'denied', analytics_storage: 'granted'
  });
  window.gtag('set', 'ads_data_redaction', true);
  window.gtag('js', new Date());
  window.gtag('config', id, {
    allow_google_signals: false, allow_ad_personalization_signals: false
  });
  const load = () => {
    if (disabled()) { window['ga-disable-' + id] = true; return; }
    if (document.querySelector('script[data-analytics-loader="ga4"]')) return;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    script.setAttribute('data-analytics-loader', 'ga4');
    document.head.appendChild(script);
  };
  const schedule = () => {
    if (document.prerendering) {
      document.addEventListener('prerenderingchange', schedule, { once: true });
      return;
    }
    if ('requestIdleCallback' in window) window.requestIdleCallback(load, { timeout: 2500 });
    else window.setTimeout(load, 800);
  };
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });
})();
</script>`;

export function normalizeAnalytics(html) {
  // Match only the existing GA4 configuration block, never schema or author text.
  const blocks = /<script\b[^>]*>[\s\S]*?<\/script>/gi;
  const config = /gtag\(['"]config['"]\s*,\s*['"]G-YJ314E1YHG['"]/;
  if (!config.test(html)) return html;
  let count = 0;
  const updated = html.replace(blocks, block => {
    if (config.test(block)) {
      count++;
      return analyticsScript;
    }
    if (/^<script\b[^>]*\bsrc\s*=\s*["']https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-YJ314E1YHG["']/i.test(block)) return '';
    return block;
  });
  if (count !== 1) throw new Error('Expected exactly one existing GA4 configuration');
  return updated;
}
