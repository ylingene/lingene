# Working on this site

A Gatsby photo portfolio. Browser tests in `e2e/` check the built site.

## Commands

-   `yarn test`: builds the site and runs every check. About 30 seconds once the photos have been processed; the first build takes much longer.
-   `yarn test lightbox.spec.js`: runs one spec. It still builds first.
-   `REUSE_SERVER=1 yarn test`: tests whatever is already being served on port 9000, without rebuilding. Changes made since that build aren't tested.
-   `yarn test:visual:update`: rebuilds, then replaces the saved screenshots. See below before running it.
-   `yarn lint`: checks the JavaScript with ESLint.
-   `yarn format:check`: checks formatting. `yarn format` fixes it.

CI runs both checks on every pull request. A pre-commit hook runs them on staged files, fixes what it can, and blocks the commit if a lint error is left.

## Testing rules

-   Run `yarn test` before calling a change done.
-   Never skip, loosen or delete a test to get a pass. If a test looks wrong, say so and ask.
-   When adding or changing a test, break the behavior it covers and check that the test fails. Then undo the break.

## Screenshots

The images in `e2e/screenshots/` are the expected look of the main pages, with photos hidden. They're compared on macOS only, and skipped elsewhere.

-   Update them only for an intended design or content change, and ask first.
-   Look at every changed image before committing it.
-   Say in the PR which images changed and why.

## Known exceptions

Never add to these to get a pass:

-   `photos aren't cropped on small tablets` in `gallery-layout.spec.js` is expected to fail. If it's reported as failing because it passed, the cropping is fixed: remove its `test.fail()`.
-   `PAGES_WITHOUT_IMAGE` and `PAGES_WITH_LARGE_IMAGE` in `share-tags.spec.js` list pages with known share image problems. Remove a page once it's fixed.

## Not covered by the tests

-   iPhone crashes from GPU memory or pinch-zoom. One test guards against a known cause, but passing it doesn't show that a phone copes.
-   Whether photos open in the lightbox without a delay after the tab has been idle. The code loads them early, on hover, touch or focus, but only a real browser left idle shows whether that's enough.

For changes to the gallery, its images or PhotoSwipe, including upgrades, also test on an iPhone with the `/ios-mobile-testing` skill.
