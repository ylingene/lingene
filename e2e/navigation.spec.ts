import fs from "fs"
import path from "path"
import { test, expect } from "@playwright/test"
import type { Locator, Page } from "@playwright/test"
import {
    MOBILE,
    PUBLIC_DIR,
    blockPhotoDownloads,
    collections,
    getPhotoImages,
    getPhotos,
    nostalgia,
    openGallery,
    pagePaths,
    photographyPhotos,
} from "./helpers"
import type { Collection } from "./helpers"

// What the tests record inside the page
declare global {
    interface Window {
        frameCounts: { total: number; empty: number }
        /** Every scroll position each gallery is shown at, by title */
        scrollPositions: Record<string, number[]>
        photoWidths: Set<number>
        isSameLoad: boolean
    }
}

const getLink = (page: Page, name: string) =>
    page.getByRole("link", { name, exact: true })

const expectHeading = (page: Page, name: string) =>
    expect(page.getByRole("heading", { name, exact: true })).toBeVisible()

// A collection's location is also a heading and can match its title (Taiwan)
const expectCollectionTitle = (page: Page, { title }: Collection) =>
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

    const getMenuButton = (page: Page) =>
        page.getByRole("button", { name: "Menu" })
    const getScrollPosition = (page: Page) =>
        page.evaluate(() => window.scrollY)

    // The closed menu is hidden, so it can't be found by role
    const getMenu = (page: Page) => page.locator("#mobile-menu")

    const expectMenuOpen = async (page: Page) => {
        await expect(getMenuButton(page)).toHaveAttribute(
            "aria-expanded",
            "true"
        )
        await expect(getMenu(page)).toHaveCSS("opacity", "1")
        await expect(getMenu(page)).toHaveCSS("visibility", "visible")
        await expect(page.locator("body")).toHaveCSS("overflow-y", "hidden")
    }
    const expectMenuClosed = async (page: Page) => {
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
    const expectGallery = async (page: Page, collection: Collection) => {
        await expectCollectionTitle(page, collection)
        await expect(getPhotoImages(page)).toHaveCount(collection.photos.length)
    }

    // Gatsby saves the scroll position a frame after scrolling
    const waitForFrames = (page: Page) =>
        page.evaluate(async () => {
            const nextFrame = () => new Promise(requestAnimationFrame)
            await nextFrame()
            await nextFrame()
        })

    const scrollTo = async (page: Page, position: number) => {
        await page.evaluate((y) => window.scrollTo(0, y), position)
        await waitForFrames(page)
    }

    const expectScrollPosition = (page: Page, position: number) =>
        expect
            .poll(() => page.evaluate(() => Math.round(window.scrollY)))
            .toBe(position)

    // Playwright's click() would scroll to the link first
    const clickWithoutScrolling = (link: Locator) =>
        link.evaluate((el: HTMLElement) => el.click())

    test("photos don't flash when going back and forward", async ({ page }) => {
        const [newer, older] = collections

        await openGallery(page, newer.path, newer.photos.length)
        await getLink(page, `← ${older.title}`).click()
        await expectGallery(page, older)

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
            await expectGallery(page, newer)
            await page.goForward()
            await expectGallery(page, older)
        }

        const { total, empty } = await page.evaluate(() => window.frameCounts)
        expect(total, "frames checked").toBeGreaterThan(0)
        expect(empty, "frames without photos").toBe(0)
    })

    test("scroll position is kept when going back and forward between two galleries", async ({
        page,
    }) => {
        const [newer, older] = collections

        await openGallery(page, newer.path, newer.photos.length)
        await scrollTo(page, 1500)
        await clickWithoutScrolling(getLink(page, `← ${older.title}`))
        await expectGallery(page, older)
        await expectScrollPosition(page, 0)
        await scrollTo(page, 900)

        // Every scroll position each gallery is shown at, to catch brief jumps
        await page.evaluate(() => {
            window.scrollPositions = {}
            const checkFrame = () => {
                const title = document.querySelector("h1")?.textContent
                const position = Math.round(window.scrollY)
                // Without a title the key is "undefined", which fails the check below
                const positions = (window.scrollPositions[title!] ??= [])
                if (!positions.includes(position)) positions.push(position)
                requestAnimationFrame(checkFrame)
            }
            requestAnimationFrame(checkFrame)
        })

        // Twice, in case one gallery's position is saved for the other
        for (let i = 0; i < 2; i++) {
            await page.goBack()
            await expectGallery(page, newer)
            await expectScrollPosition(page, 1500)
            await page.goForward()
            await expectGallery(page, older)
            await expectScrollPosition(page, 900)
        }

        await waitForFrames(page)
        const positions = await page.evaluate(() => window.scrollPositions)
        expect(positions, "scroll positions").toEqual({
            [newer.title]: [1500],
            [older.title]: [900],
        })
    })

    test("scroll position is kept between a gallery and the collections page", async ({
        page,
    }) => {
        const [collection] = collections

        await openGallery(page, collection.path, collection.photos.length)
        await scrollTo(page, 1500)
        // In a closed menu, so it can't be found by role
        await clickWithoutScrolling(
            page.locator("nav a", { hasText: "Collections" }).first()
        )
        await expectHeading(page, "Collections")
        await expectScrollPosition(page, 0)
        await scrollTo(page, 600)

        for (let i = 0; i < 2; i++) {
            await page.goBack()
            await expectGallery(page, collection)
            await expectScrollPosition(page, 1500)
            await page.goForward()
            await expectHeading(page, "Collections")
            await expectScrollPosition(page, 600)
        }
    })

    test("photos fit right away when going back after a resize", async ({
        page,
    }) => {
        const [collection] = collections
        await openGallery(page, collection.path, collection.photos.length)
        const getPhotoWidth = () =>
            getPhotos(page)
                .first()
                .evaluate((link) =>
                    Math.round(link.getBoundingClientRect().width)
                )
        const oldWidth = await getPhotoWidth()

        // Resize while no gallery is open to measure it
        await getLink(page, "About").click()
        await expect(page).toHaveURL("/")
        await page.setViewportSize({ width: 1000, height: 900 })

        await page.evaluate(() => {
            window.photoWidths = new Set()
            const checkFrame = () => {
                const photo = document.querySelector("#pswp-gallery > a")
                if (photo) {
                    const { width } = photo.getBoundingClientRect()
                    window.photoWidths.add(Math.round(width))
                }
                requestAnimationFrame(checkFrame)
            }
            requestAnimationFrame(checkFrame)
        })
        await page.goBack()
        await expectGallery(page, collection)
        await waitForFrames(page)

        const widths = await page.evaluate(() => [...window.photoWidths])

        // A reload lays out the gallery without a remembered width
        await page.reload()
        await expectGallery(page, collection)
        const correctWidth = await getPhotoWidth()
        expect(correctWidth).not.toBe(oldWidth)
        expect(widths, "widths of the first photo").toEqual([correctWidth])
    })
})

