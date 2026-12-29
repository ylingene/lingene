import fs from "fs"
import path from "path"
import { test, expect } from "@playwright/test"
import type { Locator, Page } from "@playwright/test"
import {
    DESKTOP,
    MOBILE,
    PUBLIC_DIR,
    blockPhotoDownloads,
    breakpoints,
    collections,
    getPhotoImages,
    nostalgia,
    openGallery,
    photographyPhotos,
} from "./helpers"

const openPhotography = (page: Page) =>
    openGallery(page, "/photography", photographyPhotos.length)

/**
 * For each photo, returns the widths of the files the browser could choose from
 * and which one it chose, how many pixels wide the photo is shown, how many pixels
 * wide the image's `sizes` attribute asks the file to be, and how many pixels wide
 * the gallery or collection that the photo is in is.
 */
const measureFiles = (photos: Locator) =>
    photos.evaluateAll((images: HTMLImageElement[]) =>
        images.map((image) => {
            // e.g. "/small.jpg 640w, /large.jpg 1200w"
            const files = image.srcset.split(",").map((file) => {
                const [url, width] = file.trim().split(/\s+/)
                return { url: new URL(url, document.baseURI).href, width }
            })

            // e.g. "(min-width: 1250px) 60vw, 84vw"
            const [, size] = image.sizes
                .split(",")
                .map((rule) =>
                    rule
                        .trim()
                        .match(/^(?:(\(.+\)) )?(\S+)$/)!
                        .slice(1)
                )
                .find(([media]) => !media || window.matchMedia(media).matches)!
            const ruler = document.createElement("div")
            ruler.style.width = size
            document.body.append(ruler)
            const asked = ruler.getBoundingClientRect().width
            ruler.remove()
            const parent = image.closest("#pswp-gallery, article")!

            return {
                alt: image.alt,
                widths: files.map(({ width }) => parseInt(width)),
                chosen: files.findIndex(({ url }) => url === image.currentSrc),
                shown: image.getBoundingClientRect().width * devicePixelRatio,
                asked: asked * devicePixelRatio,
                available:
                    parent.getBoundingClientRect().width * devicePixelRatio,
            }
        })
    )

// Photos further down only download once they're scrolled to
const scrollToEachImage = async (images: Locator) => {
    for (const image of await images.all()) {
        await image.scrollIntoViewIfNeeded()
        await expect
            .poll(() =>
                image.evaluate(
                    (img: HTMLImageElement) => img.complete && !!img.currentSrc
                )
            )
            .toBe(true)
    }
}

test.describe("photos that load right away", () => {
    const cases = [
        { name: "desktop", width: breakpoints.desktop, count: 6 },
        { name: "smaller screens", width: breakpoints.desktop - 1, count: 3 },
    ]
    cases.forEach(({ name, width, count }) => {
        test(`first ${count} on ${name}`, async ({ page }) => {
            await blockPhotoDownloads(page)
            await page.setViewportSize({ width, height: 900 })
            await openPhotography(page)

            const expected = photographyPhotos.map((_, i) =>
                i < count ? "eager" : "lazy"
            )
            await expect
                .poll(() =>
                    getPhotoImages(page).evaluateAll(
                        (images: HTMLImageElement[]) =>
                            images.map((image) => image.loading)
                    )
                )
                .toEqual(expected)
        })
    })

    test(
        "photos that have loaded, when going back to a gallery",
        { tag: "@webkit" },
        async ({ page }) => {
            const eagerCount = 6
            const loadedCount = 8
            const getLoading = () =>
                getPhotoImages(page).evaluateAll((images: HTMLImageElement[]) =>
                    images.map((image) => image.loading)
                )
            const expectedLoading = (count: number) =>
                photographyPhotos.map((_, i) => (i < count ? "eager" : "lazy"))

            const allowed = photographyPhotos
                .slice(0, loadedCount)
                .map(({ fileName }) => fileName)
            await page.route(/\.jpg$/, (route) =>
                allowed.includes(path.basename(route.request().url()))
                    ? route.continue()
                    : route.abort()
            )

            await openPhotography(page)
            for (let i = 0; i < loadedCount; i++) {
                const image = getPhotoImages(page).nth(i)
                await image.scrollIntoViewIfNeeded()
                await expect
                    .poll(() =>
                        image.evaluate(
                            (img: HTMLImageElement) => img.naturalWidth
                        )
                    )
                    .toBeGreaterThan(0)
            }
            expect(await getLoading(), "before leaving").toEqual(
                expectedLoading(eagerCount)
            )

            await page.getByRole("link", { name: "About", exact: true }).click()
            await expect(page).toHaveURL("/")
            await expect(getPhotoImages(page)).toHaveCount(0)
            await page.goBack()
            await expect(getPhotoImages(page)).toHaveCount(
                photographyPhotos.length
            )

            expect(await getLoading(), "after going back").toEqual(
                expectedLoading(loadedCount)
            )
            const getDecoding = () =>
                getPhotoImages(page).evaluateAll((images: HTMLImageElement[]) =>
                    images.map((image) => image.decoding)
                )
            expect(await getDecoding(), "after going back").toEqual(
                photographyPhotos.map(() => "sync")
            )

            // Waiting for photos to be decoded makes resizing lag
            await page.setViewportSize({ width: 1400, height: 900 })
            await expect
                .poll(getDecoding, "after resizing")
                .toEqual(photographyPhotos.map(() => "async"))
        }
    )
})

