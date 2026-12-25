import { test, expect } from "@playwright/test"
import {
    MOBILE,
    blockPhotoDownloads,
    breakpoints,
    collectErrors,
    collections,
    getPhotos,
    nostalgia,
    openGallery,
    photographyPhotos,
} from "./helpers"

const PHOTO_GAP = 5
const MAX_CROP_PERCENT = 2

const { mobileSmall, mobileMedium, mobileLarge, desktop } = breakpoints
// Small steps, like dragging the window's edge, then jumps between breakpoints
const WIDTHS = [
    1440,
    1420,
    1400,
    1380,
    1360,
    desktop,
    mobileLarge,
    mobileMedium,
    mobileSmall + 1,
    mobileSmall,
    1440,
]

const largestCollection = collections.reduce((largest, collection) =>
    collection.photos.length > largest.photos.length ? collection : largest
)

const resizeTo = (page, width) => page.setViewportSize({ width, height: 900 })

/**
 * Measures the gallery and groups its photos into rows.
 *
 * A photo is cropped when the space it's given has a different shape than the
 * photo. The part that doesn't fit is hidden or covered by the next photo.
 */
const measureGallery = async (page) => {
    const photos = await getPhotos(page).evaluateAll((links) =>
        links.map((link) => {
            const { left, right, top, bottom, width, height } =
                link.getBoundingClientRect()
            const image = link.querySelector("img[data-main-image]")
            const photoShape =
                image.getAttribute("width") / image.getAttribute("height")
            const shownShape = width / height
            const shownPart =
                Math.min(photoShape, shownShape) /
                Math.max(photoShape, shownShape)
            const cropPercent = Math.round((1 - shownPart) * 1000) / 10
            return { left, right, top, bottom, cropPercent, alt: image.alt }
        })
    )

    const rows = []
    photos.forEach((photo) => {
        const row = rows[rows.length - 1]
        if (row && Math.abs(row[0].top - photo.top) < 1) {
            row.push(photo)
        } else {
            rows.push([photo])
        }
    })
    return { photos, rows }
}

const getRowLengths = async (page) =>
    (await measureGallery(page)).rows.map((row) => row.length)

const countRows = (page) => page.evaluate(() => window.countRows())

// Records the number of rows in every drawn frame in window.rowCounts, and how
// many times the photos have been given new sizes in window.layoutCount
const recordLayouts = (page) =>
    page.evaluate(() => {
        window.layoutCount = 0
        new MutationObserver(() => window.layoutCount++).observe(
            document.querySelector("#pswp-gallery"),
            { subtree: true, attributeFilter: ["style"] }
        )

        window.countRows = () => {
            const links = document.querySelectorAll("#pswp-gallery > a")
            const tops = [...links].map((link) =>
                Math.round(link.getBoundingClientRect().top)
            )
            return new Set(tops).size
        }
        window.rowCounts = []
        const { port1, port2 } = new MessageChannel()
        // Runs after the frame is drawn, unlike requestAnimationFrame
        port1.onmessage = () => window.rowCounts.push(window.countRows())
        const onFrame = () => {
            port2.postMessage(null)
            requestAnimationFrame(onFrame)
        }
        requestAnimationFrame(onFrame)
    })

// The last photo of two rows near the middle of the gallery, that aren't next to
// each other
const getMiddleRowEnds = async (page) => {
    const rowEnds = []
    let photoCount = 0
    for (const length of await getRowLengths(page)) {
        photoCount += length
        if (length > 1) rowEnds.push(photoCount - 1)
    }
    const middle = Math.floor(rowEnds.length / 2)
    return [rowEnds[middle - 1], rowEnds[middle + 1]]
}

const scrollToMiddle = (page, photo) =>
    getPhotos(page)
        .nth(photo)
        .evaluate(async (link) => {
            link.scrollIntoView({ block: "center" })
            // The page hears about the scroll in the next frame
            await new Promise(requestAnimationFrame)
            await new Promise(requestAnimationFrame)
        })

