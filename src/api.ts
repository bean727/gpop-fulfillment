import { createAuthPersistence, browserStore } from "./authPersistence";
import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const needsPasswordFlow = ["invite", "recovery"].includes(
  new URLSearchParams(location.hash.slice(1)).get("type") || "",
);
export const configured = !!url && !!key && !url.includes("YOUR_PROJECT");
export const invitationFunction =
  import.meta.env.VITE_INVITATION_FUNCTION || "invite-seller";
const authKey = configured
  ? `sb-${new URL(url).hostname.split(".")[0]}-auth-token`
  : "gpop-unconfigured-auth";
export const authPersistence = createAuthPersistence(
  browserStore("localStorage"),
  browserStore("sessionStorage"),
  authKey,
);
// Saved-account switching is persistent by default, including an existing tab-only session.
authPersistence.choose(true);
export const db = configured
  ? createClient(url, key, {
      auth: {
        storage: authPersistence.storage,
        storageKey: authKey,
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
export async function command(
  action: string,
  payload: Record<string, unknown> = {},
) {
  if (!db) throw new Error("Connect Supabase to use your workspace.");
  const { data, error } = await db.rpc("workspace_command", {
    action,
    payload,
  });
  if (error) throw error;
  return data;
}
export async function read(table: string, options?: { limit?: number }) {
  if (!db) return [];
  // Read complete collections used by totals and the submitted-label picker.
  const summaryKeys: Record<string, string[]> = {
    credit_requests: ["id"],
    credit_balances: ["seller_id", "variant_id"],
    payment_verifications: ["id"],
    shipping_labels: ["id"],
    fulfillment_requests: ["id"],
    profiles: ["id"],
    products: ["id"],
    product_variants: ["id"],
    fulfillment_items: ["id"],
    product_catalog_codes: ["code"],
  };
  if (!options?.limit && summaryKeys[table]) {
    const rows: Record<string, any>[] = [];
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      let query = db.from(table).select("*");
      for (const key of summaryKeys[table]) query = query.order(key);
      const { data, error } = await query.range(offset, offset + pageSize - 1);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < pageSize) return rows;
    }
  }
  let query = db.from(table).select("*");
  if (options?.limit)
    query = query
      .order("created_at", { ascending: false })
      .limit(options.limit);
  if(table==='administrator_audit_logs')query=query.order('id',{ascending:false});
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}
export async function upload(bucket: string, file: File) {
  if (!db) throw new Error("Supabase is not connected");
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) throw new Error("Sign in first");
  const path = `${user.id}/${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase()}`;
  const { error } = await db.storage
    .from(bucket)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return path;
}
export async function signedLabel(path: string) {
  if (!db) throw new Error("Sign in first");
  const { data, error } = await db.storage
    .from("shipping-labels")
    .createSignedUrl(path, 120);
  if (error) throw error;
  return data.signedUrl;
}
