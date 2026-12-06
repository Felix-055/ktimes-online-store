/**
 * Send air quality data + Paystack reference to the backend for
 * server-side verification.
 *
 * The API base URL comes from NEXT_PUBLIC_API_URL, so the same code
 * works on localhost (http://localhost:5000) and in production
 * (https://api.yourdomain.com) after a redeploy — see DEPLOYMENT.md
 * "The Final Linkage Step".
 */
export async function submitAirQuality(payload) {
  let response;
  try {
    response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/submit-air-quality`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'Could not reach the server. Check your connection and that the API is running, then try again.'
    );
  }

  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) {
    const err = new Error(body?.message || 'Submission failed. Please try again.');
    err.errors = body?.errors || {};
    err.status = response.status;
    throw err;
  }
  return body.data;
}
