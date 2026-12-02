"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { dictionary } from "./register";
import type { Language } from "./types";

export function MainNav({ language }: { language: Language }) {
  const path = usePathname();
  const text = dictionary[language];
  const items = [
    { href: "/", label: text.home, icon: "home", active: path === "/" },
    {
      href: "/diary.html?all=1",
      label: text.products,
      icon: "products",
      active: /^\/(products|product|catalogue|search|edit)(\/|$)/.test(path),
    },
    {
      href: "/prices",
      label: text.prices,
      icon: "prices",
      active: path.startsWith("/prices"),
    },
    {
      href: "/staff",
      label: text.settings,
      icon: "settings",
      active: path.startsWith("/staff") || path.startsWith("/manage"),
    },
  ];
  const paths = {
    home: "M3 10l9-7 9 7v10h-6v-6H9v6H3z",
    products: "M4 7l8-4 8 4v10l-8 4-8-4zM4 7l8 4 8-4m-8 4v10M8 5l8 4",
    prices: "M6 5h12M6 9h12M8 5c7 0 7 8 0 8H6l8 7",
    settings: "M4 5h16M4 12h16M4 19h16M8 3v4m8 3v4m-8 3v4",
  };
  return (
    <nav className="main-nav" aria-label={text.staffArea}>
      <ul className="site-width">
        {items.map(({ href, label, icon, active }) => (
          <li key={href}>
            <Link href={href} aria-current={active ? "page" : undefined}>
              <svg
                viewBox="0 0 24 24"
                width="21"
                height="21"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
                strokeLinecap="round"
              >
                <path d={paths[icon as keyof typeof paths]} />
              </svg>
              <span>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
