import { test, expect } from "@playwright/test"
import {
    MOBILE,
    blockPhotoDownloads,
    collections,
    getPhotoImages,
    getPhotos,
    nostalgia,
    openGallery,
    photographyPhotos,
} from "./helpers"

const getLink = (page, name) => page.getByRole("link", { name, exact: true })

const expectHeading = (page, name) =>
    expect(page.getByRole("heading", { name, exact: true })).toBeVisible()

// A collection's location is also a heading and can match its title (Taiwan)
const expectCollectionTitle = (page, { title }) =>
    expect(page.getByRole("heading", { level: 1 })).toHaveText(title)

test.beforeEach(({ page }) => blockPhotoDownloads(page))

test("header links lead to their pages", async ({ page }) => {
    await page.goto("/")

    await getLink(page, "Photography").click()
    await expect(page).toHaveURL(/\/photography\/?$/)
    await expectHeading(page, "Gallery")

    // Gallery and Collections are in a menu that opens on hover
    await getLink(page, "Photography").hover()
    await getLink(page, "Collections").click()
    await expect(page).toHaveURL(/\/photography\/collections\/?$/)
    await expectHeading(page, "Collections")

    await getLink(page, "Photography").hover()
    await getLink(page, "Gallery").click()
    await expect(page).toHaveURL(/\/photography\/?$/)
    await expectHeading(page, "Gallery")

    await getLink(page, "About").click()
    await expect(page).toHaveURL("/")
    await expectHeading(page, "Lingene")
})

test.describe("mobile menu", { tag: "@webkit" }, () => {
    test.use({ viewport: MOBILE })

    const getMenuButton = (page) => page.getByRole("button", { name: "Menu" })
    const getScrollPosition = (page) => page.evaluate(() => window.scrollY)

    // The closed menu is hidden, so it can't be found by role
    const getMenu = (page) => page.locator("#mobile-menu")

    const expectMenuOpen = async (page) => {
        await expect(getMenuButton(page)).toHaveAttribute(
            "aria-expanded",
            "true"
        )
        await expect(getMenu(page)).toHaveCSS("opacity", "1")
        await expect(getMenu(page)).toHaveCSS("visibility", "visible")
        await expect(page.locator("body")).toHaveCSS("overflow-y", "hidden")
    }
    const expectMenuClosed = async (page) => {
        await expect(getMenuButton(page)).toHaveAttribute(
            "aria-expanded",
            "false"
        )
        await expect(getMenu(page)).toHaveCSS("opacity", "0")
        await expect(getMenu(page)).toHaveCSS("visibility", "hidden")
        await expect(page.locator("body")).toHaveCSS("overflow-y", "visible")
    }

    test("opens and closes, and stops the page scrolling while open", async ({
        page,
    }) => {
        await openGallery(page, "/photography", photographyPhotos.length)
        await expectMenuClosed(page)

        await getMenuButton(page).click()
        await expectMenuOpen(page)
        await page.mouse.wheel(0, 300)

        await getMenuButton(page).click()
        await expectMenuClosed(page)
        expect(await getScrollPosition(page)).toBe(0)

        await page.mouse.wheel(0, 300)
        await expect.poll(() => getScrollPosition(page)).toBeGreaterThan(0)
    })

    test("links lead to their pages and close the menu", async ({ page }) => {
        const links = [
            { name: "Collections", url: /\/photography\/collections\/?$/ },
            { name: "Gallery", url: /\/photography\/?$/ },
            { name: "About", url: "/" },
        ]
        await page.goto("/")
        for (const { name, url } of links) {
            await getMenuButton(page).click()
            await expectMenuOpen(page)
            await getLink(page, name).click()
            await expect(page).toHaveURL(url)
            await expectMenuClosed(page)
        }
    })

    test("links can be reached by keyboard only while open", async ({
        browserName,
        page,
    }) => {
        // Safari's default is for Tab to skip links and Option+Tab to include them
        const tabKey = browserName === "webkit" ? "Alt+Tab" : "Tab"
        const expectTabSkipsMenu = async () => {
            await getMenuButton(page).focus()
            await page.keyboard.press(tabKey)
            await expect(page.locator("main a").first()).toBeFocused()
        }
        const toggleMenu = async () => {
            await getMenuButton(page).focus()
            await page.keyboard.press("Enter")
        }

        await page.goto("/")
        // Unlike click(), focus() doesn't wait for the button to be enabled
        await expect(getMenuButton(page)).toBeEnabled()
        await expectMenuClosed(page)
        await expectTabSkipsMenu()

        await toggleMenu()
        await expectMenuOpen(page)
        for (const href of [
            "/",
            "/photography",
            "/photography/collections",
            "https://www.instagram.com/lingene/",
        ]) {
            await page.keyboard.press(tabKey)
            await expect(
                getMenu(page).locator(`a[href="${href}"]`)
            ).toBeFocused()
        }

        await toggleMenu()
        await expectMenuClosed(page)
        await expectTabSkipsMenu()
    })
})

