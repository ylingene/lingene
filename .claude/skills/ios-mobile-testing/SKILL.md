---
name: ios-mobile-testing
description: Set up on-device iPhone testing of the lingene Gatsby site — start the dev server on the LAN, give the iPhone URL, and walk through Safari Web Inspector (Timelines, Layers) to diagnose mobile crashes, memory or rendering issues. Use when the user wants to test on their iPhone, debug an iOS/mobile Safari crash, or check memory/GPU layers on device.
---

# iPhone testing for the lingene site

Project folder: the repository root (the folder containing this `.claude/` directory).
Run the steps below, then give the user the **Every-time checklist** with the real URL filled in.
Keep the reply short; only include the one-time setup if they haven't done it.

## 1. Start the dev server on the network

1. Check whether a server already holds port 8000: `lsof -nP -iTCP:8000 -sTCP:LISTEN`.
    - If one is running, check it was started with `--host 0.0.0.0`: `ps -o command= -p <pid>`.
      If it is localhost-only, tell the user it must be restarted with the network flag. Don't kill
      a server you didn't start without asking.
    - Don't run a second `gatsby develop` from the same folder: two servers would both write to
      `.cache`/`public`.
2. If none is running, start it in the user's Terminal panel (so they can see it and stop it), with
   `run_in_terminal`, cwd set to the project root:
    ```bash
    yarn develop --host 0.0.0.0
    ```
    Wait for the "On Your Network: http://<ip>:8000/" line. The first run after new photos can take
    a while for image processing.
3. Get the Mac's LAN IP: `ipconfig getifaddr en0` (Wi-Fi). If that's empty, try `en1`.

## 2. URLs to open on the iPhone (same Wi-Fi as the Mac)

- Home: `http://<ip>:8000/`
- Largest gallery, best for stress tests (212 images): `http://<ip>:8000/photography/collections/as-seasons-go`
- Photography gallery with filters: `http://<ip>:8000/photography/`
- Other collections: `http://<ip>:8000/photography/collections/<folder name in content/collections/>`

Use **Safari** on the iPhone for inspection. Chrome on iOS uses the same WebKit engine, so a crash
usually reproduces there too, but Safari is the easiest to connect to the inspector.

## 3. One-time setup

**iPhone:** Settings ▸ Apps ▸ Safari ▸ Advanced ▸ turn on **Web Inspector**. On older iOS it's
Settings ▸ Safari ▸ Advanced.

**Mac:** Safari ▸ Settings… ▸ Advanced ▸ tick **"Show features for web developers"**. A **Develop**
menu appears in the Mac Safari menu bar.

**Pairing:** connect the iPhone to the Mac with a cable the first time, unlock it, and tap **Trust**.
Afterwards it can also show up over Wi-Fi.

## 4. Every-time checklist

1. The dev server is running with `--host 0.0.0.0` (step 1).
2. The iPhone is unlocked, on the same Wi-Fi, and plugged in if it doesn't appear wirelessly.
3. Open the URL in Safari on the iPhone.
4. On the Mac, open Safari ▸ **Develop** ▸ _your iPhone's name_ ▸ click the page. A Web Inspector
   window opens for the page on the phone.
5. Record (section 5), reproduce on the phone, then stop recording.
6. If the page crashes, the inspector disconnects. That alone confirms the tab reloaded.
   Re-select the page from the Develop menu after the reload.

## 5. What to record and how to read it

**Timelines tab:** click Edit next to the instrument list and enable **Memory**, **CPU**,
**Layout & Rendering** and **JavaScript & Events**. Press record (●), reproduce, then stop.

- _Memory_: the JavaScript, Page and Layers rows. **Caveat learned on this site:** GPU layer and
  tile memory, and decoded images, mostly do NOT show here; Images and Layers can read ~0 while
  the page is actually being killed for memory. A flat Memory graph does not rule out a memory crash.
- _Layout & Rendering_: many Layout/Composite events during a pinch mean the page is relaying out
  as you zoom (the old `window.innerWidth` bug looked like this).
- _JavaScript & Events_: repeated `resize` handlers and React renders during a gesture.

**Layers tab** (this is where the gallery crash showed up):

- Lists every composited layer with its size and memory, plus why it was composited.
- A gallery with a layer per photo (reason: `transform: translateZ(0)` / `will-change`) is the
  red flag. Each one is re-rasterized at the zoom scale, so memory grows with zoom².
- After the fix there should be only a few layers, not one per image.

**Console tab:** errors, and any temporary `console.log` you add to the code.

**Network tab:** which image file each thumbnail actually loaded (check the `w` size from srcset).

**Reading the result:**

- Reload or "A problem repeatedly occurred", and many layers → GPU layer memory. The
  `[data-main-image]` override in `src/components/gallery/style.scss` must stay.
- Reload with few layers but very large images in Network → image decode memory; see
  `.claude/notes/gallery-fix-b-image-memory.md` in the project.
- No reload, but layout jumps while zooming → breakpoint or resize logic; the breakpoints must use
  `useMediaQuery`, never `window.innerWidth`.

## 6. Quick A/B without editing code

To test a CSS hypothesis on the device, add the rule in Web Inspector's Elements ▸ Styles panel, or
paste a `<style>` injection in the Console. **These reset on every reload, including a crash
reload**, so re-apply them after each one. For a lasting change, edit the source file: the dev
server hot-reloads it onto the phone.

## 7. Finding out why a page crashed

- **Console app on the Mac:** select the iPhone, start streaming, and search `memorystatus` or
  `WebContent`. Then reproduce the crash. `highwater` means iOS closed the page for using too much memory.
- **Crash logs on the iPhone:** Settings ▸ Privacy & Security ▸ Analytics & Improvements ▸ Analytics
  Data, files starting with `JetsamEvent`. Not every crash leaves one.
- Both can include other apps. Only use the lines about the browser, and keep the logs out of the repo
  and pull requests.

## 8. Comparing fixes on the phone

Use the `debugging-workflow` skill. Its script serves several builds at once and logs rotations, errors
and possible crashes, so the user only has to describe what they see. Add `--lan` so the phone can open
the links.

Test Safari, Chrome and Firefox. They share an engine on iPhone, but handle rotation differently. Seen on
iOS 27.2.1 with Chrome 160 and Firefox Focus 155, in December 2026:

- Safari sends the `resize` event before drawing. Chrome and Firefox change the page's width first and
  send `resize` later. Chrome keeps sending it for about 0.3 seconds, while its toolbars move.
- `window.innerHeight` can still be the old height just after a rotation.
- The browser can scroll the page by itself, which looks the same to the page as the user scrolling.
- Playwright's WebKit doesn't do any of this. `reportResizesLate` in `e2e/gallery-layout.spec.js`
  imitates it.

## 9. When done

Tell the user how to stop the server (Ctrl-C in its Terminal tab), unless they want it left running.
