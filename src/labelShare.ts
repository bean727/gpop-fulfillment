import { db } from "./api";
export const shareEndpoint = `${import.meta.env.VITE_SUPABASE_URL || ""}/functions/v1/label-share`;
export function sharedDraftId(search = location.search) {
  const value = new URLSearchParams(search).get("sharedLabel");
  return value &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
      value,
    )
    ? value
    : null;
}
export async function sharedLabelRequest(
  mode: "claim" | "discard",
  draftId: string,
  signal?: AbortSignal,
) {
  if (!db) throw Error("Sign in to use shared labels.");
  const {
    data: { session },
  } = await db.auth.getSession();
  if (!session)
    throw Error("Sign in to the seller account used by this shortcut.");
  const response = await fetch(shareEndpoint + "?mode=" + mode, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + session.access_token,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ draftId }),
    signal,
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw Error(result.error || "Could not open the shared label. Try again.");
  }
  return response;
}
