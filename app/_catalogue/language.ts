import { cookies } from "next/headers";
import { en } from "./translations/en";
import { hi } from "./translations/hi";
import type { Language } from "./types";

const cookieName = "catalogue-language";

export const messages = { en, hi };

export async function getLanguage(): Promise<Language> {
  return (await cookies()).get(cookieName)?.value === "hi" ? "hi" : "en";
}

export async function setLanguage(language: Language) {
  "use server";
  if (language !== "en" && language !== "hi") return;

  (await cookies()).set(cookieName, language, {
    httpOnly: false,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
