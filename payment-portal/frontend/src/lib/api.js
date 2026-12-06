import { API_URL } from '../config.js';

/**
 * Send the form data + Paystack reference to the backend for server-side
 * verification. Returns the parsed JSON body; throws an Error with a
 * user-friendly `.message` on network/server failures.
 */
export async function submitForm(payload) {
  let response;
  try {
    response = await fetch(`${API_URL}/api/submit-form`, {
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
