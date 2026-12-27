import fs from "fs"
import path from "path"
import { expect } from "@playwright/test"
import type { ConsoleMessage, Page } from "@playwright/test"
import yaml from "js-yaml"

export const ROOT = path.join(__dirname, "..")
export const PUBLIC_DIR = path.join(ROOT, "public")
const COLLECTIONS_DIR = path.join(ROOT, "content/collections")
const PAGES_DIR = path.join(ROOT, "src/pages")

/** One photo in a gallery */
export type Photo = {
    alt: string
    /** Used for filtering. Missing in galleries that don't set it. */
    type?: string
    fileName: string
}

/** A page with a gallery */
export type Gallery = { title: string; path: string; photos: Photo[] }

export type Collection = Gallery & { date: string }

/** One photo in a gallery yaml file. `image` is its path. */
type YamlPhoto = { alt: string; type?: string; image: string }

/** The top of a collection's index.md. `photos` is the path of its gallery. */
type CollectionFrontmatter = { date: string; title: string; photos: string }

const readFile = (...paths: string[]) =>
    fs.readFileSync(path.join(...paths), "utf8")

/**
 * Expected values, read from the site's source so the tests keep up with it
 */

const variables = readFile(ROOT, "src/styles/_variables.scss")
const getBreakpoint = (name: string) =>
    Number(variables.match(new RegExp(`\\$${name}: (\\d+);`))![1])

export const breakpoints = {
    mobileSmall: getBreakpoint("mobile-small"),
    mobileMedium: getBreakpoint("mobile-medium"),
    mobileLarge: getBreakpoint("mobile-large"),
    desktop: getBreakpoint("desktop"),
}

// Returns the alt, type and file name of each photo in a gallery yaml file
const readGallery = (...paths: string[]): Photo[] =>
    (yaml.load(readFile(...paths)) as YamlPhoto[]).map(
        ({ alt, image, type }) => ({
            alt,
            type,
            fileName: path.basename(image),
        })
    )

export const photographyPhotos = readGallery(
    ROOT,
    "content/galleries/photography.yaml"
)

// Every collection, newest first (the order the site links them in)
export const collections: Collection[] = fs
    .readdirSync(COLLECTIONS_DIR)
    .map((slug) => {
        const markdown = readFile(COLLECTIONS_DIR, slug, "index.md")
        const { date, photos, title } = yaml.load(
            markdown.split("---")[1]
        ) as CollectionFrontmatter
        return {
            date,
            title,
            path: `/photography/collections/${slug}`,
            photos: readGallery(COLLECTIONS_DIR, slug, photos),
        }
    })
    .sort((a, b) => b.date.localeCompare(a.date))

export const nostalgia = collections.find(({ title }) => title === "Nostalgia")!

// Every page on the site, e.g. src/pages/photography/index.js -> /photography
export const pagePaths = (
    fs.readdirSync(PAGES_DIR, { recursive: true }) as string[]
)
    .filter((file) => file.endsWith(".js"))
    .map((file) => `/${file.replace(/(\/?index)?\.js$/, "")}`)
    .concat(collections.map((collection) => collection.path))

/**
 * Page helpers
 */

export const DESKTOP = { width: 1440, height: 900 }
export const MOBILE = { width: 390, height: 844 }

// Each photo in the gallery is a link that opens the lightbox
export const getPhotos = (page: Page) => page.locator("#pswp-gallery > a")

// The photo itself. Gatsby also puts an empty placeholder <img> in each link.
export const getPhotoImages = (page: Page) =>
    getPhotos(page).locator("img[data-main-image]")

// Photos aren't in the built HTML. Their links appear once the page has measured
// the gallery's width, and Gatsby adds the images to the links after that.
export const openGallery = async (
    page: Page,
    url: string,
    photoCount: number
) => {
    await page.goto(url)
    await expect(getPhotoImages(page)).toHaveCount(photoCount)
}

// Speeds up tests that don't look at the photos. The layout doesn't depend on
// the photo files because their sizes are part of the page.
export const blockPhotoDownloads = (page: Page) =>
    page.route(/\.jpg$/, (route) => route.abort())

export const getLightbox = (page: Page) => page.getByRole("dialog")

/**
 * Collects errors from the moment it's called. To check only the lightbox, call
 * it right before opening it, so errors from loading the page aren't included.
 *
 * Use ignorePhotoDownloads with blockPhotoDownloads, because browsers can log an
 * error for each blocked photo.
 */
export const collectErrors = (
    page: Page,
    { ignorePhotoDownloads = false } = {}
) => {
    const isPhotoDownload = (message: ConsoleMessage) =>
        message.text().startsWith("Failed to load resource") &&
        message.location().url.endsWith(".jpg")

    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
        if (message.type() !== "error") return
        if (ignorePhotoDownloads && isPhotoDownload(message)) return
        errors.push(message.text())
    })
    return errors
}

// The slides on either side are hidden from screen readers, so the only image
// with a role is the one being shown
export const expectPhotoShown = async (
    page: Page,
    { alt, fileName }: Photo
) => {
    const photo = getLightbox(page).getByRole("img")
    await expect(photo).toHaveAccessibleName(alt)
    await expect
        .poll(() =>
            photo.evaluate((img: HTMLImageElement) =>
                img.naturalWidth ? img.currentSrc.split("/").pop() : "loading"
            )
        )
        .toBe(fileName)
    // Allows for a fraction of a pixel of rounding
    await expect(photo).toBeInViewport({ ratio: 0.99 })
}
