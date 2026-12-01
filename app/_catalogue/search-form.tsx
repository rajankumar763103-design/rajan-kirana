"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { displayName } from "./names";
import { RateSummary } from "./purchase-summary";
import { dictionary } from "./register";
import type { Category, Language, ProductItem } from "./types";

export function SearchForm({
  language,
  query = "",
  category,
}: {
  language: Language;
  query?: string;
  category?: Category;
}) {
  const t = dictionary[language];
  const id = useId();
  const [value, setValue] = useState(query);
  const [expanded, setExpanded] = useState(false);
  const [result, setResult] = useState<{
    query: string;
    items: ProductItem[];
  }>();
  const term = value.trim();
  const categorySlug = category?.slug;
  const draw = expanded && term.length >= 2;
  useEffect(() => {
    if (!draw) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q: term,
          ...(categorySlug && { category: categorySlug }),
        });
        const response = await fetch(`/api/catalogue-search?${params}`, {
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data = (await response.json()) as { items: ProductItem[] };
        if (!controller.signal.aborted)
          setResult({ query: term, items: data.items });
      } catch {
        // Native form submission stays available if suggestions cannot load.
      }
    }, 170);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [term, draw, categorySlug]);

  const items = result?.query === term ? result.items : undefined;
  return (
    <div
      className="search-wrap"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setExpanded(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setExpanded(false);
        if (
          event.key === "ArrowDown" &&
          event.target === document.getElementById(id) &&
          draw
        ) {
          event.preventDefault();
          document.getElementById(`${id}-results`)?.querySelector("a")?.focus();
        }
      }}
    >
      <form className="search-form" role="search" action="/search" method="get">
        {category && (
          <input type="hidden" name="category" value={category.slug} />
        )}
        <label className="sr-only" htmlFor={id}>
          {t.searchLabel}
        </label>
        <input
          id={id}
          type="search"
          name="q"
          autoComplete="off"
          value={value}
          maxLength={120}
          placeholder={t.searchPlaceholder}
          onChange={(event) => {
            setValue(event.target.value);
            setExpanded(true);
          }}
          onFocus={() => setExpanded(true)}
          aria-controls={draw ? `${id}-results` : undefined}
        />
        <button type="submit">{t.search}</button>
      </form>
      {draw && (
        <div className="search-suggestions" id={`${id}-results`}>
          <p className={items?.length ? "sr-only" : undefined} role="status">
            {items
              ? items.length
                ? `${items.length} ${t.results}`
                : t.noMatches
              : t.loadingSearch}
          </p>
          {!!items?.length && (
            <ul>
              {items.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/product/${item.slug}`}
                    onClick={() => setExpanded(false)}
                  >
                    <strong>
                      {displayName(item.name[language], language)}
                    </strong>
                    {item.brand[language] && (
                      <span>{item.brand[language]}</span>
                    )}
                    <RateSummary rates={item.rates} language={language} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
