import type { User } from "firebase/auth";

/**
 * fetch() to one of our API routes with the user's Firebase ID token.
 * If the server says the login is invalid (401), gets a brand-new token and retries once,
 * so a stale cached token (sleeping phone, wrong device clock) never shows up as an error.
 */
export async function authedFetch(user: User, url: string, init: RequestInit = {}): Promise<Response> {
  const send = async (forceRefresh: boolean) => {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${await user.getIdToken(forceRefresh)}`);
    return fetch(url, { ...init, headers });
  };
  const res = await send(false);
  return res.status === 401 ? send(true) : res;
}
