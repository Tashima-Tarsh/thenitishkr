// feedback.js - Add to site/assets/js/ folder
// This script handles the public feedback system

document.addEventListener('DOMContentLoaded', function() {
    const feedbackForm = document.getElementById('feedback-form');
    if (!feedbackForm) return;
    
    // Get the current page URL
    const currentPage = window.location.href;
    const pageInput = feedbackForm.querySelector('input[name="page"]');
    pageInput.value = currentPage;
    
    // Handle form submission
    feedbackForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        const formData = new FormData(feedbackForm);
        const feedbackData = {
            page: formData.get('page'),
            feedback: formData.get('feedback'),
            type: formData.get('type'),
            contact: formData.get('contact'),
            ip: 'client-side', // Will be set by server
            userAgent: navigator.userAgent
        };
        
        const statusDiv = document.getElementById('feedback-status');
        statusDiv.innerHTML = '<p>Sending feedback...</p>';
        
        try {
            const response = await fetch('/api/feedback', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(feedbackData)
            });
            
            if (response.ok) {
                const result = await response.json();
                statusDiv.innerHTML = `<p style="color: #2e7d32; font-weight: 600;">${result.message}</p>`;
                feedbackForm.reset();
            } else {
                const error = await response.text();
                statusDiv.innerHTML = `<p style="color: #c62828; font-weight: 600;">Error: ${error}</p>`;
            }
        } catch (error) {
            statusDiv.innerHTML = `<p style="color: #c62828; font-weight: 600;">Network error: ${error.message}</p>`;
        }
    });
});