test.describe("every image loads", () => {
    const pages = [
        { path: "/", count: 1 },
        { path: "/photography", count: photographyPhotos.length },
        { path: "/photography/collections", count: collections.length },
        { path: nostalgia.path, count: nostalgia.photos.length },
        { path: "/404", count: 1 },
    ]
    pages.forEach(({ path, count }) => {
        test(`on ${path}`, async ({ page }) => {
            const failed: string[] = []
            page.on("requestfailed", (request) => {
                if (request.resourceType() === "image") {
                    failed.push(request.url())
                }
            })
            page.on("response", (response) => {
                const isImage = response.request().resourceType() === "image"
                if (isImage && !response.ok()) {
                    failed.push(`${response.status()} ${response.url()}`)
                }
            })

            await page.goto(path)
            const images = page.locator("main img[data-main-image]")
            await expect(images).toHaveCount(count)
            await scrollToEachImage(images)

            expect(failed).toEqual([])
            const brokenImages = await images.evaluateAll(
                (imgs: HTMLImageElement[]) =>
                    imgs
                        .filter((img) => !img.naturalWidth)
                        .map((img) => img.src)
            )
            expect(brokenImages).toEqual([])
        })
    })
})

test("galleries don't publish original photos", () => {
    // Asking for a photo's `original` publishes it. This checks what pages ask for,
    // because Gatsby leaves files from earlier builds in public/static.
    const countOriginals = (pagePath: string) => {
        const file = path.join(
            PUBLIC_DIR,
            "page-data",
            pagePath,
            "page-data.json"
        )
        return fs.readFileSync(file, "utf8").split('"original":').length - 1
    }

    expect(countOriginals("/photography"), "/photography").toBe(0)
    collections.forEach((collection) => {
        // The cover, which is the share image
        expect(countOriginals(collection.path), collection.path).toBe(1)
    })
})

test.describe("photo files are the right size for the screen", () => {
    // Browsers reuse larger files they already have, so each screen needs its
    // own test: every test starts with an empty cache
    const screens = [
        { name: "desktop", viewport: DESKTOP, deviceScaleFactor: 1 },
        { name: "2x desktop", viewport: DESKTOP, deviceScaleFactor: 2 },
        { name: "3x mobile", viewport: MOBILE, deviceScaleFactor: 3 },
    ]
    const pages = [
        {
            name: "gallery photos",
            path: "/photography",
            count: photographyPhotos.length,
        },
        {
            name: "collection covers",
            path: "/photography/collections",
            count: collections.length,
        },
    ]
    screens.forEach(({ name, viewport, deviceScaleFactor }) => {
        test.describe(name, () => {
            test.use({ viewport, deviceScaleFactor })

            pages.forEach(({ name, path, count }) => {
                test(`${name} are sharp enough, and not needlessly large`, async ({
                    page,
                }) => {
                    await page.goto(path)
                    const images = page.locator("main img[data-main-image]")
                    await expect(images).toHaveCount(count)
                    await scrollToEachImage(images)

                    const photos = await measureFiles(images)
                    expect(photos).toHaveLength(count)
                    photos.forEach((photo) => {
                        const { alt, widths, chosen, shown, asked } = photo
                        expect(chosen, `${alt}: file is in srcset`).not.toBe(-1)

                        const largest = widths[widths.length - 1]
                        expect(
                            widths[chosen],
                            `${alt}: file is sharp enough`
                        ).toBeGreaterThanOrEqual(Math.min(shown, largest))

                        // Allows for a pixel of rounding
                        expect(
                            asked,
                            `${alt}: \`sizes\` asks for no more than the space there is`
                        ).toBeLessThanOrEqual(photo.available + 1)

                        // The smallest file that's as wide as `sizes` asks for
                        const fits = widths.findIndex((width) => width >= asked)
                        const ideal = fits === -1 ? widths.length - 1 : fits
                        expect(
                            chosen,
                            `${alt}: file is at most one size too large`
                        ).toBeLessThanOrEqual(ideal + 1)
                        expect(
                            widths[chosen],
                            `${alt}: file is at most 1.5 times as wide as \`sizes\` asks for`
                        ).toBeLessThanOrEqual(asked * 1.5)
                    })
                })
            })
        })
    })
})

test("photos don't get their own GPU layers, which crash iPhones when zooming", async ({
    page,
}) => {
    await blockPhotoDownloads(page)
    await page.setViewportSize(MOBILE)
    await openPhotography(page)

    const styles = await getPhotoImages(page).evaluateAll(
        (images: HTMLImageElement[]) =>
            images.map((image) => {
                const { transform, willChange } = getComputedStyle(image)
                return `transform: ${transform}; will-change: ${willChange}`
            })
    )
    expect([...new Set(styles)]).toEqual(["transform: none; will-change: auto"])
})
