import path from "path"
import { test, expect } from "@playwright/test"
import type { Page } from "@playwright/test"
import {
    DESKTOP,
    MOBILE,
    ROOT,
    collectErrors,
    expectPhotoShown,
    getLightbox,
    getPhotoImages,
    getPhotos,
    openGallery,
    photographyPhotos,
} from "./helpers"
import type { Photo } from "./helpers"

// What the tests record inside the page
declare global {
    interface Window {
        /** Images the warm-up loads. See recordWarmUps. */
        warmUps: HTMLImageElement[]
        /** A copy of warmUps from when the finger lifts */
        warmedByTouch: HTMLImageElement[]
        /** How many times a lightbox image's decode() was called */
        decodeCount: number
    }
}

/**
 * Hovering, touching or focusing a photo loads the file the lightbox would show,
 * so it opens without a delay. These tests check that the right file is prepared
 * at the right time, not how fast the lightbox opens.
 */

// Repeated from the site on purpose: changing the delay there should fail here
const HOVER_DELAY_MS = 50

const findPhoto = (name: string) =>
    photographyPhotos.findIndex(({ fileName }) => fileName === `${name}.jpg`)

/**
 * Records the images the warm-up loads. Only lightbox images have their srcset
 * property set. The thumbnails' are set as attributes.
 *
 * Opening the lightbox loads images the same way, and clicking a photo focuses
 * it, so tests must read this before clicking.
 */
const recordWarmUps = (page: Page) =>
    page.addInitScript(() => {
        window.warmUps = []
        const { prototype } = HTMLImageElement
        const srcset = Object.getOwnPropertyDescriptor(prototype, "srcset")!
        Object.defineProperty(prototype, "srcset", {
            ...srcset,
            set(this: HTMLImageElement, value: string) {
                srcset.set!.call(this, value)
                window.warmUps.push(this)
            },
        })
    })

const getWarmUpCount = (page: Page) =>
    page.evaluate(() => window.warmUps.length)

/**
 * Waits for the only warm-up to finish, and returns the file it loaded.
 * @param list - window property with the recorded warm-ups
 */
const getWarmedFile = async (
    page: Page,
    { fileName }: Photo,
    list: "warmUps" | "warmedByTouch" = "warmUps"
) => {
    const getWarmUps = () =>
        page.evaluate(
            (list) =>
                window[list].map((image) =>
                    image.complete && image.naturalWidth
                        ? image.currentSrc
                        : "loading"
                ),
            list
        )
    await expect
        .poll(getWarmUps)
        .toEqual([expect.stringContaining(`/${fileName}`)])
    return (await getWarmUps())[0]
}

const getShownFile = async (page: Page, photo: Photo) => {
    await expectPhotoShown(page, photo)
    return getLightbox(page)
        .getByRole("img")
        .evaluate((img: HTMLImageElement) => img.currentSrc)
}

const openPhotography = async (page: Page) => {
    await recordWarmUps(page)
    await openGallery(page, "/photography", photographyPhotos.length)
    await page.evaluate(() => {
        window.warmUps = []
    })
}

// Returns the file, for tests that check more about it
const expectHoverWarmsShownFile = async (
    page: Page,
    index: number,
    photo: Photo
) => {
    await getPhotos(page).nth(index).hover()
    const warmedFile = await getWarmedFile(page, photo)

    await getPhotos(page).nth(index).click()
    expect(await getShownFile(page, photo)).toBe(warmedFile)
    return warmedFile
}

// The file that import("photoswipe") loads, e.g. node_modules/photoswipe/dist/...
const PHOTOSWIPE_FILE = path.relative(ROOT, require.resolve("photoswipe"))

/**
 * Fails the first download of PhotoSwipe, and counts them all. Its file is found
 * with the build's source maps, which list the files each script was built from.
 */
const failFirstPhotoSwipeDownload = async (page: Page) => {
    const downloads = { count: 0 }
    await page.route("**/*.js", async (route) => {
        const sourceMap = await route.fetch({
            url: `${route.request().url()}.map`,
        })
        const { sources }: { sources: string[] } = sourceMap.ok()
            ? await sourceMap.json()
            : { sources: [] }
        if (!sources.some((source) => source.endsWith(PHOTOSWIPE_FILE))) {
            return route.continue()
        }
        downloads.count++
        return downloads.count === 1 ? route.abort() : route.continue()
    })
    return downloads
}

