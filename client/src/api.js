// Every call to the server goes through here, so errors are handled in one way everywhere.
// Throws an Error whose message can be shown to the user as it is; error.status is the HTTP status.
// `started` is a request that is already on its way (see index.html), used in place of a new one.
export async function api(path, { method = 'GET', json, form, started } = {}) {
  let response;
  try {
    response = await started ?? await fetch(`/api${path}`, {
      method,
      headers: json ? { 'Content-Type': 'application/json' } : undefined,
      body: json ? JSON.stringify(json) : form,
    });
  } catch {
    throw new Error('Could not reach the server. Check your internet connection and try again.');
  }
  const body = await response.json().catch(() => null);
  if (response.ok && body !== null) return body;
  const error = new Error(body?.error ?? 'Something went wrong. Please try again.');
  error.status = response.status;
  throw error;
}

export function uploadFile(kind, file) {
  const form = new FormData();
  form.append('file', file);
  return api(`/upload/${kind}`, { method: 'POST', form });
}

export const title = (subject) => subject[0].toUpperCase() + subject.slice(1);
export const partLabel = (part) => part.replace('_', ' ').toUpperCase();
