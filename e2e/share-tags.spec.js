import fs from "fs"
import path from "path"
import { test, expect } from "@playwright/test"
import sharp from "sharp"
import { siteMetadata } from "../gatsby-config"
import { blockPhotoDownloads, pagePaths } from "./helpers"

const PUBLIC_DIR = path.join(__dirname, "../public")

// These pages have no share image today. Remove a page once it has one.
const PAGES_WITHOUT_IMAGE = ["/404", "/illustrations"]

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

            const title = await getContent("og:title")
            expect(title).toBeTruthy()
            expect(await page.title()).toContain(title)
            expect(await getContent("twitter:title")).toBe(title)

            const description = await getContent("description")
            expect(description).toBeTruthy()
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
        })
    })
})
