---
name: debugging-workflow
description: Find the cause of a bug on the lingene site and choose a fix, on desktop or mobile — measure the current site first, compare fixes side by side with logging (scripts/compare-builds.mjs), confirm the cause from evidence, then simplify the fix. Use when the user reports a crash, layout shift, flicker, stutter, slowness or lost scroll position, when a bug only shows up in some browsers or devices, or when they want to compare several fixes. Not needed for a simple bug with an obvious cause.
---

# Debugging a problem on the lingene site

Scale this to the bug. Most need steps 1, 4 and 6. Use the test links in step 3 when a bug has to be
judged by eye, or only shows up in a real browser or on a phone.

For anything on an iPhone, also read the `ios-mobile-testing` skill. It covers setup, Web Inspector,
crash logs and how iPhone browsers handle rotation.

## 1. Reproduce it on the current site

- Ask for the page, browser, device and exact steps if the user didn't give them.
- Measure the current site before trying a fix, with the steps you'll use for the fixes. Otherwise you
  can't tell a new problem from one that was already there.
- Check every browser the bug could affect. Chromium, WebKit and Firefox come with Playwright.
- If automated browsers don't show the bug, find out what the real one does differently, such as the
  order of its events. Then imitate that.

## 2. Prototype the fixes

- Start from a clean working tree. Build and copy the current site first (step 3).
- Change one thing per prototype, so a difference has one explanation.
- Don't commit prototypes. Save each one to the scratchpad and undo it before starting the next:
    ```bash
    git add -A && git diff --cached --binary > <scratchpad>/fix-a.diff && git apply -R --index <scratchpad>/fix-a.diff
    ```
    `git apply <scratchpad>/fix-a.diff` brings it back.
- Drop a prototype that doesn't help, rather than adding to it.

## 3. Compare them side by side

`scripts/compare-builds.mjs` serves each build on its own port and logs what every open page does. It
uses production builds, so don't use the dev server for this.

1. Copy each build, because the next one replaces `public`:
    ```bash
    yarn build && cp -cR public <scratchpad>/current
    ```
2. Serve them in the user's Terminal panel, always including the current site:
    ```bash
    node scripts/compare-builds.mjs current=<scratchpad>/current fix-a=<scratchpad>/fix-a --path /photography/collections/as-seasons-go --watch "#pswp-gallery > a" --scroll-to 60
    ```
    - `--scroll-to 60` opens the page at photo 60 (the first is 0), so every run starts in the same
      place. `--scroll-y` does the same for a position in pixels.
    - Add `--lan` for phones. It also lets anyone else on the network open the site.
3. Give the user the printed links, with short numbered steps for each browser. Ask what they see. Don't
   make them record anything the log already has.
4. Read the output and the log file it names. Check that every step you asked for is there before
   saying it was tested. Times in the log file are UTC.
    - A resize line shows the width, scroll position and middle photo before and after.
    - `POSSIBLE CRASH` means the page reloaded without being left, or stopped responding for 10
      seconds. It doesn't say why.
5. Stop the server with Ctrl-C, which prints a summary of every page that was opened.

If the script doesn't log what this bug needs, add it to the script in a way that other bugs can use.

## 4. Confirm the cause

- Look for evidence before settling on a cause: system logs, browser logs, or a measurement that changes
  when only the suspected cause does.
- Tell the user what's confirmed and what's still a guess.
- A fix that works doesn't prove the cause. Neither does one browser.
- Only use the lines about the bug from system logs, which can include other apps. Keep those logs out
  of the repo and pull requests.
- If you find a second, separate bug, say so and don't mix its fix into this one.

## 5. Choose a fix and simplify it

- The user judges how the fixes feel first, then which code is cleaner, less hacky and easier to
  maintain. Compare the code for them, and recommend one.
- Remove each part of the chosen fix in turn, and test without it. Delete the parts that make no
  difference. For the rest, say in a comment why they're needed.
- Check that the page doesn't load more slowly than before.

## 6. Test it

- Follow "Testing rules" in `CLAUDE.md`.
- Remove each part of the fix again, and check that a test fails each time. Tell the user about any part
  that no test covers.
- Repeat the user's own test on the final code, in every affected browser, before merging.

## 7. Clean up

- Stop the servers you started.
- Once the results are written up and the user is done testing, delete the copied builds. Delete only the
  copies made for this comparison, after checking that no server or other session still uses them.
- The logs can stay, because the system clears its temporary folder.
