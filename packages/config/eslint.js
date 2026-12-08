import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

/**
 * Shared ESLint flat configuration.
 *
 * - JavaScript files: ESLint recommended rules.
 * - TypeScript files: typescript-eslint strict and stylistic rules with type information,
 *   resolved per file through the TypeScript project service (each workspace's tsconfig.json).
 * - Formatting rules are turned off; Prettier owns formatting.
 *
 * @param {{ tsconfigRootDir: string }} options Directory that contains the consumer's eslint.config.js.
 */
export function createConfig({ tsconfigRootDir }) {
  return defineConfig(
    globalIgnores(["**/dist/", "**/build/", "**/coverage/", "**/.expo/"]),
    {
      linterOptions: {
        reportUnusedDisableDirectives: "error",
      },
    },
    js.configs.recommended,
    {
      files: ["**/*.{ts,tsx,mts,cts}"],
      extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
      languageOptions: {
        parserOptions: {
          projectService: true,
          tsconfigRootDir,
        },
      },
    },
    prettier,
  );
}
