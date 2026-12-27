// Record only the provider label. An incoming visit does not establish an AI citation.
(() => {
  if (!document.referrer || typeof window.gtag !== "function") return;
  let host;
  try {
    host = new URL(document.referrer).hostname;
  } catch {
    return;
  }
  const providers = [
    ["chatgpt.com", "ChatGPT"], ["chat.openai.com", "ChatGPT"],
    ["perplexity.ai", "Perplexity"], ["claude.ai", "Claude"],
    ["gemini.google.com", "Gemini"], ["copilot.microsoft.com", "Copilot"]
  ];
  const match = providers.find(([domain]) => host === domain || host.endsWith("." + domain));
  if (match) window.gtag("event", "ai_referral", { provider: match[1] });
})();
