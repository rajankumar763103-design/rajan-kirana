"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { browseNotebook } from "../../../public/mydiary-data.mjs";
import {
  dateLabel,
  entryName,
  notebook,
  pageSize,
  parsePage,
  parsePlace,
  placeKey,
  productNotices,
  safeReturn,
  validId,
  withFrom,
  type Entry,
} from "../_lib/model";
import { HomeCategories } from "./home-categories";
import { InlineRate } from "./inline-rates";
import { ProductList } from "./product-list";
import { useNotebookSync } from "./sync";
import { SettingsContent } from "./settings";

const Browse = createContext({
  content: undefined as ReactNode,
  search: undefined as ReactNode,
  draft: "",
  setDraft: (() => {}) as (draft: string) => void,
});

export function LocalBrowseContent({ children }: { children: ReactNode }) {
  const { content, search } = useContext(Browse);
  return (
    <>
      <div hidden={Boolean(search)}>
        {search && content ? null : (content ?? children)}
      </div>
      {search}
    </>
  );
}

export function GlobalSearch() {
  const { draft, setDraft } = useContext(Browse);
  return (
    <div role="search" className="md-search">
      <input
        aria-label="Search all products"
        type="search"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        maxLength={120}
        placeholder="Search all products"
        autoComplete="off"
      />
    </div>
  );
}

const home = notebook + "/home";
const settings = notebook + "/settings";
const historyKey = "myDiaryLocalBrowse";
const productId = (path: string) => {
  const id = path.slice(notebook.length + 1);
  return path.startsWith(notebook + "/") && validId(id) ? id : null;
};

function ProductPreview({ entry, from }: { entry: Entry; from: string }) {
  const { connected, saved } = useNotebookSync();
  const assignments =
    saved?.locations.filter((location) => location.entry_id === entry.id) ?? [];
  const base = notebook + "/" + entry.id;
  return (
    <>
      <Link className="md-back" prefetch={false} href={from}>
        ← Back to products
      </Link>
      <div className="md-detail-header">
        <h1>{entryName(entry)}</h1>
        <p className="md-muted">{entry.unit_label ?? "Unit unknown"}</p>
      </div>
      <section className="md-detail-rate" aria-label="Current purchase rate">
        <div>
          <span>Current purchase rate</span>
          <small>{dateLabel(entry.purchase_date, entry.amount !== null)}</small>
        </div>
        <InlineRate entry={entry} />
      </section>
      <section className="md-detail-section">
        <h2>Categories</h2>
        <ul className="md-assigned">
          {assignments.map((assignment) => {
            const root = saved?.roots.find(
              (item) => item.root_key === assignment.root_key,
            );
            const folder = saved?.folders.find(
              (item) => item.id === assignment.folder_id,
            );
            const key = placeKey({
              root: assignment.root_key,
              folder: assignment.folder_id,
            });
            return (
              <li key={key}>
                {folder ? root?.name + " / " + folder.name : root?.name}
              </li>
            );
          })}
        </ul>
        {connected ? (
          <div className="md-section-title">
            <Link
              className="md-text-link"
              prefetch={false}
              href={withFrom(base, from, { history: "1" })}
            >
              Purchase history
            </Link>
            <Link
              className="md-text-link"
              prefetch={false}
              href={withFrom(base + "/edit", from, {
                revision: String(entry.revision),
              })}
            >
              Edit details
            </Link>
          </div>
        ) : (
          <p className="md-muted">
            Connect to view purchase history or edit details.
          </p>
        )}
      </section>
    </>
  );
}

function SearchResults({
  query,
  initialPage,
  notice,
}: {
  query: string;
  initialPage: number;
  notice: string;
}) {
  const { saved, searchIndex, busy } = useNotebookSync();
  const [selection, setSelection] = useState({ query, page: initialPage });
  const page = query === selection.query ? selection.page : 1;
  if (!saved || saved.validUntil <= Date.now())
    return (
      <p role="status">
        {busy
          ? "Loading the catalogue…"
          : "Offline catalogue unavailable. Connect to refresh it."}
      </p>
    );

  const { entries, more } = browseNotebook(
    saved,
    searchIndex,
    query,
    null,
    page,
    pageSize,
  );
  return (
    <ProductList
      q={query}
      notice={notice}
      page={page}
      place={null}
      categories={[]}
      subcategories={[]}
      entries={entries.map((entry) => ({
        ...entry,
        revision: Number(entry.revision),
      }))}
      more={more}
      onPage={(next) => {
        setSelection({ query, page: next });
        window.scrollTo(0, 0);
      }}
    />
  );
}

