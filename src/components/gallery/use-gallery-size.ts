import { useCallback, useLayoutEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"

// How long a rotation is treated as still happening. Until then:
// - Scroll events don't change the remembered photo, because browsers also move the
//   page themselves, which looks the same as the user scrolling.
// - The photo is put back in the middle whenever the screen's height changes.
const ROTATION_MS = 500

type GallerySize = { width: number | null; isMobileSmall: boolean | null }

// Only a starting value, so that a gallery has its full height on the first render
// and the scroll position can be restored
let lastSize: GallerySize = { width: null, isMobileSmall: null }

type Place = { photo: Element; fraction: number }

/**
 * Finds the user's place in the gallery: the photo in the middle of the screen, and
 * which part of it is there. A scroll position wouldn't work, because the same photo
 * is at a different height in each layout.
 *
 * Uses the first photo that ends below the middle of the screen, which is the first
 * photo in its row.
 * @param gallery - the gallery's container
 * @returns the photo's link, and how far down the photo the middle of the screen is
 * (0 is its top, 1 its bottom). Null at the top of the page, which should stay at the
 * top.
 */
const getPlace = (gallery: Element): Place | null => {
    const middle = window.innerHeight / 2
    const photo = [...gallery.querySelectorAll("a")].find(
        (link) => link.getBoundingClientRect().bottom >= middle
    )
    if (!photo || window.scrollY <= 0) return null
    const { top, height } = photo.getBoundingClientRect()
    return { photo, fraction: (middle - top) / height }
}

/**
 * Scrolls the page so that the same part of the same photo is in the middle of the
 * screen again. Call it after the photos have been laid out.
 * @param place - place from getPlace. Nothing happens without one, or if the photo is
 * no longer on the page.
 */
const restorePlace = (place: Place | null) => {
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
 * @param mobileSmallQuery - media query for the small mobile breakpoint
 * @returns containerRef for the gallery's container, its width in pixels and
 * isMobileSmall, whether the query matches (both null until first measured),
 * hasResized, whether either has changed since the gallery opened, and setIsCovered, to
 * call when something starts or stops covering the whole gallery
 */
export const useGallerySize = (mobileSmallQuery: string) => {
    const containerRef = useRef<HTMLDivElement>(null)
    const [size, setSize] = useState(lastSize)
    const [hasResized, setHasResized] = useState(false)
    const isCovered = useRef(false)
    const catchUp = useRef<() => void>(undefined)

    const setIsCovered = useCallback((newIsCovered: boolean) => {
        isCovered.current = newIsCovered
        if (!newIsCovered) catchUp.current?.()
    }, [])

    // Measures before the browser paints. The observer's first report is too late.
    useLayoutEffect(() => {
        const gallery = containerRef.current!
        const measure = () => ({
            width: Math.round(gallery.getBoundingClientRect().width),
            isMobileSmall: window.matchMedia(mobileSmallQuery).matches,
        })
        lastSize = measure()
        setSize(lastSize)

        let place: Place | null = null
        let resizedAt = -Infinity
        let hasMissedResize = false
        const isRotating = () => performance.now() - resizedAt < ROTATION_MS

        const onResize = () => {
            // Wait until the lightbox closes. A new layout often scrolls the page up to
            // find the user's place, and Firefox on iPhones then expands its top bar,
            // which shrinks the photo in the lightbox.
            if (isCovered.current) {
                hasMissedResize = true
                return
            }
            const newSize = measure()
            if (
                newSize.width !== lastSize.width ||
                newSize.isMobileSmall !== lastSize.isMobileSmall
            ) {
                resizedAt = performance.now()
                lastSize = newSize
                // Otherwise React can draw the new rows a frame late
                flushSync(() => {
                    setSize(newSize)
                    setHasResized(true)
                })
            }
            // Not only when the width changes. After a rotation, the browser's toolbars
            // can keep changing the screen's height, which moves its middle.
            if (isRotating()) restorePlace(place)
        }

        catchUp.current = () => {
            if (!hasMissedResize) return
            hasMissedResize = false
            onResize()
            // Rotating there and back leaves the same size, but can move the page
            restorePlace(place)
        }

        const onScroll = () => {
            // Only the user's scrolling changes the place, so that rotating back
            // returns to the same photo. These scrolls aren't the user's:
            // - After the new layout, by restorePlace or the browser
            if (isRotating()) return
            // - While the gallery is covered, by the browser
            if (hasMissedResize) return
            // - Before the new layout, by the browser. The width has already changed.
            if (measure().width !== lastSize.width) return
            place = getPlace(gallery)
        }

        window.addEventListener("resize", onResize)
        window.addEventListener("scroll", onScroll)
        // Runs before the browser paints, even if the resize event comes later
        const observer = new ResizeObserver(onResize)
        observer.observe(gallery.firstElementChild!)
        return () => {
            catchUp.current = undefined
            window.removeEventListener("resize", onResize)
            window.removeEventListener("scroll", onScroll)
            observer.disconnect()
        }
    }, [mobileSmallQuery])

    return { containerRef, ...size, hasResized, setIsCovered }
}
