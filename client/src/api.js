// Every call to the server goes through here, so errors are handled in one way everywhere.
// Throws an Error whose message can be shown to the user as it is.
export async function api(path, options) {
  let response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch {
    throw new Error('Could not reach the server. Check your internet connection and try again.');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) throw new Error(body?.error ?? 'Something went wrong. Please try again.');
  return body;
}

export function uploadFile(kind, file, who) {
  const body = new FormData();
  body.append('who', who);
  body.append('file', file);
  return api(`/upload/${kind}`, { method: 'POST', body });
}
