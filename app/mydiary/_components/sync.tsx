"use client";

import { useSearchParams } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { indexNotebook } from "../../../public/mydiary-data.mjs";
import type { Entry, Root } from "../_lib/model";

type LocalEntry = Omit<Entry, "revision"> & {
  revision: string;
  aliases: string[];
};
type Saved = {
  scope: string;
  savedAt: number;
  validUntil: number;
  counts: { entries: number };
  entries: LocalEntry[];
  roots: Root[];
  folders: Array<{ id: string; root_key: string; name: string }>;
  locations: Array<{
    entry_id: string;
    root_key: string;
    folder_id: string | null;
  }>;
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
const modulePath = "/diary-store-v2.mjs";
const loadStore = () =>
  import(/* webpackIgnore: true */ modulePath) as Promise<Store>;
const minute = 60_000;
const connectMessage = "Connect to the internet to edit or sync.";
const Sync = createContext({
  online: false,
  connected: true,
  beginEdit: (): boolean => false,
  toggle: () => {},
  complete: async () => false,
  saved: null as Saved | null,
  searchIndex: [] as ReturnType<typeof indexNotebook<LocalEntry>>,
  result: "",
  busy: false,
  run: () => {},
});
export const useNotebookSync = () => useContext(Sync);

export function NotebookSync({
  scope,
  children,
}: {
  scope: string;
  children: ReactNode;
}) {
  const [connected, setConnected] = useState(true);
  const [mode, setMode] = useState<"offline" | "auto" | "manual">("offline");
  const [connectionMessage, setConnectionMessage] = useState("");
  const [saved, setSaved] = useState<Saved | null>(null);
  const searchIndex = useMemo(
    () => (saved ? indexNotebook(saved.entries) : []),
    [saved],
  );
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [result, setResult] = useState("");
  const params = useSearchParams();
  const justSignedIn = params.get("session") === "ready";
  const notice = params.get("notice");
  const read = useCallback(async () => {
    const record = await (await loadStore()).savedDiary(2).catch(() => null);
    const current = record?.scope === scope ? record : null;
    setSaved((previous) =>
      previous?.savedAt === current?.savedAt ? previous : current,
    );
    return current;
  }, [scope]);
  const refresh = useCallback(
    async (force: boolean) => {
      if (!navigator.onLine) return "offline";
      setBusy(true);
      try {
        const outcome = await (
          await loadStore()
        ).syncDiary({ version: 2, afterEdit: force });
        setResult(outcome);
        if (outcome === "denied") window.location.replace("/sign-in");
        await read();
        return outcome;
      } catch {
        setResult("failed");
        return "failed";
      } finally {
        setBusy(false);
      }
    },
    [read],
  );
  function beginEdit() {
    if (!navigator.onLine) {
      setConnectionMessage(connectMessage);
      return false;
    }
    setConnectionMessage("");
    setMode((previous) => (previous === "manual" ? previous : "auto"));
    return true;
  }

  const complete = useCallback(async () => {
    if ((await refresh(true)) !== "saved") return false;
    setMode((previous) => (previous === "auto" ? "offline" : previous));
    return true;
  }, [refresh]);

  const maySync = useEffectEvent((record = saved) => {
    if (
      mode === "manual" ||
      (!record &&
        mode === "offline" &&
        result !== "hosting-login" &&
        result !== "denied")
    )
      void refresh(false);
  });

  useEffect(() => {
    if (notice) void complete();
  }, [notice, complete]);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(
      () => {
        setSaved((current) => (current === saved ? null : current));
      },
      Math.max(0, saved.validUntil - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [saved]);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    const connectivity = () => {
      setConnected(navigator.onLine);
      if (navigator.onLine) {
        setConnectionMessage("");
        maySync();
      }
    };
    window.addEventListener("online", connectivity);
    window.addEventListener("offline", connectivity);
    setConnected(navigator.onLine);
    const watch = window.setInterval(() => void read().catch(() => {}), minute);
    const poll = window.setInterval(() => maySync(), 5 * minute);
    const visibility = () => {
      if (!document.hidden)
        void read()
          .then((record) => {
            if (!record || Date.now() - record.savedAt > 5 * minute)
              maySync(record);
          })
          .catch(() => {});
    };
    document.addEventListener("visibilitychange", visibility);
    void (async () => {
      try {
        const store = await loadStore();
        if (cancelled) return;
        if (justSignedIn) {
          await store.finishLogin().catch(() => {});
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
            setSaved(latest?.scope === scope ? latest : null);
          })().catch(() => {});
        });
        if (cancelled) return unsubscribe();
        if (justSignedIn || !record) maySync(record);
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
  }, [justSignedIn, read, refresh, scope]);

  return (
    <Sync.Provider
      value={{
        online: connected && mode !== "offline",
        connected,
        beginEdit,
        toggle() {
          if (!navigator.onLine) {
            setConnectionMessage(connectMessage);
            return;
          }
          setConnectionMessage("");
          if (mode !== "offline") setMode("offline");
          else {
            setMode("manual");
            void refresh(false);
          }
        },
        complete,
        saved,
        searchIndex,
        result,
        busy,
        run() {
          if (beginEdit()) void complete();
        },
      }}
    >
      {blocked ? (
        <main className="md-width md-main">
          <p className="md-sync-warning">
            The shop session changed. Sign in again to open myDiary.
          </p>
        </main>
      ) : (
        <>
          {connectionMessage && (
            <p className="md-width md-sync-warning" role="status">
              {connectionMessage}
            </p>
          )}
          {children}
        </>
      )}
    </Sync.Provider>
  );
}

export function OnlineIndicator() {
  const { online, toggle } = useContext(Sync);
  return (
    <button
      type="button"
      className={"md-indicator" + (online ? "" : " md-offline")}
      onClick={toggle}
      aria-pressed={online}
      aria-label="Online mode"
    >
      <i aria-hidden="true" />
      {online ? "Online" : "Offline"}
    </button>
  );
}

export function SnapshotWarning() {
  const { connected, saved, result, busy } = useContext(Sync);
  if (connected && result === "hosting-login")
    return (
      <p className="md-sync-warning">
        Netlify access expired. Open staging in Chrome and sign in again to
        sync.
      </p>
    );
  if (
    busy ||
    (saved && result !== "failed" && Date.now() - saved.savedAt < 15 * minute)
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
  const { connected, saved, busy, run, result } = useContext(Sync);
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
          : result === "hosting-login"
            ? "Sign in to Netlify again to sync."
            : result === "failed"
              ? "Sync failed. Your last valid saved copy is kept."
              : last
                ? "Ready offline"
                : "Offline data unavailable"}
      </p>
      <p className="md-muted">Last successful sync {last ?? "—"}</p>
      <button
        className="md-outline"
        disabled={busy || !connected}
        onClick={run}
      >
        Sync Now
      </button>
    </section>
  );
}
