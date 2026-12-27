import fs from "fs"
import path from "path"
import { test, expect } from "@playwright/test"
import sharp from "sharp"
import { siteMetadata } from "../gatsby-config"
import { blockPhotoDownloads, pagePaths } from "./helpers"

const PUBLIC_DIR = path.join(__dirname, "../public")

// These pages have no share image today. Remove a page once it has one.
const PAGES_WITHOUT_IMAGE = ["/404", "/illustrations"]

// WhatsApp only shows thumbnails of roughly 600 KB or less. Lower this limit as
// photos are re-exported. 1 KB is 1000 bytes here, the same as in Finder.
const MAX_IMAGE_KB = 700

// The share images on these pages are over the limit today. Remove a page once
// its image is under the limit.
const PAGES_WITH_LARGE_IMAGE = [
    "/photography",
    "/photography/collections/beginning",
    "/photography/collections/golden-state",
]

// Sites that show link previews read the built HTML without running JavaScript
test.use({ javaScriptEnabled: false })

const getImageSize = async (file) => {
    const { width, height, orientation } = await sharp(file).metadata()
    // Orientations 5 and up mean the photo is stored on its side
    return orientation >= 5
        ? { width: height, height: width }
        : { width, height }
}

test.describe("link previews", () => {
    test.beforeEach(({ page }) => blockPhotoDownloads(page))

    pagePaths.forEach((pagePath) => {
        test(`tags on ${pagePath}`, async ({ page }) => {
            const getContent = (name) =>
                page
                    .locator(`meta[name="${name}"], meta[property="${name}"]`)
                    .getAttribute("content")

            await page.goto(pagePath)

            const canonical = page.locator('link[rel="canonical"]')
            const ogUrl = page.locator('meta[property="og:url"]')
            if (pagePath === "/404") {
                // Shown for every unknown URL, so it has no URL of its own
                await expect(canonical).toHaveCount(0)
                await expect(ogUrl).toHaveCount(0)
            } else {
                const url = `${siteMetadata.siteUrl}${pagePath}`
                await expect(canonical).toHaveAttribute("href", url)
                await expect(ogUrl).toHaveAttribute("content", url)
            }

            // GitHub Pages needs a .html copy of each page to serve it without adding
            // a slash to its URL. The home page doesn't need one, and Gatsby makes
            // its own 404.html, which differs.
            const folder = path.join(PUBLIC_DIR, pagePath)
            const copy = `${folder}.html`
            const isCopied =
                fs.existsSync(copy) &&
                fs
                    .readFileSync(copy)
                    .equals(fs.readFileSync(path.join(folder, "index.html")))
            expect(isCopied, `${copy} is a copy of the page`).toBe(
                !["/", "/404"].includes(pagePath)
            )

            const title = await getContent("og:title")
            expect(title).toBeTruthy()
            expect(await page.title()).toContain(title)
            expect(await getContent("twitter:title")).toBe(title)

            const description = await getContent("description")
            expect(description).toBeTruthy()
            expect(description, "no newlines").not.toMatch(/[\r\n]/)
            expect(await getContent("og:description")).toBe(description)
            expect(await getContent("twitter:description")).toBe(description)

            if (PAGES_WITHOUT_IMAGE.includes(pagePath)) {
                await expect(
                    page.locator('meta[property="og:image"]')
                ).toHaveCount(0)
                return
            }

            expect(await getContent("twitter:card")).toBe("summary_large_image")
            const imageUrl = await getContent("og:image")
            expect(imageUrl).toMatch(new RegExp(`^${siteMetadata.siteUrl}/`))

            const { pathname } = new URL(imageUrl)
            const file = path.join(PUBLIC_DIR, decodeURI(pathname))
            expect(fs.existsSync(file), `${file} exists`).toBe(true)
            expect({
                width: Number(await getContent("og:image:width")),
                height: Number(await getContent("og:image:height")),
            }).toEqual(await getImageSize(file))

            const imageKb = fs.statSync(file).size / 1000
            const imageInfo = `${path.basename(file)} is ${imageKb} KB`
            if (PAGES_WITH_LARGE_IMAGE.includes(pagePath)) {
                expect(
                    imageKb,
                    `${imageInfo}: remove ${pagePath} from PAGES_WITH_LARGE_IMAGE`
                ).toBeGreaterThanOrEqual(MAX_IMAGE_KB)
            } else {
                expect(imageKb, imageInfo).toBeLessThan(MAX_IMAGE_KB)
            }
        })
    })
})
