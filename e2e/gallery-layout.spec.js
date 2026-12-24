import { test, expect } from "@playwright/test"
import {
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
const WIDTHS = [
    1440,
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

            for (const width of WIDTHS) {
                await test.step(`${width}px wide`, async () => {
                    await resizeTo(page, width)
                    await expectTidyRows(page, width, photos.length)
                    await expectNoCropping(page)
                    expect(errors, "errors after resizing").toEqual([])
                })
            }

            expect(await getRowLengths(page)).toEqual(initialRowLengths)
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

    test(
        "photos stay in their rows while the window shrinks",
        { tag: "@firefox" },
        async ({ page }) => {
            const { path, photos } = largestCollection
            await resizeTo(page, 1440)
            await openGallery(page, path, photos.length)
            await expectTidyRows(page, 1440, photos.length)

            await page.evaluate(() => {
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
                port1.onmessage = () =>
                    window.rowCounts.push(window.countRows())
                const onFrame = () => {
                    port2.postMessage(null)
                    requestAnimationFrame(onFrame)
                }
                requestAnimationFrame(onFrame)
            })

            let before = await page.evaluate(() => window.countRows())
            for (let width = 1420; width >= 1280; width -= 20) {
                await page.evaluate(() => (window.rowCounts = []))
                await resizeTo(page, width)
                await expectTidyRows(page, width, photos.length)

                const { after, drawn } = await page.evaluate(() => ({
                    after: window.countRows(),
                    drawn: window.rowCounts,
                }))
                expect(drawn.length, "frames checked").toBeGreaterThan(0)
                expect(
                    Math.max(...drawn),
                    `most rows drawn at ${width}px`
                ).toBeLessThanOrEqual(Math.max(before, after))
                before = after
            }
        }
    )
})
