import javascript from "@eslint/js";
import next from "@next/eslint-plugin-next";
import { defineConfig, globalIgnores } from "eslint/config";
import typescript from "typescript-eslint";

export default defineConfig([
  globalIgnores([".next/**", "out/**", "coverage/**", "next-env.d.ts"]),
  javascript.configs.recommended,
  ...typescript.configs.recommended,
  {
    files: ["app/**/*.{ts,tsx}"],
    extends: [next.configs["core-web-vitals"]],
  },
]);
