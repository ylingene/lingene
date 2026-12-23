import { test, expect } from "@playwright/test"
import {
    MOBILE,
    blockPhotoDownloads,
    collections,
    getPhotos,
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

    test.describe("tapped before the page's scripts have loaded", () => {
        // Holds the scripts back until the returned function is called
        const openHomeWithoutScripts = async (page) => {
            let loadScripts
            const canLoad = new Promise((resolve) => (loadScripts = resolve))
            await page.route(/\.js$/, async (route) => {
                await canLoad
                await route.continue()
            })
            await page.goto("/", { waitUntil: "commit" })
            return loadScripts
        }
        // Gatsby adds this mark once React has taken over the page
        const waitForReact = (page) =>
            page.waitForFunction(
                () =>
                    performance.getEntriesByName("onInitialClientRender").length
            )

        test("opens once they have", async ({ page }) => {
            const loadScripts = await openHomeWithoutScripts(page)
            await getMenuButton(page).click()
            await expectMenuClosed(page)

            loadScripts()
            await expectMenuOpen(page)

            await getMenuButton(page).click()
            await expectMenuClosed(page)
        })

        test("stays closed if the button was scrolled past", async ({
            page,
        }) => {
            const loadScripts = await openHomeWithoutScripts(page)
            await getMenuButton(page).click()
            await page.mouse.wheel(0, 300)
            await expect
                .poll(() => getScrollPosition(page))
                .toBeGreaterThan(100)

            loadScripts()
            await waitForReact(page)
            await expectMenuClosed(page)
        })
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
