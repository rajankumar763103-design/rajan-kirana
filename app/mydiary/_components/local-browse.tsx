"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  createContext,
  useContext,
  useEffect,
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
              href={withFrom(base + "/edit", from)}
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
  const { saved, searchIndex, result } = useNotebookSync();
  const [page, setPage] = useState(initialPage);
  if (!saved || saved.validUntil <= Date.now() || result === "hosting-login")
    return <p role="status">Search is available after the catalogue syncs.</p>;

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
        setPage(next);
        window.scrollTo(0, 0);
      }}
    />
  );
}

export function LocalBrowse({ children }: { children: ReactNode }) {
  const { saved, searchIndex, connected, online, beginEdit, result } =
    useNotebookSync();
  const path = usePathname();
  const params = useSearchParams();
  const current = path + (params.size ? "?" + params : "");
  const [local, setLocal] = useState<string | null>(null);
  const [input, setInput] = useState({ url: "", value: "" });
  const draft = current === input.url ? input.value : (params.get("q") ?? "");
  const q = draft.trim().slice(0, 120);
  const browsing = path === notebook || path === home;
  const id = productId(path);
  const snapshot =
    saved && saved.validUntil > Date.now() && result !== "hosting-login"
      ? saved
      : null;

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
      (url.pathname !== home || url.search) &&
      !(
        (!online || !connected) &&
        productId(url.pathname) &&
        [...url.searchParams.keys()].every((key) => key === "from")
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
  const target = parsePlace(params.get("place") ?? "");
  const root = snapshot?.roots.find((item) => item.root_key === target?.root);
  const folder = snapshot?.folders.find((item) => item.id === target?.folder);
  const place =
    target && root && (!target.folder || folder)
      ? {
          ...target,
          label: folder ? root.name + " / " + folder.name : root.name,
          isRakesh: false,
        }
      : null;

  let content: ReactNode;
  const entry = id && snapshot?.entries.find((item) => item.id === id);
  if (entry && (current === local || !connected)) {
    content = (
      <ProductPreview
        entry={{ ...entry, revision: Number(entry.revision) }}
        from={safeReturn(params.get("from") ?? undefined)}
      />
    );
  } else if (snapshot && browsing && path === home) {
    content = <HomeCategories categories={snapshot.roots} />;
  } else if (snapshot && path === notebook && (!target || place)) {
    const { entries, more } = browseNotebook(
      snapshot,
      searchIndex,
      "",
      target,
      startPage,
      pageSize,
    );
    content = (
      <ProductList
        q=""
        notice={notice}
        page={startPage}
        place={place}
        categories={snapshot.roots}
        subcategories={snapshot.folders}
        entries={entries.map((item) => ({
          ...item,
          revision: Number(item.revision),
        }))}
        more={more}
      />
    );
  } else if (current === local || (!connected && (browsing || id))) {
    content = (
      <p role="status">
        Offline data is unavailable. Connect and sync in Settings.
      </p>
    );
  }

  const search =
    q && (snapshot || current === input.url || !connected) ? (
      <SearchResults
        key={q + "/" + startPage}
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
