"use server";

import { redirect } from "next/navigation";
import { createClient } from "./server";

function recoveryUrl() {
  try {
    const origin = new URL(process.env.SHOP_APP_URL ?? "");
    if (
      origin.username ||
      origin.password ||
      origin.pathname !== "/" ||
      origin.search ||
      origin.hash ||
      (origin.protocol !== "https:" &&
        !(
          origin.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(origin.hostname)
        ))
    )
      return null;
    return new URL("/reset-password/new", origin).href;
  } catch {
    return null;
  }
}

export async function requestRecovery(form: FormData) {
  const email = form.get("email");
  const redirectTo = recoveryUrl();
  const db = await createClient();
  if (!redirectTo || !db) redirect("/reset-password?unavailable=1");
  if (
    typeof email === "string" &&
    email.trim().length <= 254 &&
    /^[^\s@]+@[^\s@]+$/.test(email.trim())
  ) {
    try {
      await db.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    } catch {
      /* The result stays generic so it cannot reveal which accounts exist. */
    }
  }
  redirect("/reset-password?sent=1");
}

export async function completeRecovery(form: FormData) {
  const token = form.get("token_hash"),
    password = form.get("password"),
    confirm = form.get("confirm");
  if (
    typeof token !== "string" ||
    !/^[a-zA-Z0-9_-]{12,256}$/.test(token) ||
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128 ||
    password !== confirm
  )
    return { ok: false };
  const db = await createClient();
  if (!db) return { ok: false };
  const { data, error } = await db.auth.verifyOtp({
    token_hash: token,
    type: "recovery",
  });
  if (error || !data.user) return { ok: false };
  const { data: member, error: memberError } = await db
    .from("shop_members")
    .select("role")
    .eq("user_id", data.user.id)
    .is("disabled_at", null)
    .maybeSingle();
  if (memberError || !member) {
    await db.auth.signOut({ scope: "local" });
    return { ok: false };
  }
  const updated = await db.auth.updateUser({ password });
  if (updated.error) {
    await db.auth.signOut({ scope: "local" });
    return { ok: false };
  }
  const revoked = await db.auth.signOut({ scope: "global" });
  if (revoked.error) {
    await db.auth.signOut({ scope: "local" });
    redirect("/sign-in?reset=1&sessions=review");
  }
  redirect("/sign-in?reset=1");
}
