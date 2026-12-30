import { test, expect } from "@playwright/test"
import type { Page, ViewportSize } from "@playwright/test"
import {
    DESKTOP,
    MOBILE,
    collectErrors,
    expectPhotoShown,
    getLightbox,
    getPhotos,
    openGallery,
    photographyPhotos,
} from "./helpers"

declare global {
    interface Window {
        furthestScroll: number
    }
}

test.describe("lightbox", { tag: ["@webkit", "@firefox"] }, () => {
    test.beforeEach(({ page }) =>
        openGallery(page, "/photography", photographyPhotos.length)
    )

    test("clicking a photo opens that photo", async ({ page }) => {
        const errors = collectErrors(page)
        await getPhotos(page).nth(3).click()

        await expectPhotoShown(page, photographyPhotos[3])
        expect(errors).toEqual([])
    })

    test("next, previous and Escape work", async ({ page }) => {
        const errors = collectErrors(page)
        await getPhotos(page).nth(3).click()
        await expectPhotoShown(page, photographyPhotos[3])

        await getLightbox(page).getByRole("button", { name: "Next" }).click()
        await expectPhotoShown(page, photographyPhotos[4])

        await getLightbox(page)
            .getByRole("button", { name: "Previous" })
            .click()
        await expectPhotoShown(page, photographyPhotos[3])

        await page.keyboard.press("Escape")
        await expect(getLightbox(page)).toBeHidden()
        expect(errors).toEqual([])
    })

    test("shows the right photos after filtering", async ({ page }) => {
        const landscapes = photographyPhotos.filter(
            ({ type }) => type === "landscape"
        )
        await page.getByRole("button", { name: "landscape" }).click()
        await expect(getPhotos(page)).toHaveCount(landscapes.length)

        const errors = collectErrors(page)
        await getPhotos(page).nth(1).click()
        await expectPhotoShown(page, landscapes[1])

        await getLightbox(page).getByRole("button", { name: "Next" }).click()
        await expectPhotoShown(page, landscapes[2])
        expect(errors).toEqual([])
    })

    const resizes = [
        {
            name: "a phone is rotated",
            size: MOBILE,
            otherSize: { width: MOBILE.height, height: MOBILE.width },
            hasTouch: true,
        },
        {
            name: "a desktop window is resized",
            size: DESKTOP,
            otherSize: { width: 700, height: 700 },
            hasTouch: false,
        },
    ]
    resizes.forEach(({ name, size, otherSize, hasTouch }) => {
        test.describe(`when ${name}`, () => {
            test.use({ hasTouch })

            // Far enough down that a new layout would move the photo a long way
            const index = photographyPhotos.length - 5

            const getPhotoHeight = (page: Page) =>
                getPhotos(page)
                    .nth(index)
                    .evaluate((link) => link.getBoundingClientRect().height)

            const getScroll = (page: Page) =>
                page.evaluate(() => window.scrollY)

            const resizeTo = async (page: Page, newSize: ViewportSize) => {
                await page.setViewportSize(newSize)
                await expectPhotoShown(page, photographyPhotos[index])
                await page.waitForTimeout(600) // The gallery can also scroll late
            }

            const closeLightbox = async (page: Page) => {
                await page.keyboard.press("Escape")
                await expect(getLightbox(page)).toBeHidden()
            }

            test.beforeEach(async ({ page }) => {
                await page.setViewportSize(size)
                // The gallery ignores scrolling for 0.5 s after its width changes
                await page.waitForTimeout(600)
                const photo = getPhotos(page).nth(index)
                await photo.evaluate((link) =>
                    link.scrollIntoView({ block: "center" })
                )
                await photo.click()
                await expectPhotoShown(page, photographyPhotos[index])
            })

            test("the lightbox still fills the screen", async ({ page }) => {
                await resizeTo(page, otherSize)
                expect(await getLightbox(page).boundingBox()).toEqual({
                    x: 0,
                    y: 0,
                    ...otherSize,
                })
            })

            // Firefox 155 on iPhones expanded its top bar when the gallery scrolled up
            // behind the lightbox. Seen in December 2026.
            test("the gallery stays still until the lightbox closes", async ({
                page,
            }) => {
                const heightBefore = await getPhotoHeight(page)
                // Checks every frame, because the gallery could move and then move back
                await page.evaluate(() => {
                    window.furthestScroll = 0
                    const start = window.scrollY
                    const onFrame = () => {
                        window.furthestScroll = Math.max(
                            window.furthestScroll,
                            Math.abs(window.scrollY - start)
                        )
                        requestAnimationFrame(onFrame)
                    }
                    onFrame()
                })

                await resizeTo(page, otherSize)
                expect(await getPhotoHeight(page), "photo height").toBe(
                    heightBefore
                )
                // Not 0, because browsers can scroll to make up for a heading above
                // the gallery that wraps differently
                expect(
                    await page.evaluate(() => window.furthestScroll),
                    "px scrolled"
                ).toBeLessThan(200)

                await closeLightbox(page)
                expect(await getPhotoHeight(page), "photo height").not.toBe(
                    heightBefore
                )
                await expect(getPhotos(page).nth(index)).toBeInViewport()
            })

            test("changing back before closing the lightbox keeps the gallery's place", async ({
                page,
            }) => {
                const scrollBefore = await getScroll(page)
                await resizeTo(page, otherSize)
                await resizeTo(page, size)
                // Browsers can move the page themselves during a rotation
                await page.evaluate(async () => {
                    window.scrollBy(0, -1000)
                    await new Promise(requestAnimationFrame)
                    await new Promise(requestAnimationFrame)
                })

                await closeLightbox(page)
                const moved = (await getScroll(page)) - scrollBefore
                expect(Math.abs(moved), "px moved").toBeLessThan(2)
            })
        })
    })

    test.describe("on a touch screen", () => {
        test.use({ hasTouch: true, viewport: MOBILE })

        test.beforeEach(async ({ page }) => {
            const photo = getPhotos(page).nth(10)
            await photo.evaluate((link) =>
                link.scrollIntoView({ block: "center" })
            )
            await photo.tap()
            await expectPhotoShown(page, photographyPhotos[10])
        })

        // Such as by tapping the clock on an iPhone, which scrolls to the top
        test("the lightbox stays on screen when the page scrolls", async ({
            page,
        }) => {
            const errors = collectErrors(page)
            await page.evaluate(() => window.scrollTo(0, 0))
            await expect
                .poll(() => getLightbox(page).boundingBox())
                .toEqual({ x: 0, y: 0, ...MOBILE })

            await page.keyboard.press("Escape")
            await expect(getLightbox(page)).toBeHidden()
            await page.evaluate(async () => {
                window.scrollTo(0, 500)
                // The page hears about the scroll in the next frame
                await new Promise(requestAnimationFrame)
                await new Promise(requestAnimationFrame)
            })
            expect(errors, "errors when scrolling after closing it").toEqual([])
        })

        // The page continues behind Safari's see-through toolbars, but innerHeight
        // doesn't include that part. Seen in Safari 27.2 on an iPhone in December 2026.
        test("the gallery doesn't show behind the browser's toolbars", async ({
            page,
        }) => {
            const toolbarHeight = 100
            const visibleHeight = MOBILE.height - toolbarHeight
            await page.evaluate((height) => {
                Object.defineProperty(window, "innerHeight", {
                    get: () => height,
                })
                window.dispatchEvent(new Event("resize"))
            }, visibleHeight)

            const box = (await getLightbox(page).boundingBox())!
            expect(box.height, "lightbox height").toBe(visibleHeight)
            const isCovered = await getLightbox(page).evaluate(
                (lightbox, y) =>
                    lightbox.contains(document.elementFromPoint(5, y)),
                MOBILE.height - toolbarHeight / 2
            )
            expect(isCovered, "covered behind the bottom toolbar").toBe(true)

            // Above the screen, where the top toolbar would be
            const background = page.locator(".pswp__bg")
            const { y } = (await background.boundingBox())!
            expect(y, "top of the background").toBeLessThan(-toolbarHeight)
        })

        // Safari moves fixed elements by itself while an iPhone rotates, which shows the
        // gallery. Automated browsers don't, so this only checks how it's avoided. Seen
        // in Safari 27.2 in December 2026.
        test("the lightbox doesn't have a fixed position", async ({ page }) => {
            await expect(getLightbox(page)).not.toHaveCSS("position", "fixed")
        })
    })
})
