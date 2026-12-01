import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "../_supabase/server";

export const shopAccess = cache(async () => {
  const db = await createClient();
  if (!db) return { status: "signed-out" as const };

  const { data, error } = await db.auth.getClaims();
  const userId = data?.claims.sub;
  if (error || !userId) return { status: "signed-out" as const };

  const { data: member, error: membershipError } = await db
    .from("shop_members")
    .select(
      "role,can_manage_catalogue,can_manage_prices,can_view_price_history",
    )
    .eq("user_id", userId)
    .is("disabled_at", null)
    .maybeSingle();
  if (membershipError || !member) return { status: "no-membership" as const };

  const manager = member.role === "owner" || member.role === "admin";
  return {
    status: "active" as const,
    db,
    edit: manager || member.can_manage_catalogue === true,
    prices: manager || member.can_manage_prices === true,
    history: manager || member.can_view_price_history === true,
  };
});

export async function requireMember() {
  const member = await shopAccess();
  if (member.status === "signed-out") redirect("/sign-in");
  if (member.status === "no-membership") redirect("/staff");
  return member;
}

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
