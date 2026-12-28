// Serves builds of the site side by side, and logs what each open page does. Use it
// to compare fixes for a bug by hand, in any browser on this computer or a phone.
//
//   node scripts/compare-builds.mts current=/tmp/current fix=public --path /photography
//
// Each build gets its own port, so the builds don't share a cache or storage.
// Run it with --help for the options.
import fs from "node:fs"
import http from "node:http"
import net from "node:net"
import os from "node:os"
import path from "node:path"
import { parseArgs } from "node:util"

const HELP = `Usage: node scripts/compare-builds.mts <name>=<folder>... [options]

  <name>=<folder>    a build to serve. Copy "public" somewhere else before making
                     the next build, because each build replaces it. Delete the
                     copies when you're done.
  --path <path>      page to open (default: /)
  --scroll-y <px>    open the page scrolled down this far
  --watch <css>      also log which matching element is in the middle of the
                     screen, such as "#pswp-gallery > a". The first one is 0.
  --scroll-to <n>    open the page with this --watch element in the middle
  --lan              let phones and other devices on the same network open it.
                     Without this, only this computer can.
  --port <port>      first port to try (default: 9100)
  --log <file>       file to add events to, one JSON object per line
                     (default: a new file in the temporary folder)`

const LOG_PATH = "/__log"
const MAX_LOG_BYTES = 64 * 1024
// Pages report every 2 seconds
const QUIET_MS = 10_000

const CONTENT_TYPES: Record<string, string> = {
    ".avif": "image/avif",
    ".css": "text/css",
    ".gif": "image/gif",
    ".html": "text/html; charset=utf-8",
    ".ico": "image/x-icon",
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".js": "text/javascript",
    ".json": "application/json",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".webmanifest": "application/manifest+json",
    ".webp": "image/webp",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".xml": "application/xml",
}

/** Where a page is scrolled to, and its size, in px */
type Position = {
    width: number
    screenHeight: number
    y: number
    pageHeight: number
    /** Index of the --watch element in the middle of the screen */
    middle?: number
}

type Frame = Position & {
    /** Time since the page's width started to change */
    ms: number
}

type Recording = { startedAt: number; changedAt: number; frames: Frame[] }

/** What a page sends to the log */
type PageEvent = Position & {
    tab: string
    visit: string
    path: string
    isHidden: boolean
    imagesLoaded: number
} & (
        | { event: "load"; userAgent: string }
        | { event: "resize"; before: Position; frames: Frame[] }
        | { event: "error"; message: string }
        | { event: "scrolled to start" | "alive" | "leave" | "return" }
        | { event: DocumentVisibilityState }
    )

/** One time a page was opened */
type Visit = {
    id: string
    tab: string
    build: string
    browser: string
    startedAt: number
    /** Set when the visit is created, then updated by every event from the page */
    lastSeenAt: number
    resizes: number
    errors: number
    isDone?: boolean
    isHidden?: boolean
    path?: string
    hasCrashed?: boolean
}

type Build = { name: string; folder: string }

/**
 * Runs inside the page, before the site's own code, so it can't use anything from
 * outside this function. Types are the exception: Node removes type annotations, such
 * as `logPath: string`, when it loads this script, so the page never gets them.
 */
