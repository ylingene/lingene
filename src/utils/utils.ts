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
import type { Photo } from "../types/photo"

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
    if (!firstHorizontalImage) return undefined

    const { alt, image } = firstHorizontalImage
    const {
        height,
        images: files,
        width,
    } = image.childImageSharp.gatsbyImageData
    return {
        src: files.fallback.src,
        // Gatsby's sizes can be fractions, but the file's are whole pixels
        height: Math.round(height),
        width: Math.round(width),
        alt,
    }
}