test("page title, description and share tags change with the page", async ({
    page,
}) => {
    // Compares all tags with the page's built HTML (checked in
    // share-tags.spec.ts), so tags that weren't removed from the previous page
    // also fail the test
    const expectTagsOf = async (title: string) => {
        await expect(page).toHaveTitle(title)
        await expect(page.locator("html")).toHaveAttribute("lang", "en")

        const { current, built } = await page.evaluate(async () => {
            // Each kind of tag only has some of these
            type Tag = HTMLElement & {
                content?: string
                href?: string
                rel?: string
            }
            const getTags = (doc: Document) =>
                [
                    ...doc.head.querySelectorAll<Tag>(
                        "title, meta[content], link[rel=canonical]"
                    ),
                ]
                    .map((tag) => {
                        const name =
                            tag.getAttribute("name") ||
                            tag.getAttribute("property") ||
                            tag.rel ||
                            tag.localName
                        return `${name}: ${tag.content || tag.href || tag.textContent}`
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
        const link = `${path}, linked from ${linkedFrom}`
        expect.soft(response!.status(), link).toBe(200)
        expect.soft(new URL(response!.url()).pathname, link).toBe(path)

        const linkedPaths = await page
            .locator("a[href^='/']:not(#pswp-gallery a)")
            .evaluateAll((links: HTMLAnchorElement[]) =>
                links.map((link) => link.pathname)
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

test("every page except home and 404 has a .html copy, so GitHub Pages doesn't add a slash to its URL", () => {
    const copiedPages = pagePaths.filter((pagePath) => {
        const folder = path.join(PUBLIC_DIR, pagePath)
        const copy = `${folder}.html`
        return (
            fs.existsSync(copy) &&
            fs
                .readFileSync(copy)
                .equals(fs.readFileSync(path.join(folder, "index.html")))
        )
    })
    expect(copiedPages).toEqual(
        pagePaths.filter((pagePath) => !["/", "/404"].includes(pagePath))
    )
})

test("unknown URLs show the not found page", async ({ page }) => {
    const response = await page.goto("/this-page-does-not-exist")
    expect(response!.status()).toBe(404)
    await expectHeading(page, "Not Found")

    await getLink(page, "here").click()
    await expect(page).toHaveURL("/")
    await expectHeading(page, "Lingene")
})