test.describe("lightbox warm-up", { tag: ["@webkit", "@firefox"] }, () => {
    test.describe("hovering prepares the file the lightbox shows", () => {
        // The lightbox shows a larger file than the thumbnail for these photos,
        // so preparing the thumbnail's file by mistake would fail
        ;["sf-14", "japan-01-arashiyama"].forEach((name) => {
            test(`for ${name}, on a 1x screen`, async ({ page }) => {
                const index = findPhoto(name)
                await openPhotography(page)
                const warmedFile = await expectHoverWarmsShownFile(
                    page,
                    index,
                    photographyPhotos[index]
                )

                const thumbnailFile = await getPhotoImages(page)
                    .nth(index)
                    .evaluate((img: HTMLImageElement) => img.currentSrc)
                expect(thumbnailFile).toContain(`/${name}.jpg`)
                expect(warmedFile).not.toBe(thumbnailFile)
            })
        })

        const screens = [
            { name: "on a 2x screen", viewport: DESKTOP, deviceScaleFactor: 2 },
            { name: "on a 3x screen", viewport: DESKTOP, deviceScaleFactor: 3 },
            { name: "in a phone-sized window", viewport: MOBILE },
        ]
        screens.forEach(({ name, ...options }) => {
            test.describe(() => {
                test.use(options)

                test(name, async ({ page }) => {
                    await openPhotography(page)
                    await expectHoverWarmsShownFile(
                        page,
                        3,
                        photographyPhotos[3]
                    )
                })
            })
        })

        test("for a portrait photo", async ({ page }) => {
            const index = photographyPhotos.findIndex(
                ({ type }) => type === "portrait"
            )
            await openPhotography(page)
            await expectHoverWarmsShownFile(
                page,
                index,
                photographyPhotos[index]
            )
        })

        test("after filtering", async ({ page }) => {
            const landscapes = photographyPhotos.filter(
                ({ type }) => type === "landscape"
            )
            await openPhotography(page)
            await page.getByRole("button", { name: "landscape" }).click()
            await expect(getPhotos(page)).toHaveCount(landscapes.length)
            await expectHoverWarmsShownFile(page, 1, landscapes[1])
        })
    })

    test("loads the lightbox's file when the thumbnail hasn't loaded", async ({
        page,
    }) => {
        const index = findPhoto("japan-01-arashiyama")
        const photo = photographyPhotos[index]
        const thumbnail = getPhotoImages(page).nth(index)

        // The first request for this photo is the thumbnail's. Never answer it.
        let thumbnailFile: string | undefined
        await page.route(`**/${photo.fileName}`, (route) => {
            const file = route.request().url()
            thumbnailFile = thumbnailFile ?? file
            return file === thumbnailFile ? undefined : route.continue()
        })
        await openPhotography(page)
        await thumbnail.scrollIntoViewIfNeeded()
        await expect.poll(() => thumbnailFile).toBeDefined()

        const errors = collectErrors(page)
        await getPhotos(page).nth(index).hover()
        await getWarmedFile(page, photo)
        expect(
            await thumbnail.evaluate((img: HTMLImageElement) => img.complete)
        ).toBe(false)
        expect(errors).toEqual([])
    })

    // Safari can draw a thumbnail blank while the same file is being decoded
    test("hovering doesn't decode the photo", async ({ page }) => {
        await page.addInitScript(() => {
            window.decodeCount = 0
            const { decode } = HTMLImageElement.prototype
            HTMLImageElement.prototype.decode = function () {
                // Gatsby decodes thumbnails from an image without a srcset
                if (this.srcset) {
                    window.decodeCount++
                }
                return decode.call(this)
            }
        })
        await openPhotography(page)
        await getPhotos(page).nth(3).hover()
        await getWarmedFile(page, photographyPhotos[3])
        expect(await page.evaluate(() => window.decodeCount)).toBe(0)
    })

    test.describe("the opened photo isn't blank while it's decoded", () => {
        test("because it's added without waiting", async ({ page }) => {
            // Leave every lightbox decode unfinished
            await page.addInitScript(() => {
                const { decode } = HTMLImageElement.prototype
                HTMLImageElement.prototype.decode = function () {
                    return this.srcset
                        ? new Promise(() => {})
                        : decode.call(this)
                }
            })
            await openPhotography(page)
            await getPhotos(page).nth(3).hover()
            await getWarmedFile(page, photographyPhotos[3])
            await getPhotos(page).nth(3).click()
            await expectPhotoShown(page, photographyPhotos[3])
        })

        test("because it's decoded while it's drawn", async ({ page }) => {
            await openPhotography(page)
            await getPhotos(page).nth(3).click()
            await expectPhotoShown(page, photographyPhotos[3])
            await expect(getLightbox(page).getByRole("img")).toHaveAttribute(
                "decoding",
                "sync"
            )
        })
    })

    test.describe("PhotoSwipe is downloaded early", () => {
        const photo = photographyPhotos[3]

        test("so opening the first photo doesn't download any code", async ({
            page,
        }) => {
            await openGallery(page, "/photography", photographyPhotos.length)

            // Doesn't affect downloads that have already started
            await page.route("**/*.js", (route) => route.abort())
            await getPhotos(page).nth(3).click()
            await expectPhotoShown(page, photo)
        })

        test("and again on opening a photo if that failed", async ({
            page,
        }) => {
            const uncaughtErrors: string[] = []
            page.on("pageerror", (error) => uncaughtErrors.push(error.message))
            const downloads = await failFirstPhotoSwipeDownload(page)
            await openGallery(page, "/photography", photographyPhotos.length)
            await expect.poll(() => downloads.count).toBe(1)

            await getPhotos(page).nth(3).click()
            await expectPhotoShown(page, photo)
            expect(downloads.count).toBe(2)
            expect(uncaughtErrors).toEqual([])
        })
    })

    test.describe("timing", () => {
        const openAndPauseClock = async (page: Page) => {
            await page.clock.install({ time: "2020-06-01T00:00:00" })
            await openPhotography(page)
            await page.clock.pauseAt("2020-06-01T01:00:00")
        }

        test("hovering prepares the photo once, after the delay", async ({
            page,
        }) => {
            await openAndPauseClock(page)
            await getPhotos(page).nth(3).hover()
            await page.clock.runFor(HOVER_DELAY_MS - 1)
            expect(await getWarmUpCount(page)).toBe(0)

            await page.clock.runFor(1)
            expect(await getWarmUpCount(page)).toBe(1)
            await page.clock.runFor(HOVER_DELAY_MS * 10)
            await getWarmedFile(page, photographyPhotos[3])
        })

        test("passing over a photo quickly prepares nothing", async ({
            page,
        }) => {
            await openAndPauseClock(page)
            await getPhotos(page).nth(3).hover()
            await page.clock.runFor(HOVER_DELAY_MS - 1)
            await page.getByRole("button", { name: "portrait" }).hover()
            await page.clock.runFor(HOVER_DELAY_MS * 10)
            expect(await getWarmUpCount(page)).toBe(0)

            // Shows that staying on a photo would have been noticed
            await getPhotos(page).nth(4).hover()
            await page.clock.runFor(HOVER_DELAY_MS)
            await getWarmedFile(page, photographyPhotos[4])
        })

        test("moving within a photo's link doesn't restart or cancel the wait", async ({
            page,
        }) => {
            await openAndPauseClock(page)
            // The photo covers its whole link, so put something over its left
            // half to move from
            await getPhotos(page)
                .nth(3)
                .locator("[data-gatsby-image-wrapper]")
                .evaluate((wrapper) => {
                    const cover = document.createElement("span")
                    cover.style.cssText = "position: absolute; inset: 0 50% 0 0"
                    wrapper.append(cover)
                })
            const image = getPhotoImages(page).nth(3)
            const { width, height } = (await image.boundingBox())!

            // hover() checks that the element is the one under the mouse
            await getPhotos(page).nth(3).locator("span").hover()
            await page.clock.runFor(HOVER_DELAY_MS - 1)
            await image.hover({
                position: { x: width * 0.75, y: height / 2 },
            })
            await page.clock.runFor(1)
            await getWarmedFile(page, photographyPhotos[3])
        })

        test("focusing a photo prepares it immediately", async ({ page }) => {
            await openAndPauseClock(page)
            await getPhotos(page).nth(3).focus()
            expect(await getWarmUpCount(page)).toBe(1)
            await getWarmedFile(page, photographyPhotos[3])
        })

        test("filtering cancels the wait", async ({ page }) => {
            const portraits = photographyPhotos.filter(
                ({ type }) => type === "portrait"
            )
            await openAndPauseClock(page)
            // Use the keyboard: moving the mouse to the filter would leave the
            // photo, which also cancels the wait
            await page.getByRole("button", { name: "portrait" }).focus()
            await getPhotos(page).last().hover()
            await page.clock.runFor(HOVER_DELAY_MS - 1)

            const errors = collectErrors(page)
            await page.keyboard.press("Enter")
            await expect(getPhotos(page)).toHaveCount(portraits.length)
            // Stop when the first wait would have ended. The mouse may now be
            // over another photo, which is prepared after its own wait.
            await page.clock.runFor(1)
            expect(await getWarmUpCount(page)).toBe(0)
            expect(errors).toEqual([])
        })

        test.describe(() => {
            test.use({ hasTouch: true, viewport: MOBILE })

            test("tapping prepares the photo as soon as it's touched", async ({
                page,
            }) => {
                await openAndPauseClock(page)
                // Browsers focus and click a photo after the finger lifts, so
                // only the touch itself can have prepared anything by then
                await page.evaluate(() => {
                    addEventListener(
                        "touchend",
                        () => {
                            window.warmedByTouch = [...window.warmUps]
                        },
                        { capture: true, once: true }
                    )
                })
                await getPhotos(page).nth(3).tap()
                const warmedFile = await getWarmedFile(
                    page,
                    photographyPhotos[3],
                    "warmedByTouch"
                )

                await page.clock.resume()
                expect(await getShownFile(page, photographyPhotos[3])).toBe(
                    warmedFile
                )
            })
        })
    })
})