export function LocalBrowse({
  admin,
  children,
}: {
  admin: boolean;
  children: ReactNode;
}) {
  const { saved, searchIndex, connected, beginEdit } = useNotebookSync();
  const path = usePathname();
  const params = useSearchParams();
  const current = path + (params.size ? "?" + params : "");
  const [local, setLocal] = useState<string | null>(null);
  const [input, setInput] = useState({ url: "", value: "" });
  const draft = current === input.url ? input.value : (params.get("q") ?? "");
  const q = draft.trim().slice(0, 120);
  const browsing = path === notebook || path === home || path === settings;
  const id = productId(path);
  const snapshot = saved && saved.validUntil > Date.now() ? saved : null;

  useEffect(() => {
    const restore = (event: PopStateEvent) => {
      setLocal(event.state?.[historyKey] ?? null);
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  function open(url: URL) {
    if (!snapshot || url.origin !== location.origin || url.hash) return false;
    if (
      url.pathname !== notebook &&
      ((url.pathname !== home && url.pathname !== settings) || url.search) &&
      !(
        snapshot.entries.some(
          (entry) => entry.id === productId(url.pathname),
        ) && [...url.searchParams.keys()].every((key) => key === "from")
      )
    )
      return false;
    if (
      url.pathname === notebook &&
      [...url.searchParams.keys()].some(
        (key) => !["q", "place", "page", "resume"].includes(key),
      )
    )
      return false;
    const rawPlace = url.searchParams.get("place");
    const target = rawPlace ? parsePlace(rawPlace) : null;
    if (
      rawPlace &&
      (!target ||
        !snapshot.roots.some((root) => root.root_key === target.root) ||
        (target.folder &&
          !snapshot.folders.some(
            (folder) =>
              folder.id === target.folder && folder.root_key === target.root,
          )))
    )
      return false;
    const search = url.searchParams.toString();
    const next = url.pathname + (search ? "?" + search : "");
    if (next !== current)
      window.history.pushState({ [historyKey]: next }, "", next);
    else setInput({ url: "", value: "" });
    setLocal(next);
    if (!url.searchParams.has("resume")) window.scrollTo(0, 0);
    return true;
  }

  const noticeKey = params.get("notice") ?? "";
  const notice = Object.hasOwn(productNotices, noticeKey)
    ? productNotices[noticeKey]
    : "";
  const startPage = parsePage(params.get("page") ?? undefined);
  const rawPlace = params.get("place") ?? "";
  const hasPlace = Boolean(rawPlace);
  const entry = id && snapshot?.entries.find((item) => item.id === id);
  const detailFrom = safeReturn(params.get("from") ?? undefined);
  const places = useMemo(() => {
    const target = parsePlace(rawPlace);
    const root = snapshot?.roots.find((item) => item.root_key === target?.root);
    const folder = snapshot?.folders.find((item) => item.id === target?.folder);
    return target && root && (!target.folder || folder)
      ? {
          ...target,
          label: folder ? root.name + " / " + folder.name : root.name,
          isRakesh: false,
        }
      : null;
  }, [rawPlace, snapshot]);
  const searching = Boolean(q);
  const content = useMemo(() => {
    if (!searching && entry && (current === local || !connected)) {
      return (
        <ProductPreview
          entry={{ ...entry, revision: Number(entry.revision) }}
          from={detailFrom}
        />
      );
    }
    if (!searching && snapshot && path === home)
      return <HomeCategories categories={snapshot.roots} />;
    if (snapshot && path === settings) return <SettingsContent admin={admin} />;
    if (!searching && snapshot && path === notebook && (!hasPlace || places)) {
      const { entries, more } = browseNotebook(
        snapshot,
        searchIndex,
        "",
        places,
        startPage,
        pageSize,
      );
      return (
        <ProductList
          q=""
          notice={notice}
          page={startPage}
          place={places}
          categories={snapshot.roots}
          subcategories={snapshot.folders}
          entries={entries.map((item) => ({
            ...item,
            revision: Number(item.revision),
          }))}
          more={more}
        />
      );
    }
    if (current === local || (!connected && (browsing || id)))
      return (
        <p role="status">Offline data is unavailable. Connect to refresh it.</p>
      );
  }, [
    admin,
    browsing,
    connected,
    current,
    detailFrom,
    entry,
    hasPlace,
    id,
    local,
    notice,
    path,
    places,
    searching,
    searchIndex,
    snapshot,
    startPage,
  ]);
  const search =
    q && (snapshot || current === input.url || !connected) ? (
      <SearchResults
        key={current}
        query={q}
        notice={current === input.url ? "" : notice}
        initialPage={current === input.url ? 1 : startPage}
      />
    ) : undefined;

  return (
    <div
      onClickCapture={(event) => {
        if (
          event.defaultPrevented ||
          event.button ||
          event.metaKey ||
          event.ctrlKey ||
          event.altKey ||
          event.shiftKey
        )
          return;
        const link = (event.target as Element).closest<HTMLAnchorElement>(
          "a[href]",
        );
        if (!link || link.target || link.hasAttribute("download")) return;
        const url = new URL(link.href);
        if (
          url.origin === location.origin &&
          (url.pathname === notebook + "/new" ||
            url.pathname === notebook + "/settings/categories" ||
            /^\/mydiary\/[^/]+\/(edit|rate)$/.test(url.pathname)) &&
          !beginEdit()
        ) {
          event.preventDefault();
          return;
        }
        if (open(url)) event.preventDefault();
      }}
    >
      <Browse.Provider
        value={{
          content,
          search,
          draft,
          setDraft: (value) => setInput({ url: current, value }),
        }}
      >
        {children}
      </Browse.Provider>
    </div>
  );
}
