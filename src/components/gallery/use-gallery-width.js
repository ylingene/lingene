import { useLayoutEffect, useRef, useState } from "react"

// Only a starting value, so that a gallery has its full height on the first render
// and the scroll position can be restored
let lastWidth = null

/**
 * Hook that tracks the gallery's width.
 * @returns {Array} ref for the gallery's container, and its width in pixels (null
 * until first measured)
 */
export const useGalleryWidth = () => {
    const ref = useRef(null)
    const [width, setWidth] = useState(lastWidth)

    // Measures before the browser paints. The observer's first report is too late.
    useLayoutEffect(() => {
        const element = ref.current
        const measure = () => {
            lastWidth = Math.round(element.getBoundingClientRect().width)
            setWidth(lastWidth)
        }
        measure()

        const observer = new ResizeObserver(measure)
        observer.observe(element)
        return () => observer.disconnect()
    }, [])

    return [ref, width]
}
