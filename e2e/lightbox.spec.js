import { test, expect } from "@playwright/test"
import {
    collectErrors,
    expectPhotoShown,
    getLightbox,
    getPhotos,
    openGallery,
    photographyPhotos,
} from "./helpers"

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
