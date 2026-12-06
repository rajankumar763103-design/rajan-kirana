"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { browseNotebook } from "../../../public/mydiary-data.mjs";
import {
  listHref,
  notebook,
  pageSize,
  parsePage,
  parsePlace,
} from "../_lib/model";
import { HomeCategories } from "./home-categories";
import { ProductList } from "./product-list";
import { useNotebookSync } from "./sync";

const BrowseContent = createContext<ReactNode>(undefined);

export function LocalBrowseContent({ children }: { children: ReactNode }) {
  return useContext(BrowseContent) ?? children;
}

const home = notebook + "/home";
const historyKey = "myDiaryLocalBrowse";

export function LocalBrowse({ children }: { children: ReactNode }) {
  const { saved, searchIndex, online, dirty, result } = useNotebookSync();
  const path = usePathname();
  const params = useSearchParams();
  const current = path + (params.size ? "?" + params : "");
  const [local, setLocal] = useState<string | null>(null);
  const active = current === local;
  const snapshot = saved && online && result !== "hosting-login" ? saved : null;

  useEffect(() => {
    const restore = (event: PopStateEvent) =>
      setLocal(event.state?.[historyKey] ?? null);
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  useEffect(() => {
    if (!active || !online) return;
    if (!snapshot || snapshot.validUntil <= Date.now()) {
      window.location.reload();
      return;
    }
    const timer = window.setTimeout(
      () => window.location.reload(),
      snapshot.validUntil - Date.now(),
    );
    return () => window.clearTimeout(timer);
  }, [active, online, snapshot]);

  function open(href: string) {
    if (!snapshot || snapshot.validUntil <= Date.now() || dirty) return false;
    const url = new URL(href, location.href);
    if (url.origin !== location.origin || url.hash) return false;
    if (url.pathname !== notebook && (url.pathname !== home || url.search))
      return false;
    if (
      [...url.searchParams.keys()].some(
        (key) => !["q", "place", "page"].includes(key),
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
    const next = url.pathname + url.search;
    if (next !== current || !active) {
      window.history.pushState({ [historyKey]: next }, "", next);
      setLocal(next);
    }
    window.scrollTo(0, 0);
    return true;
  }

  const q = (params.get("q") ?? "").trim().slice(0, 120);
  const page = parsePage(params.get("page") ?? undefined);
  const target = !q ? parsePlace(params.get("place") ?? "") : null;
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
  if (active) {
    if (snapshot && snapshot.validUntil > Date.now() && path === home) {
      content = <HomeCategories categories={snapshot.roots} />;
    } else if (snapshot && snapshot.validUntil > Date.now()) {
      const { entries, more } = browseNotebook(
        snapshot,
        searchIndex,
        q,
        target,
        page,
        pageSize,
      );
      content = (
        <ProductList
          q={q}
          page={page}
          place={place}
          categories={snapshot.roots}
          subcategories={snapshot.folders}
          entries={entries.map((entry) => ({
            ...entry,
            revision: Number(entry.revision),
          }))}
          more={more}
        />
      );
    } else content = <p role="status">Loading products…</p>;
  }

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
        if (
          link &&
          !link.target &&
          !link.hasAttribute("download") &&
          open(link.href)
        )
          event.preventDefault();
      }}
      onSubmitCapture={(event) => {
        const form = event.target;
        if (
          form instanceof HTMLFormElement &&
          form.matches("form.md-search") &&
          open(
            listHref({ q: String(new FormData(form).get("q") ?? "").trim() }),
          )
        )
          event.preventDefault();
      }}
    >
      <BrowseContent.Provider value={content}>
        {children}
      </BrowseContent.Provider>
    </div>
  );
}