const recordPage = ({
    logPath,
    watch,
}: {
    logPath: string
    watch?: string
}) => {
    const HEARTBEAT_MS = 2000
    // How long to keep logging frames after the page's width last changed
    const SETTLE_MS = 1200
    // A width that lasted this long was the end of a resize, not a step in one. Shorter
    // steps happen while a window's edge is dragged.
    const STEADY_MS = 300
    const MAX_FRAMES = 200

    const root = document.documentElement
    const params = new URLSearchParams(window.location.search)
    const newId = () => Math.random().toString(36).slice(2, 8)

    // Stays the same when a tab reloads, which shows that a page has crashed
    const getTabId = () => {
        try {
            const id = sessionStorage.getItem("compare-builds") ?? newId()
            sessionStorage.setItem("compare-builds", id)
            return id
        } catch {
            return newId() // Storage can be turned off
        }
    }
    const ids = { tab: getTabId(), visit: newId() }

    const getWatched = () =>
        watch ? [...document.querySelectorAll(watch)] : []

    const getPosition = () => {
        const position: Position = {
            width: root.clientWidth,
            screenHeight: window.innerHeight,
            y: Math.round(window.scrollY),
            pageHeight: root.scrollHeight,
        }
        if (watch) {
            position.middle = getWatched().findIndex(
                (element) =>
                    element.getBoundingClientRect().bottom >=
                    window.innerHeight / 2
            )
        }
        return position
    }

    const send = (event: PageEvent["event"], details?: object) =>
        navigator.sendBeacon(
            logPath,
            JSON.stringify({
                ...ids,
                event,
                path: window.location.pathname,
                isHidden: document.hidden,
                ...getPosition(),
                imagesLoaded: [...document.images].filter(
                    (image) => image.complete && image.naturalWidth
                ).length,
                ...details,
            })
        )

    // Logs the frames drawn after the page's width changes, such as when a phone is
    // rotated or a window is resized. Doesn't wait for the resize event, because some
    // browsers send it late.
    let before = getPosition()
    let lastWidth: number | null = null
    let recording: Recording | null = null
    const finishRecording = () => {
        if (!recording) return
        const { frames } = recording
        send("resize", { before, frames })
        recording = null
        before = frames[frames.length - 1]
    }
    const onFrameDrawn = () => {
        const now = performance.now()
        const width = root.clientWidth
        if (width !== lastWidth) {
            // Rotating back can come before the last rotation's frames are sent
            if (recording && now - recording.changedAt > STEADY_MS)
                finishRecording()
            recording ??= { startedAt: now, changedAt: now, frames: [] }
            recording.changedAt = now
            lastWidth = width
        }
        if (!recording) {
            // Not in every frame, because it could slow down the page
            if (Math.round(window.scrollY) !== before.y) before = getPosition()
            return
        }
        const { startedAt, changedAt, frames } = recording
        const position = getPosition()
        const last = frames[frames.length - 1]
        const isSame =
            last &&
            (Object.keys(position) as (keyof Position)[]).every(
                (k) => position[k] === last[k]
            )
        if (!isSame && frames.length < MAX_FRAMES) {
            frames.push({ ms: Math.round(now - startedAt), ...position })
        }
        if (now - changedAt > SETTLE_MS) finishRecording()
    }
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = onFrameDrawn
    const onFrame = () => {
        port2.postMessage(null) // Arrives after the frame is drawn
        requestAnimationFrame(onFrame)
    }
    const watchWidth = () => {
        before = getPosition()
        lastWidth = before.width
        requestAnimationFrame(onFrame)
    }

    // Waits for the page to be tall enough, since galleries are laid out late
    const scrollToStart = () => {
        const y = Number(params.get("scroll-y"))
        const index = params.get("scroll-to") as `${number}` | null
        const [navigation] = performance.getEntriesByType(
            "navigation"
        ) as PerformanceNavigationTiming[]
        // Going back should return to where the page was
        if (navigation?.type === "back_forward") return
        if (!y && index === null) return

        const isReady = () =>
            document.readyState === "complete" &&
            (index === null
                ? root.scrollHeight >= y + window.innerHeight
                : getWatched()[index])
        const scroll = () => {
            if (index === null) window.scrollTo(0, y)
            else getWatched()[index]?.scrollIntoView({ block: "center" })
            send("scrolled to start")
        }
        const startedAt = performance.now()
        const timer = setInterval(() => {
            if (!isReady() && performance.now() - startedAt < 10_000) return
            clearInterval(timer)
            setTimeout(scroll, 500) // After the site restores its own position
        }, 100)
    }

    send("load", { userAgent: navigator.userAgent })
    scrollToStart()
    // Not earlier, because phones report the wrong width until the viewport tag is read
    document.addEventListener("DOMContentLoaded", watchWidth)
    setInterval(() => send("alive"), HEARTBEAT_MS)
    window.addEventListener("error", (e) => {
        if (e.message) send("error", { message: e.message.slice(0, 500) })
    })
    window.addEventListener("unhandledrejection", (e) =>
        send("error", { message: String(e.reason).slice(0, 500) })
    )
    document.addEventListener("visibilitychange", () =>
        send(document.visibilityState)
    )
    window.addEventListener("pagehide", () => {
        finishRecording()
        send("leave")
    })
    window.addEventListener("pageshow", (e) => {
        if (e.persisted) send("return")
    })
}

