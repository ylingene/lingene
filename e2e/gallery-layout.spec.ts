import { test, expect } from "@playwright/test"
import type { Page, ViewportSize } from "@playwright/test"
import {
    DESKTOP,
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
import type { Gallery } from "./helpers"

// What the tests record inside the page. See recordLayouts and reportResizesLate.
declare global {
    interface Window {
        getHeight: () => number
        countRows: () => number
        rowCounts: number[]
        layoutCount: number
        heightBeforeLayout: number
        misfitBeforeLayout: number
        isResizeDone: boolean
        layoutsBeforeReport: number
        isResizeReported: boolean
    }
}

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

// Two sizes to go back and forth between
type SizePair = [ViewportSize, ViewportSize]
const PHONE_ROTATION: SizePair = [
    MOBILE,
    { width: MOBILE.height, height: MOBILE.width },
]
const WINDOW_RESIZE: SizePair = [DESKTOP, { width: 1000, height: 700 }]

const largestCollection = collections.reduce((largest, collection) =>
    collection.photos.length > largest.photos.length ? collection : largest
)

const resizeTo = (page: Page, width: number) =>
    page.setViewportSize({ width, height: 900 })

/**
 * Measures the gallery and groups its photos into rows.
 *
 * A photo is cropped when the space it's given has a different shape than the
 * photo. The part that doesn't fit is hidden or covered by the next photo.
 */
const measureGallery = async (page: Page) => {
    const photos = await getPhotos(page).evaluateAll((links) =>
        links.map((link) => {
            const { left, right, top, bottom, width, height } =
                link.getBoundingClientRect()
            const image = link.querySelector<HTMLImageElement>(
                "img[data-main-image]"
            )!
            const photoShape =
                Number(image.getAttribute("width")) /
                Number(image.getAttribute("height"))
            const shownShape = width / height
            const shownPart =
                Math.min(photoShape, shownShape) /
                Math.max(photoShape, shownShape)
            const cropPercent = Math.round((1 - shownPart) * 1000) / 10
            return { left, right, top, bottom, cropPercent, alt: image.alt }
        })
    )

    const rows: (typeof photos)[] = []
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

const getRowLengths = async (page: Page) =>
    (await measureGallery(page)).rows.map((row) => row.length)

const countRows = (page: Page) => page.evaluate(() => window.countRows())

/**
 * Records what happens to a gallery when the window is resized:
 * - window.rowCounts: the number of rows in every drawn frame
 * - window.layoutCount: how many times the photos have been given new sizes
 *
 * And after the resize, but before the photos get their new sizes:
 * - window.heightBeforeLayout: the gallery's height
 * - window.misfitBeforeLayout: how badly photos fit their space (see getMisfit)
 *
 * Use resizeAndWait to start these again for each resize.
 */
const recordLayouts = (page: Page) =>
    page.evaluate(() => {
        const gallery = document.querySelector("#pswp-gallery")!
        window.layoutCount = 0
        new MutationObserver((changes) => {
            // The gallery sets photo sizes on its direct children. Gatsby changes the
            // opacity of the images inside them to fade them in, which isn't a layout.
            if (changes.some(({ target }) => target.parentNode === gallery)) {
                window.layoutCount++
            }
        }).observe(gallery, { subtree: true, attributeFilter: ["style"] })

        window.getHeight = () =>
            document.querySelector<HTMLElement>("#pswp-gallery")!.offsetHeight
        // Each photo should be as tall as the link around it, which is its space in
        // the row. A taller photo covers the gap below, and a shorter one widens it.
        // Returns the biggest difference in the gallery, in px.
        const getMisfit = () => {
            const links = [...document.querySelectorAll("#pswp-gallery > a")]
            const misfits = links.map((link) => {
                const image = link.querySelector<HTMLImageElement>(
                    "img[data-main-image]"
                )!
                return Math.abs(
                    image.getBoundingClientRect().height -
                        link.getBoundingClientRect().height
                )
            })
            return Math.max(...misfits)
        }
        const onResize = () => {
            if (window.layoutCount === 0) {
                window.heightBeforeLayout = window.getHeight()
                window.misfitBeforeLayout = getMisfit()
            }
            // By the second frame, the gallery has been laid out and drawn
            requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                    window.isResizeDone = true
                })
            )
        }
        // Capture, so that it runs before the gallery's own listener
        window.addEventListener("resize", onResize, { capture: true })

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

/**
 * Changes the page's size, and waits until the gallery has been laid out again.
 * Waiting for tidy rows isn't enough, because the old layout can still look tidy after
 * a small change. Call recordLayouts first.
 */
const resizeAndWait = async (page: Page, size: ViewportSize) => {
    await page.evaluate(() => {
        window.rowCounts = []
        window.layoutCount = 0
        window.heightBeforeLayout = window.getHeight()
        window.misfitBeforeLayout = 0
        window.isResizeDone = false
        window.isResizeReported = false
    })
    await page.setViewportSize(size)
    await page.waitForFunction(() => window.isResizeDone)
}

const getRowStarts = async (page: Page) => {
    let photoCount = 0
    return (await getRowLengths(page)).map((length) => {
        photoCount += length
        return photoCount - length
    })
}

const scrollToMiddle = async (page: Page, photoIndex: number) => {
    // The gallery ignores scroll events for 0.5 s after its width changes
    await page.waitForTimeout(600)
    await getPhotos(page)
        .nth(photoIndex)
        .evaluate(async (link) => {
            link.scrollIntoView({ block: "center" })
            // The page hears about the scroll in the next frame
            await new Promise(requestAnimationFrame)
            await new Promise(requestAnimationFrame)
        })
}

const getTop = (page: Page, photoIndex: number) =>
    getPhotos(page)
        .nth(photoIndex)
        .evaluate((link) => link.getBoundingClientRect().top)

/**
 * Makes the page change width and scroll before it hears about the resize and the new
 * height. Then it briefly scrolls again.
 *
 * This isn't meant to copy a browser exactly. It checks that the gallery doesn't
 * depend on when resizes are reported. Something similar was seen in Chrome 160 and
 * Firefox Focus 155 on iOS 27.2.1 in December 2026.
 */
const reportResizesLate = (page: Page) =>
    page.evaluate(() => {
        const { get: getHeight } = Object.getOwnPropertyDescriptor(
            window,
            "innerHeight"
        )!
        let height = window.innerHeight
        Object.defineProperty(window, "innerHeight", { get: () => height })

        const onResize = (e: Event) => {
            if (!e.isTrusted) return
            e.stopImmediatePropagation()
            window.scrollBy(0, 2000)
            setTimeout(async () => {
                window.layoutsBeforeReport = window.layoutCount
                height = getHeight!.call(window)
                window.dispatchEvent(new Event("resize"))
                await new Promise(requestAnimationFrame)
                window.scrollBy(0, 700)
                await new Promise(requestAnimationFrame)
                window.scrollBy(0, -700)
                await new Promise(requestAnimationFrame)
                window.isResizeReported = true
            }, 50)
        }
        window.addEventListener("resize", onResize, { capture: true })
    })

/** Describes everything wrong with the gallery's rows. Empty if they're tidy. */
const getRowProblems = async (page: Page, width: number) => {
    const { rows } = await measureGallery(page)
    const gallery = (await page.locator("#pswp-gallery").boundingBox())!
    const problems: string[] = []

    rows.forEach((row, i) => {
        const rowWidth = row[row.length - 1].right - row[0].left
        const unfilled = Math.abs(gallery.width - rowWidth)
        // The last row can have fewer photos, so it doesn't have to be full
        const isLastRow = i === rows.length - 1
        if (!isLastRow && unfilled >= 1) {
            problems.push(`${unfilled}px unfilled in row ${i + 1}`)
        }

        row.slice(1).forEach((photo, j) => {
            const gap = photo.left - row[j].right
            if (Math.abs(gap - PHOTO_GAP) >= 1) {
                problems.push(`gap of ${gap}px between photos in row ${i + 1}`)
            }
        })

        if (i > 0) {
            const gap = row[0].top - rows[i - 1][0].bottom
            if (Math.abs(gap - PHOTO_GAP) >= 1) {
                problems.push(`gap of ${gap}px above row ${i + 1}`)
            }
        }
    })

    const photosInWidestRow = Math.max(...rows.map((row) => row.length))
    const hasOnePhotoPerRow = photosInWidestRow === 1
    const shouldHaveOnePhotoPerRow = width <= mobileSmall
    if (hasOnePhotoPerRow !== shouldHaveOnePhotoPerRow) {
        problems.push(`up to ${photosInWidestRow} photos per row`)
    }
    return problems
}

const expectTidyRows = async (
    page: Page,
    width: number,
    photoCount: number
) => {
    await expect(getPhotos(page)).toHaveCount(photoCount)

    // The gallery can still be laying out the photos after it opens, so keep trying
    await expect
        .poll(() => getRowProblems(page, width), {
            message: `problems with rows at ${width}px wide`,
            timeout: 10_000,
        })
        .toEqual([])

    const sidewaysScroll = await page.evaluate(
        () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth
    )
    expect(sidewaysScroll, "sideways scroll").toBe(0)
}

const expectNoCropping = (page: Page) =>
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

/**
 * Checks that the same photo stays in the same spot after the screen changes size
 * and back.
 *
 * 1. Open the gallery, and note which photos start a row at each size.
 * 2. Pick two photos that are likely to lose their place.
 * 3. Scroll to each one, change the size and back twice, and check where it is.
 *
 * @param page - Playwright page
 * @param gallery - gallery to open
 * @param sizes - the size to start at, and the size to change to and back from
 * @param options - isLate uses reportResizesLate
 */
const expectKeepsPlace = async (
    page: Page,
    { path, photos }: Gallery,
    [size, otherSize]: SizePair,
    { isLate }: { isLate?: boolean } = {}
) => {
    const errors = collectErrors(page, {
        ignorePhotoDownloads: true,
    })

    // Changes the size, then checks that the rows are tidy and were laid out only once.
    // If the resize is reported late, that has to happen before the report.
    const changeSize = async (newSize: ViewportSize) => {
        await resizeAndWait(page, newSize)
        if (isLate) {
            await page.waitForFunction(() => window.isResizeReported)
            expect(
                await page.evaluate(() => window.layoutsBeforeReport),
                "times laid out before the resize was reported"
            ).toBe(1)
        }
        await expectTidyRows(page, newSize.width, photos.length)
        expect(
            await page.evaluate(() => window.layoutCount),
            "times laid out"
        ).toBe(1)
    }

    // 1. Use getRowStarts to note which photos start a row at each size, for picking
    // photos in step 2. The first size comes last, because step 3 starts from there.
    await page.setViewportSize(otherSize)
    await openGallery(page, path, photos.length)
    await recordLayouts(page)
    if (isLate) await reportResizesLate(page)
    const otherRowStarts = await getRowStarts(page)
    await changeSize(size)
    const rowStarts = await getRowStarts(page)

    // 2. These start a row at the first size, but not at the other size. There, the
    // gallery could wrongly keep the place of the photo that starts the row instead.
    // Uses two from the middle of the gallery, so there's room to scroll both ways.
    const photosThatChangeRowPosition = rowStarts.filter(
        (photoIndex) => !otherRowStarts.includes(photoIndex)
    )
    const middle = Math.floor(photosThatChangeRowPosition.length / 2)

    // 3. The photo has to be on screen at the other size, and back in the same spot at
    // the first size. Done twice, because the place could drift a bit more each time.
    for (const photoIndex of photosThatChangeRowPosition.slice(
        middle - 1,
        middle + 1
    )) {
        await scrollToMiddle(page, photoIndex)
        const topBefore = await getTop(page, photoIndex)
        for (let i = 0; i < 2; i++) {
            await changeSize(otherSize)
            await expect(
                getPhotos(page).nth(photoIndex),
                "photo at the other size"
            ).toBeInViewport()
            await changeSize(size)
            const moved = (await getTop(page, photoIndex)) - topBefore
            expect(
                Math.abs(moved),
                "px moved after changing back"
            ).toBeLessThan(2)
        }
    }
    expect(errors, "errors after resizing").toEqual([])
}

test.describe("gallery layout", { tag: "@webkit" }, () => {
    test.beforeEach(async ({ page }) => {
        await blockPhotoDownloads(page)
        // Log errors that Chromium only reports to the page itself, such as
        // ResizeObserver errors, so collectErrors gets them too
        await page.addInitScript(() => {
            window.addEventListener("error", (e) => console.error(e.message))
        })
    })

    const galleries: Gallery[] = [
        largestCollection,
        nostalgia,
        {
            title: "Photography",
            path: "/photography",
            photos: photographyPhotos,
        },
    ]
    galleries.forEach((gallery) => {
        const { title, path, photos } = gallery

        test(`${title} stays tidy when the window is resized`, async ({
            page,
        }) => {
            const errors = collectErrors(page, { ignorePhotoDownloads: true })

            await resizeTo(page, WIDTHS[0])
            await openGallery(page, path, photos.length)
            await expectTidyRows(page, WIDTHS[0], photos.length)
            expect(errors, "errors while loading").toEqual([])
            const initialRowLengths = await getRowLengths(page)

            await recordLayouts(page)
            let rowsBefore = await countRows(page)
            for (const width of WIDTHS.slice(1)) {
                await test.step(`${width}px wide`, async () => {
                    const height = await page.evaluate(() => window.getHeight())
                    await resizeAndWait(page, { width, height: 900 })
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
                    ).toBe(1)

                    // Firefox can draw the page before the new layout, so rows
                    // that move by then would bounce, and photos that don't fit
                    // would make the gaps flicker. Only WebKit checks this,
                    // because Chromium reports the resize after the new layout.
                    expect(
                        await page.evaluate(() => window.heightBeforeLayout),
                        "gallery height before the new layout"
                    ).toBe(height)
                    expect(
                        await page.evaluate(() => window.misfitBeforeLayout),
                        "px photos don't fit by before the new layout"
                    ).toBeLessThan(1)

                    await expectNoCropping(page)
                    expect(errors, "errors after resizing").toEqual([])
                })
            }

            expect(await getRowLengths(page)).toEqual(initialRowLengths)
        })

        test(`${title} keeps its place when a phone is rotated`, ({ page }) =>
            expectKeepsPlace(page, gallery, PHONE_ROTATION))

        test(`${title} keeps its place when a desktop window is resized`, ({
            page,
        }) => expectKeepsPlace(page, gallery, WINDOW_RESIZE))

        test(`${title} keeps its place when the browser reports a rotation late`, ({
            page,
        }) => expectKeepsPlace(page, gallery, PHONE_ROTATION, { isLate: true }))
    })

    // At these widths, some portrait photos in a row of their own are taller than
    // justified-layout's limit
    const smallTabletWidths = [675, 730]
    smallTabletWidths.forEach((width) => {
        test(`photos aren't cropped on ${width}px wide tablets`, async ({
            page,
        }) => {
            const { path, photos } = largestCollection
            await resizeTo(page, width)
            await openGallery(page, path, photos.length)
            await expectTidyRows(page, width, photos.length)
            await expectNoCropping(page)
        })
    })
})
