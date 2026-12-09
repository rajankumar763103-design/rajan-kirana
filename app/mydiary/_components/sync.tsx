"use client";

import { useSearchParams } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  indexNotebook,
  olderSnapshot,
  validNotebook,
} from "../../../public/mydiary-data.mjs";
import type { NotebookSnapshot } from "../_lib/snapshot";

type Saved = NotebookSnapshot & { savedAt: number; validUntil: number };
type Store = {
  savedDiary: (version: number) => Promise<Saved | null>;
  syncDiary: (options: {
    version: number;
    afterEdit?: boolean;
  }) => Promise<string>;
  saveNotebook: (snapshot: NotebookSnapshot) => Promise<string>;
  finishLogin: () => Promise<void>;
  sendLogout: () => Promise<boolean>;
  diaryBlock: () => Promise<string | null>;
  onDiaryChange: (listener: () => void) => () => void;
};
const modulePath = "/diary-store-v3.mjs";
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
  acceptSave: (_snapshot: NotebookSnapshot | null | undefined): boolean => {
    void _snapshot;
    return false;
  },
  saved: null as Saved | null,
  searchIndex: [] as ReturnType<
    typeof indexNotebook<NotebookSnapshot["entries"][number]>
  >,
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
  const request = useRef<Promise<string> | null>(null);
  const reading = useRef<Promise<Saved | null> | null>(null);
  const lastNotice = useRef("");
  const notice = useSearchParams().get("notice") ?? "";

  const show = useCallback(
    (record: Saved) => {
      if (record.scope !== scope) return;
      setSaved((previous) =>
        !previous ||
        olderSnapshot(previous.generatedAt, record.generatedAt) ||
        (previous.generatedAt === record.generatedAt &&
          previous.savedAt !== record.savedAt)
          ? record
          : previous,
      );
    },
    [scope],
  );

  const read = useCallback(() => {
    if (reading.current) return reading.current;
    const task = (async () => {
      const store = await loadStore();
      const url = new URL(location.href);
      if (url.searchParams.get("session") === "ready") {
        await store.finishLogin();
        url.searchParams.delete("session");
        window.history.replaceState(null, "", url);
      }
      const [record, block] = await Promise.all([
        store.savedDiary(2),
        store.diaryBlock(),
      ]);
      if (block || (record && record.scope !== scope)) {
        setSaved(null);
        setBlocked(true);
        return null;
      }
      if (record) show(record);
      return record;
    })().finally(() => {
      reading.current = null;
    });
    reading.current = task;
    return task;
  }, [scope, show]);

  const refresh = useCallback(
    (afterEdit = false) => {
      if (!navigator.onLine) return Promise.resolve("offline");
      if (request.current && !afterEdit) return request.current;
      const task = (async () => {
        const outcome = await (
          await loadStore()
        ).syncDiary({ version: 2, afterEdit });
        if (outcome === "denied") {
          setSaved(null);
          window.location.replace("/sign-in");
        } else if (outcome === "saved" || outcome === "current") {
          await read();
        }
        return outcome;
      })()
        .catch(() => "failed")
        .then((outcome) => {
          if (request.current === task) {
            request.current = null;
            setResult(outcome);
            setBusy(false);
          }
          return outcome;
        });
      request.current = task;
      setBusy(true);
      return task;
    },
    [read],
  );

  const beginEdit = useCallback(() => {
    if (!navigator.onLine) {
      setConnectionMessage(connectMessage);
      return false;
    }
    setConnectionMessage("");
    setMode((previous) => (previous === "offline" ? "auto" : previous));
    return true;
  }, []);

  const finishAuto = useCallback(() => {
    setMode((previous) => (previous === "auto" ? "offline" : previous));
  }, []);

  const complete = useCallback(async () => {
    const outcome = await refresh(true);
    if (outcome !== "saved" && outcome !== "current") return false;
    finishAuto();
    return true;
  }, [finishAuto, refresh]);

  const acceptSave = useCallback(
    (snapshot: NotebookSnapshot | null | undefined) => {
      if (!snapshot || snapshot.scope !== scope || !validNotebook(snapshot)) {
        void complete();
        return false;
      }
      // Ignore the status of any older request once the write supplies authoritative data.
      request.current = null;
      setBusy(false);
      const savedAt = Date.now();
      show({ ...snapshot, savedAt, validUntil: savedAt + 72 * 60 * minute });
      void (async () => {
        const outcome = await (
          await loadStore()
        )
          .saveNotebook(snapshot)
          .catch(() => "failed");
        if (outcome === "saved" || outcome === "current") {
          setResult(outcome);
          finishAuto();
        } else if (outcome === "failed") {
          setResult("failed");
        } else if (outcome === "blocked") {
          setSaved(null);
          setBlocked(true);
        }
      })().catch(() => setResult("failed"));
      return true;
    },
    [complete, finishAuto, scope, show],
  );

  const maySync = useEffectEvent((record = saved) => {
    if (blocked && navigator.onLine) {
      void (async () => {
        const store = await loadStore();
        if (
          (await store.diaryBlock()) === "logout" &&
          (await store.sendLogout())
        )
          window.location.replace("/sign-in");
      })().catch(() => {});
      return;
    }
    if (mode !== "offline" || !record) void refresh();
  });

  useEffect(() => {
    if (mode !== "offline" && connected) void refresh();
  }, [mode, connected, refresh]);

  useEffect(() => {
    // Product forms return their fresh snapshot. The notice also supports existing admin redirects.
    if (
      notice &&
      notice !== lastNotice.current &&
      !["added", "updated", "rate", "corrected", "removed"].includes(notice)
    )
      void complete();
    lastNotice.current = notice;
  }, [notice, complete]);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(
      () => {
        setSaved((current) => (current === saved ? null : current));
        void refresh();
      },
      Math.max(0, saved.validUntil - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [refresh, saved]);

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
    const visibility = () => {
      if (!document.hidden)
        void read()
          .catch(() => null)
          .then((record) => {
            if (!record || Date.now() - record.savedAt > 5 * minute)
              maySync(record);
          });
    };
    window.addEventListener("online", connectivity);
    window.addEventListener("offline", connectivity);
    document.addEventListener("visibilitychange", visibility);
    setConnected(navigator.onLine);
    void (async () => {
      try {
        const store = await loadStore();
        if (cancelled) return;
        unsubscribe = store.onDiaryChange(() => void read().catch(() => {}));
        const record = await read();
        if (!record && !(await store.diaryBlock())) maySync(record);
      } catch {
        if (!cancelled) setResult("failed");
      }
    })();
    if ("serviceWorker" in navigator)
      void navigator.serviceWorker
        .register("/diary-sw.js", { scope: "/" })
        .catch(() => {});
    return () => {
      cancelled = true;
      unsubscribe?.();
      window.removeEventListener("online", connectivity);
      window.removeEventListener("offline", connectivity);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [read]);

  useEffect(() => {
    if (mode !== "manual") return;
    const timer = window.setInterval(() => void refresh(), 5 * minute);
    return () => window.clearInterval(timer);
  }, [mode, refresh]);

  const toggle = useCallback(() => {
    if (!navigator.onLine) {
      setConnectionMessage(connectMessage);
      return;
    }
    setConnectionMessage("");
    setMode((previous) => (previous === "offline" ? "manual" : "offline"));
  }, []);

  return (
    <Sync.Provider
      value={{
        online: connected && mode !== "offline",
        connected,
        beginEdit,
        toggle,
        complete,
        acceptSave,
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
