import fs from "fs"
import path from "path"
import { test, expect } from "@playwright/test"
import gatsbyConfig from "../gatsby-config"
import {
    PUBLIC_DIR,
    blockPhotoDownloads,
    collections,
    getPhotoImages,
    nostalgia,
    openGallery,
    pagePaths,
    photographyPhotos,
} from "./helpers"

const { siteMetadata } = gatsbyConfig

const PAGES_NOT_LISTED = ["/404", "/illustrations"]

const getFile = (url: string) => {
    expect(url).toMatch(new RegExp(`^${siteMetadata.siteUrl}/`))
    return path.join(PUBLIC_DIR, decodeURI(new URL(url).pathname))
}

const matchAll = (text: string, regex: RegExp) =>
    [...text.matchAll(regex)].map(([, match]) => match)

const readSitemap = () => {
    const robots = fs.readFileSync(path.join(PUBLIC_DIR, "robots.txt"), "utf8")
    const indexUrls = matchAll(robots, /^Sitemap: (.+)$/gm)
    expect(indexUrls, "sitemaps in robots.txt").toHaveLength(1)

    const index = fs.readFileSync(getFile(indexUrls[0]), "utf8")
    return matchAll(index, /<loc>(.+?)<\/loc>/g)
        .map((url) => fs.readFileSync(getFile(url), "utf8"))
        .flatMap((sitemap) => matchAll(sitemap, /<url>(.+?)<\/url>/gs))
        .map((entry) => ({
            url: matchAll(entry, /<loc>(.+?)<\/loc>/g)[0],
            photoUrls: matchAll(entry, /<image:loc>(.+?)<\/image:loc>/g),
        }))
}

test.describe("sitemap", () => {
    test("lists every page", () => {
        const expectedUrls = pagePaths
            .filter((pagePath) => !PAGES_NOT_LISTED.includes(pagePath))
            .map((pagePath) => `${siteMetadata.siteUrl}${pagePath}`)

        const urls = readSitemap().map(({ url }) => url)
        expect(urls.sort()).toEqual(expectedUrls.sort())
    })

    test("lists each gallery's photos in order", () => {
        const galleries = [
            { path: "/photography", photos: photographyPhotos },
            ...collections,
        ]
        const expectedPhotos = galleries.map((gallery) => [
            `${siteMetadata.siteUrl}${gallery.path}`,
            gallery.photos.map(({ fileName }) => fileName),
        ])

        const pagesWithPhotos = readSitemap().filter(
            ({ photoUrls }) => photoUrls.length > 0
        )
        const photos = pagesWithPhotos.map(({ url, photoUrls }) => [
            url,
            photoUrls.map((photoUrl) => path.basename(getFile(photoUrl))),
        ])
        expect(Object.fromEntries(photos)).toEqual(
            Object.fromEntries(expectedPhotos)
        )

        const missingFiles = pagesWithPhotos
            .flatMap(({ photoUrls }) => photoUrls.map(getFile))
            .filter((file) => !fs.existsSync(file))
        expect(missingFiles).toEqual([])
    })

    test("uses the same photo URLs as the page", async ({ page }) => {
        await blockPhotoDownloads(page)
        await openGallery(page, nostalgia.path, nostalgia.photos.length)
        const sources = await getPhotoImages(page).evaluateAll((images) =>
            images.map((image) => image.getAttribute("src"))
        )

        const { photoUrls } = readSitemap().find(({ url }) =>
            url.endsWith(nostalgia.path)
        )!
        expect(photoUrls).toEqual(
            sources.map((src) => `${siteMetadata.siteUrl}${src}`)
        )
    })
})
