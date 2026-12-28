import path from "path"
import { test, expect } from "@playwright/test"
import type { Page, ViewportSize } from "@playwright/test"
import {
    DESKTOP,
    MOBILE,
    collections,
    getPhotoImages,
    photographyPhotos,
} from "./helpers"

/**
 * Compares pages with the saved images in e2e/screenshots. After an intended
 * design change, run `yarn test:visual:update` and check the new images.
 */

// Fonts look slightly different on other systems, so the saved images only
// match on macOS
test.skip(process.platform !== "darwin", "Screenshots are compared on macOS")

const SCREENSHOT_OPTIONS = {
    stylePath: path.join(__dirname, "hide-photos.scss"),
    // Every pixel has to match. The default allows small color differences, so
    // it misses changes like text that's 10% lighter.
    threshold: 0,
}

// The oldest collection is the least likely to be edited
const collection = collections[collections.length - 1]

const screens = [
    { name: "home-desktop", path: "/", viewport: DESKTOP },
    { name: "home-mobile", path: "/", viewport: MOBILE },
    {
        name: "photography-desktop",
        path: "/photography",
        viewport: DESKTOP,
        photoCount: photographyPhotos.length,
    },
    {
        name: "collections-desktop",
        path: "/photography/collections",
        viewport: DESKTOP,
    },
    {
        name: "collections-mobile",
        path: "/photography/collections",
        viewport: MOBILE,
    },
    {
        name: "collection-header-desktop",
        path: collection.path,
        viewport: DESKTOP,
        photoCount: collection.photos.length,
    },
    {
        name: "collection-header-mobile",
        path: collection.path,
        viewport: MOBILE,
        photoCount: collection.photos.length,
    },
    { name: "not-found-desktop", path: "/404", viewport: DESKTOP },
]

/**
 * Opens a page as if it were 2020. This keeps the year in the footer the same,
 * and shows when the page is ready: the footer has the year the site was built
 * until the page's JavaScript has run.
 */
const openPage = async (page: Page, url: string, viewport: ViewportSize) => {
    await page.clock.setFixedTime("2020-06-01")
    await page.setViewportSize(viewport)
    await page.goto(url)
    await expect(page.locator("footer")).toContainText("Lingene Yang 2020")
}

screens.forEach(({ name, path, viewport, photoCount = 0 }) => {
    test(name, async ({ page }) => {
        await openPage(page, path, viewport)
        // The gallery pushes the footer down once its photos are in place
        await expect(getPhotoImages(page)).toHaveCount(photoCount)
        await expect(page).toHaveScreenshot(`${name}.png`, SCREENSHOT_OPTIONS)
    })
})

test("mobile-menu-open", async ({ page }) => {
    await openPage(page, "/", MOBILE)
    const menuButton = page.getByRole("button", { name: "Menu" })
    await menuButton.click()
    await expect(menuButton).toHaveAttribute("aria-expanded", "true")
    await expect(page).toHaveScreenshot(
        "mobile-menu-open.png",
        SCREENSHOT_OPTIONS
    )
})
