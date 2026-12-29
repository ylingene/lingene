# Working on this site

A Gatsby photo portfolio. Browser tests in `e2e/` check the built site.

## Commands

- `yarn test`: builds the site and runs every check. About 30 seconds once the photos have been processed; the first build takes much longer.
- `yarn test lightbox.spec.ts`: runs one spec. It still builds first.
- `REUSE_SERVER=1 yarn test`: tests whatever is already being served on port 9000, without rebuilding. Changes made since that build aren't tested.
- `yarn test:visual:update`: rebuilds, then replaces the saved screenshots. See below before running it.
- `node scripts/compare-builds.mts current=<folder> fix=<folder>`: serves builds side by side to compare by hand, and logs resizes, errors and possible crashes in each open page. Add `--lan` to open them on a phone, or `--help` for the other options. When testing is done, delete the copied builds, after checking that nothing else uses them. The `debugging-workflow` skill explains how to use it.
- `yarn lint`: checks the code with ESLint.
- `yarn format:check`: checks formatting. `yarn format` fixes it.
- `yarn typecheck`: checks the types in TypeScript files. Gatsby doesn't check them when it builds, so a type error won't stop `yarn test`.

## Testing rules

- Run `yarn test` before calling a change done.
- Never skip, loosen or delete a test to get a pass. If a test looks wrong, say so and ask.
- Before writing a new test, consider strengthening an existing one. Add a separate test when it checks a different behavior.
- If a behavior exists on both desktop and mobile, test both.
- Test what the code has to cope with, not a copy of how one browser or app version behaves. If a test is based on something seen in a real browser, note its version and the date in a comment.
- When adding or changing a test, break the behavior it covers and check that the test fails. Then undo the break. If a fix has several parts, do this for each part, and say if no test covers one.

## Where types go

Keep a type close to the code it describes. Use the first rule that fits:

1. Used in one file: define it there, and don't export it.
2. Used elsewhere, but one file owns it: export it from that file, such as `HeaderProps` in `header.tsx`. The owner is the file that would be the reason for changing the type.
3. Describes the result of one page's query: put it next to that query.
4. Shared, with no clear owner: put it in `src/types/`, in a file named by topic, such as `photo.ts`. Don't collect unrelated types in one file.
5. Describes imports that aren't TypeScript, such as `.svg`: use a `.d.ts` file in `src/types/`.

Build on an existing type, such as with `Pick`, instead of copying it.

## Code comments

Write a comment only for what the code and names can't show, such as a workaround. If simpler code or a better name would remove the need for it, do that instead.

- Write for someone who hasn't seen the pull request or the discussion behind it.
- Name the thing. Avoid "it", "one", "here" or "this" unless the same sentence says what it means.
- Say what would go wrong without the code, not only that it's needed.
- Explain a tool's own terms, or leave them out.
- Put a comment about a field on that field, as `/** */`.
- Before committing, read each new comment without the code around it. If it doesn't make sense, rewrite or delete it.

## Screenshots

The images in `e2e/screenshots/` are the expected look of the main pages, with photos hidden. They're compared on macOS only, and skipped elsewhere.

- Update them only for an intended design or content change, and ask first.
- Look at every changed image before committing it.
- Say in the PR which images changed and why.

## Known exceptions

Never add to these to get a pass:

- `PAGES_WITHOUT_IMAGE` in `share-tags.spec.ts` lists pages without a share image. Remove a page once it has one.

## Deploying

Merging to `master` publishes the site. Once the checks pass, the `deploy` job in `test.yml` publishes the build they ran on, about 7 minutes after the merge.

- Never merge a pull request into `master` unless the user explicitly approves merging that pull request. Passing checks, an approving review or approval of an earlier pull request don't count. The same goes for turning on auto-merge or pushing straight to `master`.
- Finish iPhone testing and run `yarn test` on a Mac before merging. CI doesn't compare the screenshots.
- To undo a deploy, revert the commit on `master`.
- If `master` moves on before a deploy starts, that deploy is skipped and the newer commit's run publishes instead.
- `yarn deploy` doesn't update the site any more. It's only a fallback: in the repository settings, first set the Pages source back to the `gh-pages` branch, and allow that branch to deploy to the `github-pages` environment.

## Photos in CI

Photos are stored in Git LFS, which allows 10 GiB of downloads a month. To stay under that, CI downloads them once and keeps them in the GitHub Actions cache for later runs.

- GitHub deletes a cache that goes unused for 7 days. `keep-photos.yml` refreshes it twice a week, and fills it again if it's gone.
- If a pull request run stops with "There's no photo cache", run the "Keep photos" workflow on `master`, then re-run it. Don't remove that check: without it, every push downloads all the photos.
- Before each push, `.githooks/pre-push` checks that the cache exists and fills it if not. If a commit warns that this check isn't set up, run `yarn install`. It needs Git 2.54 or later.
- Never push with `--no-verify`. It also skips uploading new photos.

## Installing or upgrading packages

Only Yarn may change `yarn.lock`. Never edit it with an editor, shell command or script, or edit a copy and put it back.

- Direct packages: use `yarn add`, `yarn upgrade` or `yarn remove`. After editing `package.json`, run `yarn install`.
- Indirect packages: run `yarn upgrade` with no package names. It can also move direct packages within their ranges, so list those in the PR. To force one version, ask before adding `resolutions` to `package.json`.
- Rebase conflicts in `yarn.lock`: resolve `package.json` first, then run `yarn install`.
- To see which version is installed, use `yarn why <package>`.

## Not covered by the tests

- iPhone crashes from GPU memory, pinch-zoom or rotating. Tests guard against known causes, but passing them doesn't show that a phone copes.
- Whether photos open in the lightbox without a delay after the tab has been idle. The code loads them early, on hover, touch or focus, but only a real browser left idle shows whether that's enough.

For changes to the gallery, its images or PhotoSwipe, including upgrades, also test on an iPhone with the `/ios-mobile-testing` skill.
