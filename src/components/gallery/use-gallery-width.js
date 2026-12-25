import { useLayoutEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"

// Only a starting value, so that a gallery has its full height on the first render
// and the scroll position can be restored
let lastWidth = null

// The photo in the middle of the screen, and how far down the photo the middle is
const getPlace = (gallery) => {
    const middle = window.innerHeight / 2
    const photo = [...gallery.querySelectorAll("a")].find(
        (link) => link.getBoundingClientRect().bottom >= middle
    )
    if (!photo || window.scrollY <= 0) return null
    const { top, height } = photo.getBoundingClientRect()
    return {
        photo,
        fraction: (middle - top) / height,
        scrollY: window.scrollY,
    }
}

const restorePlace = (place) => {
    const { top, height } = place.photo.getBoundingClientRect()
    window.scrollBy(0, top + place.fraction * height - window.innerHeight / 2)
    place.scrollY = window.scrollY
}

/**
 * Hook that tracks the gallery's width, and keeps the photo in the middle of the
 * screen there when the width changes.
 * @returns {Array} ref for the gallery's container, and its width in pixels (null
 * until first measured)
 */
export const useGalleryWidth = () => {
    const ref = useRef(null)
    const placeRef = useRef(null)
    const [width, setWidth] = useState(lastWidth)

    // Measures before the browser paints. The observer's first report is too late.
    useLayoutEffect(() => {
        const gallery = ref.current
        const getWidth = () => Math.round(gallery.getBoundingClientRect().width)
        lastWidth = getWidth()
        setWidth(lastWidth)

        const update = () => {
            const newWidth = getWidth()
            if (newWidth === lastWidth) return
            lastWidth = newWidth
            setWidth(newWidth)
        }

        // Otherwise React can draw the new rows a frame late
        const onResize = () => flushSync(update)

        // Only changes the place when the user scrolls, not for the scroll that
        // restorePlace causes, so that turning back returns to the same photo
        const onScroll = () => {
            const place = placeRef.current
            if (place && Math.abs(window.scrollY - place.scrollY) < 2) return
            placeRef.current = getPlace(gallery)
        }

        window.addEventListener("resize", onResize)
        window.addEventListener("scroll", onScroll)
        // Catches changes without a resize, such as a scrollbar appearing
        const observer = new ResizeObserver(update)
        observer.observe(gallery)
        return () => {
            window.removeEventListener("resize", onResize)
            window.removeEventListener("scroll", onScroll)
            observer.disconnect()
        }
    }, [])

    useLayoutEffect(() => {
        // Filtering can remove the photo
        if (placeRef.current?.photo.isConnected) restorePlace(placeRef.current)
    }, [width])

    return [ref, width]
}
