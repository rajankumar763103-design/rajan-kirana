import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "../_supabase/server";

export const requireMember = cache(async () => {
  const db = await createClient();
  if (!db) redirect("/sign-in");

  const { data, error } = await db.auth.getClaims();
  const userId = data?.claims.sub;
  if (error || !userId) redirect("/sign-in");

  const { data: member, error: membershipError } = await db
    .from("shop_members")
    .select(
      "role,can_manage_catalogue,can_manage_prices,can_view_price_history",
    )
    .eq("user_id", userId)
    .is("disabled_at", null)
    .maybeSingle();
  if (membershipError || !member) redirect("/staff");

  const manager = member.role === "owner" || member.role === "admin";
  return {
    db,
    edit: manager || member.can_manage_catalogue === true,
    prices: manager || member.can_manage_prices === true,
    history: manager || member.can_view_price_history === true,
  };
});

export async function requirePermission(permission: "edit" | "prices") {
  const member = await requireMember();
  if (!member[permission]) notFound();
  return member.db;
}

export function readResult<T>(result: { data: T | null; error: unknown }) {
  if (result.error || result.data === null)
    throw new Error("Catalogue data could not be loaded");
  return result.data;
}
