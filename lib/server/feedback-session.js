import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { isOwner } from "../feedback/model.js";

export function feedbackEnabled() {
  // On wherever the server flag is set, Production included (v3.0.0).
  return process.env.LIQUID_BOOKSHELF_FEEDBACK_ENABLED === "true";
}
export async function feedbackSession() {
  const jar = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return { client: null, user: null, isAdmin: false };
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        try {
          values.forEach(({ name, value, options }) =>
            jar.set(name, value, options),
          );
        } catch {
          /* Server pages rely on the existing session proxy for refresh. */
        }
      },
    },
  });
  const { data, error } = await client.auth.getUser();
  const user = error ? null : data?.user;
  let isAdmin = false;
  if (
    feedbackEnabled() &&
    isOwner(user, process.env.LIQUID_BOOKSHELF_ADMIN_USER_ID)
  ) {
    const result = await client.rpc("feedback_is_owner");
    isAdmin = !result.error && result.data === true;
  }
  return { client, user, isAdmin };
}
