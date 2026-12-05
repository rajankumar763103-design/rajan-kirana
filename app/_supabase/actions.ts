"use server";

import { redirect } from "next/navigation";
import { createClient } from "./server";
import { notebookMode } from "./notebook";

export async function signIn(formData: FormData) {
  const email = formData.get("email");
  const password = formData.get("password");
  if (
    typeof email !== "string" ||
    !email.trim() ||
    email.length > 254 ||
    typeof password !== "string" ||
    !password ||
    password.length > 1024
  ) {
    redirect("/sign-in?error=credentials");
  }

  const supabase = await createClient();
  if (!supabase) redirect("/sign-in");

  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) redirect("/sign-in?error=credentials");
  redirect(
    (await notebookMode()).kind !== "disabled"
      ? "/mydiary/home?session=ready"
      : "/diary.html?session=ready",
  );
}

export async function signOut() {
  const supabase = await createClient();
  if (supabase) {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) redirect("/staff?error=sign-out");
  }
  redirect("/sign-in");
}
