import { defineConfig } from "@playwright/test"

const URL = "http://localhost:9000"

export default defineConfig({
    testDir: "./e2e",
    snapshotPathTemplate: "{testDir}/screenshots/{arg}{ext}",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: 0,
    reporter: [["list"], ["html", { open: "never" }]],
    use: {
        baseURL: URL,
        // Fail with the name of the missing button or link, rather than waiting
        // for the whole test to time out
        actionTimeout: 10_000,
        trace: "retain-on-failure",
        viewport: { width: 1440, height: 900 },
    },
    // Chromium runs every test. The others run only the tests tagged for them.
    projects: [
        { name: "chromium", use: { browserName: "chromium" } },
        {
            name: "webkit",
            grep: /@webkit/,
            use: { browserName: "webkit" },
        },
        {
            name: "firefox",
            grep: /@firefox/,
            use: { browserName: "firefox" },
        },
    ],
    webServer: {
        // Builds sometimes crash on macOS when Parcel, which Gatsby uses to
        // compile its config files, starts with an existing cache. Clearing
        // only that cache avoids it and keeps the processed photos.
        command: "rm -rf .cache/.parcel-cache && yarn build && yarn serve",
        url: URL,
        timeout: 10 * 60 * 1000,
        // A server that's already running may be serving an old build, so only
        // reuse one when asked to
        reuseExistingServer: process.env.REUSE_SERVER === "1",
    },
})