test("previous and next links go through every collection", async ({
    page,
}) => {
    const oldest = collections.length - 1
    await page.goto(collections[0].path)
    await expect(page.locator("a[rel=next]")).toHaveCount(0)

    for (let i = 1; i <= oldest; i++) {
        await getLink(page, `← ${collections[i].title}`).click()
        await expectCollectionTitle(page, collections[i])
    }
    await expect(page.locator("a[rel=prev]")).toHaveCount(0)

    for (let i = oldest - 1; i >= 0; i--) {
        await getLink(page, `${collections[i].title} →`).click()
        await expectCollectionTitle(page, collections[i])
    }
})

test.describe("between galleries", { tag: ["@webkit", "@firefox"] }, () => {
    test("photos don't flash when going back and forward", async ({ page }) => {
        const [newer, older] = collections
        const expectGallery = async (collection) => {
            await expectCollectionTitle(page, collection)
            await expect(getPhotoImages(page)).toHaveCount(
                collection.photos.length
            )
        }

        await openGallery(page, newer.path, newer.photos.length)
        await getLink(page, `← ${older.title}`).click()
        await expectGallery(older)

        // Both galleries have been shown now, so there should be photos in every
        // frame from here on
        await page.evaluate(() => {
            window.frameCounts = { total: 0, empty: 0 }
            const checkFrame = () => {
                window.frameCounts.total++
                if (
                    !document.querySelector("#pswp-gallery [data-main-image]")
                ) {
                    window.frameCounts.empty++
                }
                requestAnimationFrame(checkFrame)
            }
            requestAnimationFrame(checkFrame)
        })
        for (let i = 0; i < 3; i++) {
            await page.goBack()
            await expectGallery(newer)
            await page.goForward()
            await expectGallery(older)
        }

        const { total, empty } = await page.evaluate(() => window.frameCounts)
        expect(total, "frames checked").toBeGreaterThan(0)
        expect(empty, "frames without photos").toBe(0)
    })
})

test("page title, description and share tags change with the page", async ({
    page,
}) => {
    // Compares all tags with the page's built HTML (checked in
    // share-tags.spec.js), so tags that weren't removed from the previous page
    // also fail the test
    const expectTagsOf = async (title) => {
        await expect(page).toHaveTitle(title)
        await expect(page.locator("html")).toHaveAttribute("lang", "en")

        const { current, built } = await page.evaluate(async () => {
            const getTags = (doc) =>
                [...doc.head.querySelectorAll("title, meta[content]")]
                    .map((tag) => {
                        const name =
                            tag.getAttribute("name") ||
                            tag.getAttribute("property") ||
                            tag.localName
                        return `${name}: ${tag.content || tag.textContent}`
                    })
                    .sort()
            const response = await fetch(window.location.href)
            const html = await response.text()
            return {
                current: getTags(document),
                built: getTags(
                    new DOMParser().parseFromString(html, "text/html")
                ),
            }
        })
        expect(current).toEqual(built)
    }

    await page.goto("/")
    await expectTagsOf("Lingene Yang")
    // Checks that links don't fully reload the page, so the tags must update
    // themselves
    await page.evaluate(() => (window.isSameLoad = true))

    await getLink(page, "Photography").click()
    await expectTagsOf("Photography Gallery | Lingene Yang")

    await getLink(page, "Photography").hover()
    await getLink(page, "Collections").click()
    await expectTagsOf("Photography Collections | Lingene Yang")

    await page.getByRole("heading", { name: nostalgia.title }).click()
    await expectTagsOf("Nostalgia | Lingene Yang")

    await getLink(page, "About").click()
    await expectTagsOf("Lingene Yang")
    expect(await page.evaluate(() => window.isSameLoad)).toBe(true)
})

test("filters show the matching photos", async ({ page }) => {
    await openGallery(page, "/photography", photographyPhotos.length)

    for (const filter of ["environment", "portrait", "landscape"]) {
        const matching = photographyPhotos.filter(({ type }) => type === filter)
        await page.getByRole("button", { name: filter }).click()
        await expect(getPhotos(page)).toHaveCount(matching.length)
        await expect(getPhotos(page).first()).toHaveAccessibleName(
            matching[0].alt
        )
    }

    await page.getByRole("button", { name: "all" }).click()
    await expect(getPhotos(page)).toHaveCount(photographyPhotos.length)
})

test("no internal link is broken", async ({ page }) => {
    // Start at the home page and follow every link found along the way
    const found = [{ path: "/", linkedFrom: "nowhere" }]
    for (const { path, linkedFrom } of found) {
        const response = await page.goto(path)
        expect
            .soft(response.status(), `${path}, linked from ${linkedFrom}`)
            .toBe(200)

        const linkedPaths = await page
            .locator("a[href^='/']:not(#pswp-gallery a)")
            .evaluateAll((links) =>
                links.map((link) => link.pathname.replace(/(.)\/$/, "$1"))
            )
        linkedPaths.forEach((linkedPath) => {
            if (!found.some((link) => link.path === linkedPath)) {
                found.push({ path: linkedPath, linkedFrom: path })
            }
        })
    }

    expect(found.map(({ path }) => path)).toEqual(
        expect.arrayContaining(collections.map(({ path }) => path))
    )
})

test("unknown URLs show the not found page", async ({ page }) => {
    const response = await page.goto("/this-page-does-not-exist")
    expect(response.status()).toBe(404)
    await expectHeading(page, "Not Found")

    await getLink(page, "here").click()
    await expect(page).toHaveURL("/")
    await expectHeading(page, "Lingene")
})
