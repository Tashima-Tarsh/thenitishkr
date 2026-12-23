export default {
  async fetch(request, env, ctx) {
    // Handle CORS
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    
    // Handle preflight requests
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: corsHeaders,
      });
    }
    
    // Handle POST requests to /api/feedback
    if (request.method === 'POST' && request.url.endsWith('/api/feedback')) {
      try {
        const body = await request.json();
        
        // Validate required fields
        if (!body.page || !body.feedback || !body.type) {
          return new Response(JSON.stringify({
            error: 'Missing required fields: page, feedback, and type are required'
          }), {
            status: 400,
            headers: {
              'Content-Type': 'application/json',
              ...corsHeaders
            }
          });
        }
        
        // Structure the feedback data
        const feedbackData = {
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          page: body.page,
          type: body.type,
          content: body.feedback,
          status: 'pending-review',
          contact: body.contact || null,
          ip_hash: body.ip ? crypto.createHash('sha256').update(body.ip).digest('hex') : null,
          user_agent: body.userAgent || null,
          verified: false
        };
        
        // Save to Cloudflare KV (if available)
        // For now, just log to console and return success
        console.log('New feedback received:', feedbackData);
        
        // In a production environment, you would store this in a database
        // For now, we're just returning a success response
        return new Response(JSON.stringify({
          success: true,
          feedbackId: feedbackData.id,
          message: 'Thank you for your feedback. Your submission has been received.'
        }), {
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders
          }
        });
        
      } catch (error) {
        console.error('Error processing feedback:', error);
        return new Response(JSON.stringify({
          error: 'Failed to process feedback'
        }), {
          status: 500,
          headers: {
            'Content-Type': 'application/json',
            ...corsHeaders
          }
        });
      }
    }
    
    // Return 404 for any other routes
    return new Response('Not Found', { status: 404 });
  }
};