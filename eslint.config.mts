// `gatsby develop` doesn't use this file. It shows Gatsby's own warnings, from
// the copy of ESLint 7 that's installed with Gatsby, and only for JavaScript.
// Don't add an .eslintrc file or "eslintConfig" in package.json: Gatsby would
// turn off most of its warnings.
//
// Keep ESLint on version 9 until eslint-plugin-react and eslint-plugin-jsx-a11y
// support version 10.
import { fileURLToPath } from "node:url"
import { includeIgnoreFile } from "@eslint/compat"
import js from "@eslint/js"
import type { ESLint } from "eslint"
import prettier from "eslint-config-prettier/flat"
import jsxA11y from "eslint-plugin-jsx-a11y"
import react from "eslint-plugin-react"
import reactHooks from "eslint-plugin-react-hooks"
import { defineConfig, globalIgnores } from "eslint/config"
import globals from "globals"
import tseslint from "typescript-eslint"

export default defineConfig([
    includeIgnoreFile(fileURLToPath(new URL(".gitignore", import.meta.url))),
    // Includes the other copies of this site in .claude/worktrees
    globalIgnores(["**/.*"], "Hidden files and folders"),
    {
        files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts}"],
        extends: [
            js.configs.recommended,
            react.configs.flat.recommended,
            jsxA11y.flatConfigs.recommended,
        ],
        // The cast is needed because this plugin groups some configs under `configs.flat`,
        // which ESLint's plugin type doesn't allow
        plugins: { "react-hooks": reactHooks as ESLint.Plugin },
        languageOptions: {
            ecmaVersion: 2021,
            // The e2e tests need both, because they also run code inside the page
            globals: { ...globals.browser, ...globals.node },
        },
        linterOptions: { reportUnusedDisableDirectives: true },
        rules: {
            // Not the plugin's recommended set, which also has rules for the
            // React Compiler. This site doesn't use it.
            "react-hooks/rules-of-hooks": "error",
            "react-hooks/exhaustive-deps": "warn",
            // Allow quotes and apostrophes in text. The others are usually typos.
            "react/no-unescaped-entities": ["error", { forbid: [">", "}"] }],
        },
        settings: { react: { version: "detect" } },
    },
    {
        files: ["**/*.{ts,tsx,mts}"],
        extends: [tseslint.configs.recommended],
        rules: {
            // Babel converts each file on its own, so it can't always tell that an
            // import is only a type
            "@typescript-eslint/consistent-type-imports": "error",
            // TypeScript checks props instead
            "react/prop-types": "off",
        },
    },
    // Must be last. Turns off the rules that overlap with Prettier.
    prettier,
])
