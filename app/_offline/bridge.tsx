"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { Language } from "../_catalogue/types";

const modulePath = "/diary-store-v3.mjs";
type Store = {
  clearDiary: (reason: "login" | "logout" | "denied") => Promise<void>;
  syncDiary: (options?: { afterEdit?: boolean }) => Promise<string>;
  savedDiary: () => Promise<{ savedAt: number } | null>;
};
function diaryStore(): Promise<Store> {
  return import(/* webpackIgnore: true */ modulePath) as Promise<Store>;
}

export function markDiaryEdited() {
  try {
    localStorage.setItem("rajan-diary-edit", crypto.randomUUID());
  } catch {
    /* Same-tab refresh still runs. */
  }
  window.dispatchEvent(new Event("rajan-diary-edit"));
}

export async function clearLocalSession(reason: "login" | "logout") {
  // Mark immediately even if the module cannot load during a transport failure.
  try {
    localStorage.setItem("rajan-diary-login-state", reason);
  } catch {
    /* IndexedDB also records it. */
  }
  try {
    await (await diaryStore()).clearDiary(reason);
  } catch {
    /* Sign-in stays available if storage is disabled. */
  }
}

export function SessionForm({
  action,
  reason,
  children,
  className,
}: {
  action: (data: FormData) => Promise<void>;
  reason: "login" | "logout";
  children: ReactNode;
  className?: string;
}) {
  return (
    <form
      className={className}
      action={async (data) => {
        await clearLocalSession(reason);
        if (reason === "logout" && !navigator.onLine) return;
        await action(data);
      }}
    >
      {children}
    </form>
  );
}

export function DiaryBridge({
  language,
  member,
}: {
  language: Language;
  member: boolean;
}) {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname === "/mydiary" || pathname.startsWith("/mydiary/")) return;
    try {
      localStorage.setItem("rajan-diary-language", language);
    } catch {
      /* Language remains in the cookie. */
    }
    async function refresh(afterEdit = false) {
      if (!member || !navigator.onLine) return;
      try {
        const local = await diaryStore();
        const saved = await local.savedDiary();
        if (afterEdit || !saved || Date.now() - saved.savedAt > 25_000) {
          await local.syncDiary({ afterEdit });
        }
      } catch {
        /* The protected online screens work with storage disabled. */
      }
    }
    const online = () => void refresh();
    const saved = () => void refresh(true);
    const stopIfOffline = (event: SubmitEvent) => {
      if (navigator.onLine) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      window.alert(
        language === "hi"
          ? "बदलाव के लिए इंटरनेट जोड़ें।"
          : "Connect to the internet to save changes.",
      );
    };
    window.addEventListener("online", online);
    window.addEventListener("rajan-diary-edit", saved);
    document.addEventListener("submit", stopIfOffline, true);
    if (new URLSearchParams(location.search).get("result") === "saved") {
      markDiaryEdited();
    } else if (
      pathname.startsWith("/product/") &&
      new URLSearchParams(location.search).get("saved") === "1"
    ) {
      void refresh(true);
    } else {
      online();
    }
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("rajan-diary-edit", saved);
      document.removeEventListener("submit", stopIfOffline, true);
    };
  }, [language, member, pathname]);
  return null;
}
