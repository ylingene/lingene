import { test, expect } from "@playwright/test"
import { getPhotos, openGallery, photographyPhotos } from "./helpers"

const getLightbox = (page) => page.getByRole("dialog")

/**
 * Collects errors from the moment it's called. Call it right before opening the
 * lightbox: errors from loading the page aren't covered here.
 */
const collectErrors = (page) => {
    const errors = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
        if (message.type() === "error") {
            errors.push(message.text())
        }
    })
    return errors
}

// The slides on either side are hidden from screen readers, so the only image
// with a role is the one being shown
const expectPhotoShown = async (page, { alt, fileName }) => {
    const photo = getLightbox(page).getByRole("img")
    await expect(photo).toHaveAccessibleName(alt)
    await expect
        .poll(() =>
            photo.evaluate((img) =>
                img.naturalWidth ? img.currentSrc.split("/").pop() : "loading"
            )
        )
        .toBe(fileName)
    // Allows for a fraction of a pixel of rounding
    await expect(photo).toBeInViewport({ ratio: 0.99 })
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
})
