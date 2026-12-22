import { boundedBytes, isPDF, labelFilename, MAX_LABEL_BYTES, vintedLabelURL } from "../src/labelLink";
const AUTH_ORIGIN = "https://bjjgucdrglputhiebukl.supabase.co";
const privateHeaders = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const fail = (error: string, status = 400) => Response.json({ error }, { status, headers: privateHeaders });
export async function importLabelLink(request: Request, fetcher: typeof fetch = fetch): Promise<Response> {
  if (request.method !== "POST") return fail("Use the label-link importer in GPOP.", 405);
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return fail("Open GPOP to import this label.", 403);
  const authorization = request.headers.get("Authorization") || "", apikey = request.headers.get("apikey") || "";
  if (!/^Bearer [A-Za-z0-9._~-]{20,8000}$/.test(authorization) || !apikey || apikey.length > 1024) return fail("Sign in again to import a label link.", 401);
  let url: URL;
  try {
    const body = await boundedBytes(request.body, 24000), parsed = JSON.parse(new TextDecoder().decode(body));
    if (typeof parsed.url !== "string") return fail("Paste the full Vinted PDF label link.");
    url = vintedLabelURL(parsed.url);
  } catch { return fail("Paste a valid, direct Vinted shipping-label PDF link."); }
  try {
    const auth = await fetcher(AUTH_ORIGIN + "/auth/v1/user", { headers: { Authorization: authorization, apikey }, signal: AbortSignal.timeout(10000), redirect: "manual" });
    if (auth.status >= 500) return fail("Sign-in service is temporarily unavailable. Try again shortly.", 503);
    if (!auth.ok || typeof (await auth.json() as { id?: unknown }).id !== "string") return fail("Sign in again to import a label link.", 401);
  } catch { return fail("Could not check your sign-in. Try again shortly.", 503); }
  try {
    // Only the fixed Vinted host is fetched; GPOP credentials never leave the auth request.
    const remote = await fetcher(url.href, { redirect: "manual", headers: { Accept: "application/pdf" }, signal: AbortSignal.timeout(20000), cache: "no-store" });
    if ([401, 403, 404, 410].includes(remote.status)) { await remote.body?.cancel(); return fail("This Vinted link has expired or is no longer available. Copy a fresh label link from Vinted.", 410); }
    if (!remote.ok) { await remote.body?.cancel(); return fail("Vinted could not provide this PDF. Copy a fresh direct label link and try again."); }
    if (Number(remote.headers.get("Content-Length")) > MAX_LABEL_BYTES) { await remote.body?.cancel(); return fail("The PDF must be 10 MB or smaller.", 413); }
    const bytes = await boundedBytes(remote.body, MAX_LABEL_BYTES);
    if (!isPDF(bytes)) return fail("This link did not return a PDF. Copy the direct shipping-label link from Vinted.");
    const name = labelFilename(remote.headers.get("Content-Disposition"));
    return new Response(bytes as BodyInit, { headers: { ...privateHeaders, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}"`, "Content-Length": String(bytes.byteLength) } });
  } catch (error) {
    if ((error as Error).message === "The PDF must be 10 MB or smaller.") return fail((error as Error).message, 413);
    return fail("The label could not be downloaded. Try again or copy a fresh link from Vinted.", 502);
  }
}
export default {
  async fetch(request: Request, env: { ASSETS: { fetch: (request: Request) => Promise<Response> } }): Promise<Response> {
    if (new URL(request.url).pathname === "/api/label-link") return importLabelLink(request);
    return env.ASSETS.fetch(request);
  },
};