/**
 * Names the browser and device, such as "Chrome 160 on iPhone". An iPad can say
 * it's a Mac.
 */
const describeBrowser = (userAgent: string) => {
    const browsers: [string, RegExp][] = [
        ["Edge", /Edg(?:e|A|iOS)?\/(\d+)/],
        ["Chrome", /CriOS\/(\d+)/],
        ["Firefox", /(?:FxiOS|Focus|Firefox)\/(\d+)/],
        ["Chrome", /Chrome\/(\d+)/],
        ["Safari", /Version\/([\d.]+).*Safari/],
    ]
    const devices = ["iPhone", "iPad", "Android", "Windows", "Mac", "Linux"]
    const browser =
        browsers
            .map(([name, pattern]) => {
                const match = userAgent.match(pattern)
                return match && `${name} ${match[1]}`
            })
            .find(Boolean) ?? "Unknown browser"
    const device = devices.find((d) => userAgent.includes(d))
    return device ? `${browser} on ${device}` : browser
}

const describeResize = (before: Position, frames: Frame[]) => {
    const last = frames[frames.length - 1]
    // Positions at other widths can't be compared with the final one
    const settling = frames.filter(({ width }) => width === last.width)
    const furthest = Math.max(...settling.map(({ y }) => Math.abs(y - last.y)))
    const heights = new Set(settling.map(({ pageHeight }) => pageHeight))

    const parts = [
        `width ${before.width} -> ${last.width}`,
        `scroll ${before.y} -> ${last.y}`,
    ]
    if (last.middle !== undefined) {
        parts.push(`middle ${before.middle} -> ${last.middle}`)
    }
    if (furthest) parts.push(`moved up to ${furthest}px before settling`)
    if (heights.size > 1) parts.push(`drew ${heights.size} page heights`)
    return parts.join(", ")
}

/**
 * Keeps track of each time a page was opened, prints what happens, and adds every
 * event to the log file.
 */
