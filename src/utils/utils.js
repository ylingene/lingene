import { useState, useLayoutEffect } from "react"
import {
    COLLECTIONS,
    ERROR,
    HOME,
    HOME_PATH,
    ILLUSTRATIONS,
    PHOTOGRAPHY,
} from "./defs"

export const getPage = (location) => {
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
 * Uses a layout effect so that the first result is ready before the browser
 * paints.
 *
 * @param {string} query - media query, e.g. "(max-width: 400px)"
 * @returns {boolean|null} whether the query matches; null until mounted since
 * window is not defined during Gatsby SSR
 */
export const useMediaQuery = (query) => {
    const [matches, setMatches] = useState(null)

    useLayoutEffect(() => {
        const mediaQueryList = window.matchMedia(query)
        setMatches(mediaQueryList.matches)

        const handleChange = (e) => setMatches(e.matches)
        mediaQueryList.addEventListener("change", handleChange)
        return () => mediaQueryList.removeEventListener("change", handleChange)
    }, [query])

    return matches
}

/**
 * Gets the first image's image data in the list of images that is a horizontal image.
 * This image will be used for the metadata image tags when sharing on social media,
 * which generally displays in a horizontal format.
 *
 * @param {List[object]} images - list of objects that contain info about
 * each images' image src, height, and width. Used for metadata images
 * @returns object containing src, height, and width attributes
 */
export const getMetaImage = (images) => {
    const firstHorizontalImage = images.find(({ image }) => {
        const { height, width } = image.childImageSharp.original
        return width > height
    })
    return (
        firstHorizontalImage &&
        firstHorizontalImage.image.childImageSharp.original
    )
}
