import javascript from "@eslint/js";
import next from "@next/eslint-plugin-next";
import { defineConfig, globalIgnores } from "eslint/config";
import typescript from "typescript-eslint";

const readOnly = (names) =>
  Object.fromEntries(names.split(" ").map((name) => [name, "readonly"]));

export default defineConfig([
  globalIgnores([".next/**", "out/**", "coverage/**", "next-env.d.ts"]),
  javascript.configs.recommended,
  ...typescript.configs.recommended,
  {
    files: ["public/diary.mjs", "public/diary-store*.mjs"],
    languageOptions: {
      globals: readOnly(
        "indexedDB localStorage window Event crypto fetch AbortSignal AbortController navigator setTimeout clearTimeout document URLSearchParams location history setInterval isSecureContext",
      ),
    },
  },
  {
    files: ["public/mydiary-offline.mjs"],
    languageOptions: {
      globals: readOnly(
        "document window navigator location URL clearTimeout setTimeout requestAnimationFrame cancelAnimationFrame",
      ),
    },
  },
  {
    files: ["public/diary-sw.js"],
    languageOptions: {
      globals: readOnly("self caches Request Response URL fetch"),
    },
  },
  {
    files: ["app/**/*.{ts,tsx}"],
    extends: [next.configs["core-web-vitals"]],
  },
]);