const createLog = (file: string) => {
    const visits = new Map<string, Visit>()

    const print = (visit: Visit, message: string) => {
        const time = new Date().toLocaleTimeString("en-GB")
        // Pages could send characters that change how the terminal looks
        const text = `${visit.browser}, ${visit.id}: ${message}`.replace(
            /\p{Cc}/gu,
            " "
        )
        console.log(`${time}  ${visit.build.padEnd(12)} ${text}`)
    }

    const setCrashed = (visit: Visit, message: string) => {
        if (visit.hasCrashed || visit.isDone || visit.isHidden) return
        visit.hasCrashed = true
        print(visit, `POSSIBLE CRASH: ${message}`)
    }

    const add = (build: string, details: PageEvent) => {
        const { event, visit: id, tab } = details
        const now = Date.now()
        fs.appendFileSync(
            file,
            JSON.stringify({
                time: new Date(now).toISOString(),
                build,
                ...details,
            }) + "\n"
        )

        if (event === "load") {
            const previous = [...visits.values()].filter(
                (visit) => visit.tab === tab && visit.build === build
            )
            // The "leave" event can arrive just after the next page's "load"
            setTimeout(() => {
                previous.forEach((visit) =>
                    setCrashed(visit, "the page reloaded without being left")
                )
            }, 1000)
            visits.set(id, {
                id,
                tab,
                build,
                browser: describeBrowser(String(details.userAgent)),
                startedAt: now,
                lastSeenAt: now,
                resizes: 0,
                errors: 0,
            })
        }

        const visit = visits.get(id)
        if (!visit) return // From before the server was restarted
        if (visit.hasCrashed && event !== "leave") {
            visit.hasCrashed = false
            print(visit, "responding again, so it hadn't crashed")
        }
        visit.lastSeenAt = now
        visit.isDone = event === "leave"
        visit.isHidden = details.isHidden // Browsers pause pages in the background

        // Gatsby removes the slash at the end once the page has loaded
        const pagePath = details.path.replace(/(?<=.)\/$/, "")
        if (pagePath !== visit.path) {
            visit.path = pagePath
            print(visit, `opened ${pagePath}`)
        }
        if (event === "scrolled to start") {
            print(visit, `ready, scrolled to ${details.y}px`)
        }
        if (event === "resize" && details.frames.length) {
            visit.resizes++
            print(visit, describeResize(details.before, details.frames))
        }
        if (event === "error") {
            visit.errors++
            print(visit, `error: ${details.message}`)
        }
    }

    const checkForQuietPages = () =>
        visits.forEach((visit) => {
            if (Date.now() - visit.lastSeenAt > QUIET_MS) {
                setCrashed(visit, "the page stopped responding")
            }
        })

    const printSummary = () => {
        if (!visits.size) return console.log("\nNo pages were opened.")
        console.log("\nEvery time a page was opened:")
        console.table(
            [...visits.values()].map((visit) => ({
                build: visit.build,
                browser: visit.browser,
                id: visit.id,
                seconds: Math.round(
                    (visit.lastSeenAt - visit.startedAt) / 1000
                ),
                resizes: visit.resizes,
                errors: visit.errors,
                "possible crash": visit.hasCrashed ? "YES" : "no",
            }))
        )
        console.log(`Full log: ${path.resolve(file)}`)
    }

    return { add, checkForQuietPages, printSummary }
}

// Returns the file for a URL, or null if the build doesn't have it
const findFile = (folder: string, url: string) => {
    try {
        const { pathname } = new URL(url, "http://localhost")
        const file = path.join(folder, decodeURIComponent(pathname))
        if (file !== folder && !file.startsWith(folder + path.sep)) return null
        if (!fs.statSync(file).isDirectory()) return file
        const index = path.join(file, "index.html")
        return fs.existsSync(index) ? index : null
    } catch {
        return null
    }
}

const receiveEvent = (
    request: http.IncomingMessage,
    response: http.ServerResponse,
    onEvent: (event: PageEvent) => void
) => {
    let body = ""
    request.setEncoding("utf8")
    request.on("data", (chunk: string) => {
        body += chunk
        if (body.length > MAX_LOG_BYTES) request.destroy()
    })
    request.on("end", () => {
        response.writeHead(204).end()
        let event: PageEvent | null
        try {
            event = JSON.parse(body)
        } catch {
            return
        }
        if (event?.visit) onEvent(event)
    })
}

const createServer = (
    { name, folder }: Build,
    script: string,
    log: ReturnType<typeof createLog>
) =>
    http.createServer((request, response) => {
        if (request.method === "POST" && request.url === LOG_PATH) {
            return receiveEvent(request, response, (event) =>
                log.add(name, event)
            )
        }

        const found = findFile(folder, request.url!)
        const file = found ?? findFile(folder, "/404.html")
        if (!file) return response.writeHead(404).end("Not found")

        const extension = path.extname(file)
        const isPage = extension === ".html"
        response.writeHead(found ? 200 : 404, {
            "content-type":
                CONTENT_TYPES[extension] ?? "application/octet-stream",
            // Pages and data keep their names between builds. The rest is cached
            // for as long as on GitHub Pages.
            "cache-control":
                isPage || extension === ".json" ? "no-cache" : "max-age=600",
        })
        if (isPage) {
            const html = fs.readFileSync(file, "utf8")
            return response.end(
                html.replace(/<head[^>]*>/, (head) => head + script)
            )
        }
        fs.createReadStream(file).pipe(response)
    })

