// Keep the .cjs extension. Gatsby turns off its own dev server warnings when it
// finds an .eslintrc.js or .eslintrc.json, but it doesn't look for this one.
//
// Keep ESLint on version 7 until Gatsby is upgraded. `gatsby develop` loads the
// same copy, and Gatsby 4 doesn't support ESLint 9 or later.

/** @type {import("eslint").Linter.Config} */
module.exports = {
    root: true,
    extends: [
        "eslint:recommended",
        "plugin:react/recommended",
        "plugin:react-hooks/recommended",
        "plugin:jsx-a11y/recommended",
        // Must be last. Turns off the rules that overlap with Prettier.
        "prettier",
    ],
    // The e2e tests need both, because they also run code inside the page
    env: { browser: true, es2021: true, node: true },
    parserOptions: {
        ecmaFeatures: { jsx: true },
        ecmaVersion: 2021,
        sourceType: "module",
    },
    reportUnusedDisableDirectives: true,
    rules: {
        // Allow quotes and apostrophes in text. The others are usually typos.
        "react/no-unescaped-entities": ["error", { forbid: [">", "}"] }],
    },
    settings: { react: { version: "detect" } },
}
