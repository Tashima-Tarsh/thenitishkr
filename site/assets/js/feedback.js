// Public feedback form handler (progressive enhancement over /api/feedback).
document.addEventListener("DOMContentLoaded", () => {
  const feedbackForm = document.getElementById("feedback-form");
  if (!feedbackForm) return;

  const pageInput = feedbackForm.querySelector('input[name="page"]');
  const statusDiv = document.getElementById("feedback-status");
  const submitButton = feedbackForm.querySelector('button[type="submit"]');
  const currentPage = window.location.origin + window.location.pathname;

  if (pageInput) pageInput.value = currentPage;

  function setStatus(message, state) {
    if (!statusDiv) return;
    statusDiv.textContent = "";
    const paragraph = document.createElement("p");
    paragraph.textContent = message;
    if (state) paragraph.className = `feedback-status--${state}`;
    statusDiv.appendChild(paragraph);
  }

  feedbackForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(feedbackForm);
    const feedbackData = {
      page: String(formData.get("page") || currentPage),
      feedback: String(formData.get("feedback") || "").trim(),
      type: String(formData.get("type") || "").trim(),
      contact: String(formData.get("contact") || "").trim(),
    };

    if (submitButton) submitButton.disabled = true;
    setStatus("Sending feedback...", "pending");

    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(feedbackData),
      });

      const payload = await response.json().catch(() => null);
      if (response.ok && payload?.persisted === true && payload?.success === true) {
        setStatus(
          payload?.message || "Thank you for your feedback. Your submission has been received.",
          "success",
        );
        feedbackForm.reset();
        if (pageInput) pageInput.value = currentPage;
      } else {
        setStatus(
          payload?.error || "Your report was not saved. Please try again.",
          "error",
        );
      }
    } catch {
      setStatus("Network error while sending feedback. Please try again.", "error");
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });
});