// Trying to listen isn't enough. macOS lets two servers share a port if only one of
// them uses --lan, and then a link could open the wrong build.
const isPortUsed = (port: number) =>
    new Promise<boolean>((resolve) => {
        const socket = net.connect(port, "127.0.0.1")
        const finish = (isUsed: boolean) => {
            socket.destroy()
            resolve(isUsed)
        }
        socket.once("connect", () => finish(true))
        socket.once("error", () => finish(false))
    })

// Uses the first free port, starting from the given one
const listen = async (server: http.Server, port: number, host: string) => {
    while (await isPortUsed(port)) port++
    await new Promise<void>((resolve, reject) => {
        server.once("error", reject)
        server.listen(port, host, resolve)
    })
    return port
}

const getNetworkAddresses = () =>
    (Object.values(os.networkInterfaces()) as os.NetworkInterfaceInfo[][])
        .flat()
        .filter(({ family, internal }) => family === "IPv4" && !internal)
        .map(({ address }) => address)

// Not in the project, so that logs don't pile up there. The system clears its
// temporary folder by itself.
const getDefaultLog = () => {
    const time = new Date().toISOString().replace(/[:.]/g, "-")
    return path.join(os.tmpdir(), `compare-builds-${time}.log`)
}

const readOptions = () => {
    const { values, positionals } = parseArgs({
        allowPositionals: true,
        options: {
            help: { type: "boolean" },
            lan: { type: "boolean" },
            log: { type: "string", default: getDefaultLog() },
            path: { type: "string", default: "/" },
            port: { type: "string", default: "9100" },
            "scroll-to": { type: "string" },
            "scroll-y": { type: "string" },
            watch: { type: "string" },
        },
    })
    if (values.help) return null
    if (!positionals.length) throw new Error("Add at least one build to serve")

    for (const name of ["port", "scroll-to", "scroll-y"] as const) {
        if (values[name] !== undefined && !/^\d+$/.test(values[name])) {
            throw new Error(`--${name} has to be a whole number`)
        }
    }
    if (values["scroll-to"] && !values.watch) {
        throw new Error("--scroll-to needs --watch")
    }

    const builds: Build[] = positionals.map((build) => {
        const [, name, folder] = build.match(/^([^=]+)=(.+)$/) ?? []
        if (!name) throw new Error(`"${build}" should be <name>=<folder>`)
        if (!fs.existsSync(path.join(folder, "index.html"))) {
            throw new Error(`There's no build in ${folder}`)
        }
        return { name, folder: path.resolve(folder) }
    })
    return { ...values, builds }
}

const main = async () => {
    const options = readOptions()
    if (!options) return console.log(HELP)

    const query = new URLSearchParams()
    for (const name of ["scroll-y", "scroll-to"] as const) {
        if (options[name]) query.set(name, options[name])
    }
    // With a slash at the end, like GitHub Pages
    const pagePath = `/${options.path}/`.replace(/\/+/g, "/")
    const page = pagePath + (query.size ? `?${query}` : "")

    const settings = JSON.stringify({ logPath: LOG_PATH, watch: options.watch })
    const script = `<script>(${recordPage})(${settings.replace(/</g, "\\u003c")})</script>`

    const log = createLog(options.log)
    const host = options.lan ? "0.0.0.0" : "127.0.0.1"
    const addresses = [
        "localhost",
        ...(options.lan ? getNetworkAddresses() : []),
    ]
    let port = Number(options.port)
    for (const build of options.builds) {
        port = await listen(createServer(build, script, log), port, host)
        console.log(`${build.name} (${build.folder})`)
        addresses.forEach((address) =>
            console.log(`  http://${address}:${port}${page}`)
        )
        port++
    }
    console.log(`\nLog: ${path.resolve(options.log)}`)
    console.log("Press Ctrl-C to stop and see a summary.\n")

    setInterval(log.checkForQuietPages, 2000)
    process.on("SIGINT", () => {
        log.printSummary()
        process.exit()
    })
}

main().catch((error) => {
    console.error(`${error.message}\n\n${HELP}`)
    process.exit(1)
})
