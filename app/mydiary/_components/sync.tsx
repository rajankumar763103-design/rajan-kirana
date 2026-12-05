"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

type LocalEntry = {
  id: string;
  display_name: string | null;
  unit_label: string | null;
  aliases: string[];
};
type Saved = {
  scope: string;
  savedAt: number;
  validUntil: number;
  counts: { entries: number };
  entries: LocalEntry[];
};
type Store = {
  savedDiary: (version: number) => Promise<Saved | null>;
  syncDiary: (options: {
    version: number;
    afterEdit?: boolean;
  }) => Promise<string>;
  finishLogin: () => Promise<void>;
  diaryBlock: () => Promise<string | null>;
  onDiaryChange: (listener: () => void) => () => void;
};
const modulePath = "/diary-store.mjs";
const loadStore = () =>
  import(/* webpackIgnore: true */ modulePath) as Promise<Store>;
const minute = 60_000;
const Sync = createContext({
  online: true,
  saved: null as Saved | null,
  result: "",
  busy: false,
  run: () => {},
});
export const useNotebookSync = () => useContext(Sync);

export function NotebookSync({
  scope,
  children,
  preserveDrafts,
}: {
  preserveDrafts: boolean;
  scope: string;
  children: ReactNode;
}) {
  const [online, setOnline] = useState(true);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [result, setResult] = useState("");
  const path = usePathname();
  const params = useSearchParams();
  const justSignedIn = params.get("session") === "ready";
  const [signInReady, setSignInReady] = useState(!justSignedIn);
  const notice = params.get("notice");
  const read = useCallback(async () => {
    const record = await (await loadStore()).savedDiary(2).catch(() => null);
    setSaved(record?.scope === scope ? record : null);
    return record?.scope === scope ? record : null;
  }, [scope]);
  const refresh = useCallback(
    async (force: boolean) => {
      if (!navigator.onLine) return;
      setBusy(true);
      try {
        const outcome = await (
          await loadStore()
        ).syncDiary({ version: 2, afterEdit: force });
        setResult(outcome);
        if (outcome === "denied") window.location.replace("/sign-in");
        await read();
      } catch {
        setResult("failed");
      } finally {
        setBusy(false);
      }
    },
    [read],
  );

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    const connectivity = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) void refresh(false);
      else if (!preserveDrafts && navigator.serviceWorker?.controller)
        window.location.reload();
    };
    window.addEventListener("online", connectivity);
    window.addEventListener("offline", connectivity);
    setOnline(navigator.onLine);
    const watch = window.setInterval(() => void read().catch(() => {}), 15_000);
    const poll = window.setInterval(() => void refresh(false), 5 * minute);
    const visibility = () => {
      if (!document.hidden) void read().catch(() => {});
    };
    document.addEventListener("visibilitychange", visibility);
    void (async () => {
      try {
        const store = await loadStore();
        if (cancelled) return;
        if (justSignedIn) {
          await store.finishLogin().catch(() => {});
          if (!cancelled) setSignInReady(true);
          // A reload must not later consume a different sign-in attempt from another tab.
          const url = new URL(location.href);
          url.searchParams.delete("session");
          window.history.replaceState(null, "", url);
        }
        if ("serviceWorker" in navigator)
          void navigator.serviceWorker
            .register("/diary-sw.js", { scope: "/" })
            .catch(() => {});
        const record = await read();
        unsubscribe = store.onDiaryChange(() => {
          void (async () => {
            const latest = await store.savedDiary(2).catch(() => null);
            if (
              (await store.diaryBlock()) ||
              (latest && latest.scope !== scope)
            )
              setBlocked(true);
            await read();
          })().catch(() => {});
        });
        if (cancelled) return unsubscribe();
        if (!record || Date.now() - record.savedAt > 25_000 || notice)
          void refresh(!record || Boolean(notice));
      } catch {
        if (!cancelled) setResult("failed");
      }
    })();
    return () => {
      cancelled = true;
      unsubscribe?.();
      window.removeEventListener("online", connectivity);
      window.removeEventListener("offline", connectivity);
      document.removeEventListener("visibilitychange", visibility);
      clearInterval(watch);
      clearInterval(poll);
    };
  }, [justSignedIn, notice, path, preserveDrafts, read, refresh, scope]);

  return (
    <Sync.Provider
      value={{ online, saved, result, busy, run: () => void refresh(true) }}
    >
      {online && !blocked && signInReady ? (
        children
      ) : (
        <main className="md-width md-main">
          <p className="md-sync-warning">
            {!signInReady
              ? "Opening myDiary…"
              : blocked
                ? "The shop session changed. Sign in again to open myDiary."
                : preserveDrafts
                  ? "Reconnect to save your pending rate changes."
                  : "Offline. Open myDiary again to view the saved catalogue if it is available."}
          </p>
        </main>
      )}
    </Sync.Provider>
  );
}

export function OnlineIndicator() {
  const { online } = useContext(Sync);
  return (
    <span className={"md-indicator" + (online ? "" : " md-offline")}>
      <i aria-hidden="true" />
      {online ? "Online" : "Offline"}
    </span>
  );
}

export function SnapshotWarning() {
  const { online, saved, result } = useContext(Sync);
  if (
    online &&
    result !== "failed" &&
    (!saved || Date.now() - saved.savedAt < 15 * minute)
  )
    return null;
  return (
    <p className="md-sync-warning">
      {saved
        ? "Saved data may be out of date. Check Sync Data in Settings."
        : "Offline data is unavailable. Connect and sync in Settings."}
    </p>
  );
}

export function SyncDetails() {
  const { online, saved, busy, run, result } = useContext(Sync);
  const last = saved
    ? new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata",
      }).format(saved.savedAt)
    : null;
  return (
    <section className="md-detail-section" aria-labelledby="sync-heading">
      <h2 id="sync-heading">Sync Data</h2>
      <p role="status">
        {busy
          ? "Syncing…"
          : result === "failed"
            ? "Sync failed. Your last valid saved copy is kept."
            : last
              ? "Ready offline"
              : "Offline data unavailable"}
      </p>
      <p className="md-muted">Last successful sync {last ?? "—"}</p>
      <button className="md-outline" disabled={busy || !online} onClick={run}>
        Sync Now
      </button>
    </section>
  );
}
