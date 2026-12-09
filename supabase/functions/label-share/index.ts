import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
const APP = "https://gpop-fulfillment.fakeacount77787.workers.dev";
const BUCKET = "label-share-drafts",
  MAX = 10 * 1024 * 1024;
const origins = [APP, "http://localhost:5173", "http://127.0.0.1:5173"];
async function boundedJSON(req: Request) {
  if (Number(req.headers.get("content-length")) > 14 * 1024 * 1024)
    throw Error("Choose one PDF, PNG or JPG up to 10 MB.");
  const reader = req.body?.getReader();
  if (!reader) throw Error("No label was received.");
  let size = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 14 * 1024 * 1024) {
      await reader.cancel();
      throw Error("Choose one label up to 10 MB.");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
function fileData(value: unknown) {
  if (typeof value !== "string")
    throw Error("The shortcut must send the Base64-encoded label in data.");
  const clean = value.replace(/\s/g, "");
  if (
    !clean ||
    clean.length > Math.ceil(MAX / 3) * 4 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(clean)
  )
    throw Error("Choose one PDF, PNG or JPG up to 10 MB.");
  const bytes = Uint8Array.from(atob(clean), (c) => c.charCodeAt(0));
  if (!bytes.length || bytes.length > MAX) throw Error("Label exceeds 10 MB.");
  const mime =
    bytes[0] === 37 &&
    bytes[1] === 80 &&
    bytes[2] === 68 &&
    bytes[3] === 70 &&
    bytes[4] === 45
      ? "application/pdf"
      : bytes[0] === 137 &&
          bytes[1] === 80 &&
          bytes[2] === 78 &&
          bytes[3] === 71 &&
          bytes[4] === 13 &&
          bytes[5] === 10 &&
          bytes[6] === 26 &&
          bytes[7] === 10
        ? "image/png"
        : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
          ? "image/jpeg"
          : "";
  if (!mime)
    throw Error(
      "Only PDF, PNG and JPG labels are supported. Convert HEIC photos to JPEG first.",
    );
  return { bytes, mime };
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Origin": origins.includes(origin) ? origin : APP,
    "Access-Control-Allow-Headers":
      "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...headers, "Content-Type": "application/json" },
    });
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply({ error: "Use POST" }, 405);
  if (origin && !origins.includes(origin))
    return reply({ error: "Origin not allowed" }, 403);
  const url = Deno.env.get("SUPABASE_URL")!,
    service = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });
  const remove = async (drafts: { id: string; path: string }[]) => {
    if (!drafts.length) return;
    const { error } = await service.storage
      .from(BUCKET)
      .remove(drafts.map((d) => d.path));
    if (!error)
      await service
        .from("label_share_drafts")
        .delete()
        .in(
          "id",
          drafts.map((d) => d.id),
        );
  };
  try {
    const body = await boundedJSON(req),
      mode = new URL(req.url).searchParams.get("mode") || "upload";
    if (mode === "upload") {
      if (
        typeof body.key !== "string" ||
        !/^gpop_share_[a-f0-9]{64}$/.test(body.key)
      )
        return reply(
          {
            error:
              "Set your sharing key in the shortcut. Get it in GPOP Settings → iPhone label sharing.",
          },
          401,
        );
      const { bytes, mime } = fileData(body.data);
      const ext =
        mime === "application/pdf"
          ? "pdf"
          : mime === "image/png"
            ? "png"
            : "jpg";
      const name =
        String(body.name || "Shared label")
          .replace(/[\x00-\x1f/\\]/g, "_")
          .slice(0, 170)
          .replace(/\.(pdf|png|jpe?g|heic)$/i, "") +
        "." +
        ext;
      const digest = Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(body.key),
          ),
        ),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      const { data: draft, error } = await service
        .rpc("reserve_label_share", {
          hash: digest,
          filename: name,
          file_mime: mime,
          file_bytes: bytes.length,
        })
        .single();
      if (error) return reply({ error: error.message }, 400);
      const { error: uploadError } = await service.storage
        .from(BUCKET)
        .upload(draft.path, bytes, { contentType: mime, upsert: false });
      if (uploadError) {
        await remove([draft]);
        throw Error("The label could not be saved. Try sharing it again.");
      }
      const { error: readyError } = await service
        .from("label_share_drafts")
        .update({ ready: true })
        .eq("id", draft.id);
      if (readyError) {
        await remove([draft]);
        throw Error("Could not prepare the shared draft. Try again.");
      }
      const { data: expired } = await service
        .from("label_share_drafts")
        .select("id,path")
        .lt("expires_at", new Date().toISOString())
        .limit(100);
      await remove(expired || []);
      return reply({
        url: APP + "/?sharedLabel=" + draft.id + "#Submit%20Shipping%20Label",
      });
    }
    const auth = req.headers.get("authorization") || "";
    const client = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false },
    });
    const {
      data: { user },
      error: authError,
    } = await client.auth.getUser();
    if (authError || !user)
      return reply(
        { error: "Sign in to the seller account used by this shortcut." },
        401,
      );
    const { data: active } = await client.rpc("active_user");
    if (!active)
      return reply(
        { error: "This seller account is suspended or unavailable." },
        403,
      );
    if (
      typeof body.draftId !== "string" ||
      !/^[a-f0-9-]{36}$/.test(body.draftId)
    )
      return reply({ error: "Invalid shared label link." }, 400);
    const { data: draft } = await service
      .from("label_share_drafts")
      .select("*")
      .eq("id", body.draftId)
      .eq("user_id", user.id)
      .eq("ready", true)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (!draft)
      return reply(
        {
          error:
            "This draft has expired, was already opened, or belongs to a different account. Switch to the seller account used by the shortcut, or share it again.",
        },
        404,
      );
    if (mode === "discard") {
      await remove([draft]);
      return reply({ ok: true });
    }
    if (mode !== "claim")
      return reply({ error: "Unknown sharing action" }, 400);
    const { data: file, error } = await service.storage
      .from(BUCKET)
      .download(draft.path);
    if (error || !file)
      throw Error("Could not download the shared label. Try again.");
    return new Response(file, {
      headers: {
        ...headers,
        "Content-Type": draft.mime,
        "X-Label-Name": encodeURIComponent(draft.name),
        "Access-Control-Expose-Headers": "X-Label-Name",
      },
    });
  } catch (error) {
    return reply(
      {
        error:
          error instanceof Error ? error.message : "Could not share the label.",
      },
      400,
    );
  }
});