/**
 * Makes the page resize like in Chrome and Firefox on an iPhone. When the width
 * changes they scroll the page, but only send the resize event and the new height
 * later. Then they can go back to the old scroll position for a frame.
 */
const imitateIPhoneChrome = (page) =>
    page.evaluate(() => {
        const { get: getHeight } = Object.getOwnPropertyDescriptor(
            window,
            "innerHeight"
        )
        let height = window.innerHeight
        Object.defineProperty(window, "innerHeight", { get: () => height })

        const onResize = (e) => {
            if (!e.isTrusted) return
            e.stopImmediatePropagation()
            window.scrollBy(0, 2000)
            setTimeout(() => {
                window.layoutsBeforeResize = window.layoutCount
                height = getHeight.call(window)
                window.dispatchEvent(new Event("resize"))
                requestAnimationFrame(() => {
                    window.scrollBy(0, 700)
                    requestAnimationFrame(() => window.scrollBy(0, -700))
                })
            }, 50)
        }
        window.addEventListener("resize", onResize, { capture: true })
    })

// Only for one photo per row
const getMiddlePhoto = (page) =>
    getPhotos(page).evaluateAll((links) =>
        links.findIndex(
            (link) =>
                link.getBoundingClientRect().bottom >= window.innerHeight / 2
        )
    )

const expectTidyRows = async (page, width, photoCount) => {
    await expect(getPhotos(page)).toHaveCount(photoCount)

    // The gallery rearranges shortly after a resize, so try until it's settled
    await expect(async () => {
        const { rows } = await measureGallery(page)
        const gallery = await page.locator("#pswp-gallery").boundingBox()

        // The last row can have fewer photos, so it doesn't have to be full
        rows.slice(0, -1).forEach((row, i) => {
            const rowWidth = row[row.length - 1].right - row[0].left
            const unfilled = Math.abs(gallery.width - rowWidth)
            expect(unfilled, `unfilled px in row ${i + 1}`).toBeLessThan(1)
        })

        rows.forEach((row, i) => {
            row.slice(1).forEach((photo, j) => {
                const gap = photo.left - row[j].right
                expect(
                    Math.abs(gap - PHOTO_GAP),
                    `gap of ${gap}px between photos in row ${i + 1}`
                ).toBeLessThan(1)
            })
            if (i > 0) {
                const gap = row[0].top - rows[i - 1][0].bottom
                expect(
                    Math.abs(gap - PHOTO_GAP),
                    `gap of ${gap}px above row ${i + 1}`
                ).toBeLessThan(1)
            }
        })

        const photosInWidestRow = Math.max(...rows.map((row) => row.length))
        if (width <= mobileSmall) {
            expect(photosInWidestRow, "photos per row").toBe(1)
        } else {
            expect(photosInWidestRow, "photos per row").toBeGreaterThan(1)
        }
    }).toPass({ timeout: 10_000 })

    const sidewaysScroll = await page.evaluate(
        () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth
    )
    expect(sidewaysScroll, "sideways scroll").toBe(0)
}

const expectNoCropping = (page) =>
    expect
        .poll(
            async () => {
                const { photos } = await measureGallery(page)
                return photos
                    .filter((photo) => photo.cropPercent > MAX_CROP_PERCENT)
                    .map((photo) => `${photo.alt}: ${photo.cropPercent}%`)
            },
            { message: `photos cropped more than ${MAX_CROP_PERCENT}%` }
        )
        .toEqual([])

