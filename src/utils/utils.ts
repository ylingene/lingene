import { useCallback, useSyncExternalStore } from "react"
import {
    COLLECTIONS,
    ERROR,
    HOME,
    HOME_PATH,
    ILLUSTRATIONS,
    PHOTOGRAPHY,
} from "./defs"
import type { LocationProps } from "../types/location"
import type { Photo, PhotoImage, ShareImage } from "../types/photo"

export const getPage = (location: LocationProps["location"]) => {
    const path = location.pathname
    if (path.indexOf(COLLECTIONS) !== -1) {
        return COLLECTIONS
    } else if (path.indexOf(PHOTOGRAPHY) !== -1) {
        return PHOTOGRAPHY
    } else if (path.indexOf(ILLUSTRATIONS) !== -1) {
        return ILLUSTRATIONS
    } else if (path === HOME_PATH) {
        return HOME
    } else {
        return ERROR
    }
}

/**
 * Hook that tracks whether a CSS media query matches, so breakpoints in code
 * line up exactly with the breakpoints used in the stylesheets.
 *
 * Media queries are evaluated against the layout viewport, so unlike
 * window.innerWidth they don't change during mobile pinch-zoom (iOS WebKit
 * reports the zoomed visual viewport in innerWidth). The listener also only
 * fires when the query flips, not on every resize event.
 *
 * @param query - media query, e.g. "(max-width: 400px)"
 * @returns whether the query matches; null during Gatsby SSR and
 * hydration
 */
export const useMediaQuery = (query: string): boolean | null => {
    const subscribe = useCallback(
        (onChange: () => void) => {
            const mediaQueryList = window.matchMedia(query)
            mediaQueryList.addEventListener("change", onChange)
            return () => mediaQueryList.removeEventListener("change", onChange)
        },
        [query]
    )
    return useSyncExternalStore(
        subscribe,
        () => window.matchMedia(query).matches,
        () => null
    )
}

const SHARE_IMAGE_WIDTH = 1200

/**
 * Gets the file to show when a page is shared on social media. Uses the 1200px wide
 * file to stay under the 600kb limit for platforms like WhatsApp. Photos narrower than
 * that use their full size.
 *
 * @param image - image queried with ImageFragment
 * @param alt - alt text for the image
 * @returns object containing src, height, width, and alt attributes
 */
export const getShareImage = (
    { childImageSharp }: Pick<PhotoImage, "childImageSharp">,
    alt: string
): ShareImage => {
    const { height, images, width } = childImageSharp.gatsbyImageData
    // e.g. "/small.jpg 640w,\n/large.jpg 1200w"
    const file = images.fallback.srcSet
        ?.split(",")
        .map((entry) => entry.trim().split(" "))
        .find(([, size]) => size === `${SHARE_IMAGE_WIDTH}w`)
    const shareWidth = file ? SHARE_IMAGE_WIDTH : width
    return {
        src: file ? file[0] : images.fallback.src,
        // Gatsby's sizes can be fractions, but the file's are whole pixels
        height: Math.round((shareWidth / width) * height),
        width: Math.round(shareWidth),
        alt,
    }
}

/**
 * Gets the first image's image data in the list of images that is a horizontal image.
 * This image will be used for the metadata image tags when sharing on social media,
 * which generally displays in a horizontal format.
 *
 * @param images - list of objects that contain info about
 * each images' image src, height, width, and alt. Used for metadata images
 * @returns object containing src, height, width, and alt attributes
 */
export const getMetaImage = (images: Photo[]) => {
    const firstHorizontalImage = images.find(({ image }) => {
        const { height, width } = image.childImageSharp.gatsbyImageData
        return width > height
    })
    return (
        firstHorizontalImage &&
        getShareImage(firstHorizontalImage.image, firstHorizontalImage.alt)
    )
}
