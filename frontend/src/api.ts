// All routes must use one configured origin. This also normalizes a trailing slash.
export const API_URL = (import.meta.env.VITE_API_URL?.trim() || "http://127.0.0.1:8000").replace(/\/+$/, "");

let sessionBootstrap: Promise<void> | undefined;
export function ensureGuestSession(): Promise<void> {
  if (!sessionBootstrap) {
    sessionBootstrap = fetch(`${API_URL}/v1/session`, {method: "POST", credentials: "include"})
      .then(response => { if (!response.ok) throw new Error("Guest session unavailable"); })
      .catch(error => { sessionBootstrap = undefined; throw error; });
  }
  return sessionBootstrap;
}
export function resetGuestBootstrap() { sessionBootstrap = undefined; }
export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  await ensureGuestSession();
  return fetch(input, {...init, credentials: "include"});
}