test.describe("gallery layout", { tag: "@webkit" }, () => {
    test.beforeEach(({ page }) => blockPhotoDownloads(page))

    const galleries = [
        largestCollection,
        nostalgia,
        {
            title: "Photography",
            path: "/photography",
            photos: photographyPhotos,
        },
    ]
    galleries.forEach(({ title, path, photos }) => {
        test(`${title} stays tidy when the window is resized`, async ({
            page,
        }) => {
            // Log errors that Chromium only reports to the page itself, such as
            // ResizeObserver errors, so they're collected too
            await page.addInitScript(() => {
                window.addEventListener("error", (e) =>
                    console.error(e.message)
                )
            })
            const errors = collectErrors(page, { ignorePhotoDownloads: true })

            await resizeTo(page, WIDTHS[0])
            await openGallery(page, path, photos.length)
            await expectTidyRows(page, WIDTHS[0], photos.length)
            expect(errors, "errors while loading").toEqual([])
            const initialRowLengths = await getRowLengths(page)

            await recordLayouts(page)
            let rowsBefore = await countRows(page)
            for (const width of WIDTHS) {
                await test.step(`${width}px wide`, async () => {
                    await page.evaluate(() => {
                        window.rowCounts = []
                        window.layoutCount = 0
                    })
                    await resizeTo(page, width)
                    await expectTidyRows(page, width, photos.length)

                    const rowsAfter = await countRows(page)
                    const drawn = await page.evaluate(() => window.rowCounts)
                    expect(drawn.length, "frames checked").toBeGreaterThan(0)
                    expect(
                        Math.max(...drawn),
                        "most rows drawn while resizing"
                    ).toBeLessThanOrEqual(Math.max(rowsBefore, rowsAfter))
                    rowsBefore = rowsAfter

                    // A second layout means the first was wrong. On iPhones it
                    // moved the page, which loaded photos until Safari crashed.
                    expect(
                        await page.evaluate(() => window.layoutCount),
                        "times laid out"
                    ).toBeLessThanOrEqual(1)

                    await expectNoCropping(page)
                    expect(errors, "errors after resizing").toEqual([])
                })
            }

            expect(await getRowLengths(page)).toEqual(initialRowLengths)

            await test.step("keeps its place when a phone is rotated", async () => {
                const portrait = MOBILE
                const landscape = {
                    width: MOBILE.height,
                    height: MOBILE.width,
                }
                const rotateTo = async (size) => {
                    await page.evaluate(() => (window.layoutCount = 0))
                    await page.setViewportSize(size)
                    // The gallery ignores scrolling for 0.5 s after a rotation,
                    // because the browser can move the page
                    await page.waitForTimeout(600)
                    await expectTidyRows(page, size.width, photos.length)
                    expect(
                        await page.evaluate(() => window.layoutCount),
                        "times laid out"
                    ).toBe(1)
                }
                const expectPlaceKept = async (photo) => {
                    await scrollToMiddle(page, photo)
                    for (let i = 0; i < 3; i++) {
                        await rotateTo(landscape)
                        await expect(
                            getPhotos(page).nth(photo),
                            "photo in landscape"
                        ).toBeInViewport()
                        await rotateTo(portrait)
                        expect(
                            await getMiddlePhoto(page),
                            "photo in the middle after rotating back"
                        ).toBe(photo)
                    }
                }

                // Photos at the end of a row, since rotating back can wrongly end
                // up at the start of the row
                await rotateTo(landscape)
                const [firstPhoto, secondPhoto] = await getMiddleRowEnds(page)
                await rotateTo(portrait)
                await expectPlaceKept(firstPhoto)

                await imitateIPhoneChrome(page)
                await expectPlaceKept(secondPhoto)
                expect(
                    await page.evaluate(() => window.layoutsBeforeResize),
                    "times laid out before the resize event"
                ).toBe(1)
                expect(errors, "errors after rotating").toEqual([])
            })
        })
    })

    /**
     * Known issue: at about 649-743px wide, some portrait photos that get a row
     * to themselves are cropped, because justified-layout limits a row's height.
     * The photo is taller than its row, so the next photo covers the bottom.
     * This test is expected to fail. When the cropping is fixed it will be
     * reported as a failure: remove test.fail() then.
     */
    test("photos aren't cropped on small tablets", async ({ page }) => {
        const width = 730
        const { path, photos } = largestCollection
        await resizeTo(page, width)
        await openGallery(page, path, photos.length)
        await expectTidyRows(page, width, photos.length)

        // Everything above must pass. Only the cropping is expected to fail.
        test.fail()
        await expectNoCropping(page)
    })
})
