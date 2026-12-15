import { useState, useEffect } from "react"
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
 * @param {string} query - media query, e.g. "(max-width: 400px)"
 * @returns {boolean|null} whether the query matches; null until mounted since
 * window is not defined during Gatsby SSR
 */
export const useMediaQuery = (query) => {
    const [matches, setMatches] = useState(null)

    useEffect(() => {
        const mediaQueryList = window.matchMedia(query)
        setMatches(mediaQueryList.matches)

        const handleChange = (e) => setMatches(e.matches)

        // Safari < 14 only supports the deprecated addListener/removeListener
        if (mediaQueryList.addEventListener) {
            mediaQueryList.addEventListener("change", handleChange)
            return () =>
                mediaQueryList.removeEventListener("change", handleChange)
        }
        mediaQueryList.addListener(handleChange)
        return () => mediaQueryList.removeListener(handleChange)
    }, [query])

    return matches
}
