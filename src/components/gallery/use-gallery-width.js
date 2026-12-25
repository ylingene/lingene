import { useLayoutEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"

// How long a browser can keep moving the page after a phone is rotated
const ROTATION_MS = 500

// Only a starting value, so that a gallery has its full height on the first render
// and the scroll position can be restored
let lastSize = { width: null, isMobileSmall: null }

// The photo in the middle of the screen, and how far down the photo the middle is
const getPlace = (gallery) => {
    const middle = window.innerHeight / 2
    const photo = [...gallery.querySelectorAll("a")].find(
        (link) => link.getBoundingClientRect().bottom >= middle
    )
    if (!photo || window.scrollY <= 0) return null
    const { top, height } = photo.getBoundingClientRect()
    return { photo, fraction: (middle - top) / height }
}

const restorePlace = (place) => {
    if (!place?.photo.isConnected) return // Filtering can remove the photo
    const { top, height } = place.photo.getBoundingClientRect()
    const middle = window.scrollY + top + place.fraction * height
    // Not scrollBy, which Firefox on iPhones sometimes seemed to apply twice
    window.scrollTo(0, middle - window.innerHeight / 2)
}

/**
 * Hook that tracks the gallery's width and breakpoint, and keeps the photo in the
 * middle of the screen there when they change. They're read together, because the
 * browser can report them at different times.
 * @param {string} mobileSmallQuery - media query for the small mobile breakpoint
 * @returns {Array} ref for the gallery's container, its width in pixels, and whether
 * the query matches (both null until first measured)
 */
export const useGallerySize = (mobileSmallQuery) => {
    const ref = useRef(null)
    const [size, setSize] = useState(lastSize)

    // Measures before the browser paints. The observer's first report is too late.
    useLayoutEffect(() => {
        const gallery = ref.current
        const measure = () => ({
            width: Math.round(gallery.getBoundingClientRect().width),
            isMobileSmall: window.matchMedia(mobileSmallQuery).matches,
        })
        lastSize = measure()
        setSize(lastSize)

        let place = null
        let resizedAt = -Infinity
        const isRotating = () => performance.now() - resizedAt < ROTATION_MS

        const onResize = () => {
            const newSize = measure()
            if (
                newSize.width !== lastSize.width ||
                newSize.isMobileSmall !== lastSize.isMobileSmall
            ) {
                resizedAt = performance.now()
                lastSize = newSize
                // Otherwise React can draw the new rows a frame late
                flushSync(() => setSize(newSize))
            }
            // Also when only the height changes, as the browser's toolbars move
            if (isRotating()) restorePlace(place)
        }

        // Ignores scrolling by the browser and restorePlace, so that turning back
        // returns to the same photo
        const onScroll = () => {
            if (isRotating() || measure().width !== lastSize.width) return
            place = getPlace(gallery)
        }

        window.addEventListener("resize", onResize)
        window.addEventListener("scroll", onScroll)
        // Runs before the browser paints, even if the resize event comes later
        const observer = new ResizeObserver(onResize)
        observer.observe(gallery.firstElementChild)
        return () => {
            window.removeEventListener("resize", onResize)
            window.removeEventListener("scroll", onScroll)
            observer.disconnect()
        }
    }, [mobileSmallQuery])

    return [ref, size.width, size.isMobileSmall]
}
