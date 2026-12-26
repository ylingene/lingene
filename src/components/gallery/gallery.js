import { GatsbyImage, getImage, getSrc } from "gatsby-plugin-image"
import getJustifiedLayout from "justified-layout"
import React, { useEffect, useLayoutEffect, useMemo, useRef } from "react"
import PropTypes from "prop-types"
import initializeLightbox, {
    GALLERY_ID,
    HOVER_WARM_DELAY_MS,
    getLightboxData,
    warmImage,
} from "./lightbox"
import { useGallerySize } from "./use-gallery-size"
import { useMediaQuery } from "../../utils/utils"

import "photoswipe/style.css"
import "./photoswipe.scss"
import {
    galleryContainer,
    screen_desktop,
    screen_mobile_small,
} from "./style.scss"

const GALLERY_CONFIG = {
    boxSpacing: 5,
    containerPadding: 0,
    targetRowHeight: 400,
    targetRowHeightTolerance: 0.25,
}

// Breakpoint queries matching the stylesheet media queries (see _variables.scss)
const MOBILE_SMALL_QUERY = `(max-width: ${screen_mobile_small}px)`
const DESKTOP_QUERY = `(min-width: ${screen_desktop}px)`

const loadedPhotos = new Set()

/**
 * Returns mobile image sizes by using the galleryWidth as the image width
 * and scales down the corresponding height based on the image's aspect
 * ratio.
 * @param {int} galleryWidth - integer size of the parent gallery container
 * @param {*} imageDimensions - list of image dimensions, containing height and width
 * @returns list of objects containing height and width of each image
 */
const getMobileImageSizes = (galleryWidth, imageDimensions) =>
    imageDimensions.map(({ height, width }) => {
        const aspectRatio = width / height
        return {
            height: galleryWidth / aspectRatio,
            width: galleryWidth,
        }
    })

/**
 * Gets the image dimensions for each image based on the gallery's width.
 * On larger screens Flickr's justified layout is used.
 * The dimensions should be used with a wrapping div around the corresponding
 * image to allocate a defined height and width for the image to resize into.
 * @param {int} galleryWidth - integer size of the parent gallery container
 * @param {boolean} isMobileSmall - whether the viewport is at or below the
 * small mobile breakpoint
 * @param {*} images - list of GatsbyImageData images
 * @returns list of objects containing the height and width for each image
 */
const getImageLayout = (galleryWidth, isMobileSmall, images) => {
    const imageDimensions = images.map(({ image }) => {
        const img = getImage(image)
        return {
            height: img.height,
            width: img.width,
        }
    })

    /**
     * On small screens, display one image per row.
     * Justified layout doesn't produce the same result (one image per row
     * with consistent bottom margins) even with fullWidthBreakoutRowCadence
     * due to target height and tolerance.
     */
    if (isMobileSmall) {
        return {
            boxes: getMobileImageSizes(galleryWidth, imageDimensions),
            widowCount: 0,
        }
    }

    const justifiedLayoutConfig = {
        ...GALLERY_CONFIG,
        containerWidth: galleryWidth,
    }
    const layout = getJustifiedLayout(imageDimensions, justifiedLayoutConfig)

    // Justified layout caps row height at twice the target, so a portrait photo in
    // its own row can spill out of its box. Give full-width photos their full height
    // instead.
    const fullWidthSizes = getMobileImageSizes(galleryWidth, imageDimensions)
    return {
        ...layout,
        boxes: layout.boxes.map((box, i) =>
            Math.abs(box.width - galleryWidth) < 1 ? fullWidthSizes[i] : box
        ),
    }
}

/**
 * Gets the loading behavior of the given image. Earlier images should be loaded
 * ASAP for a better user experience (reduce Largest Contentful Paint).
 * @param {boolean} isDesktop - whether the viewport is at or above the desktop
 * breakpoint
 * @param {int} i - index of the photo in the gallery. Used to determine whether
 * to eager load the image or not.
 * @param {boolean} hasLoaded - whether the photo has loaded before
 * @returns string "eager" or "lazy" denoting to eager or lazy loading the image
 */
const getImageLoadBehavior = (isDesktop, i, hasLoaded) => {
    // Eager load the first few photos depending on the screen size. Screen sizes
    // smaller than desktop will have fewer images eager loaded.
    const shouldEagerLoad = isDesktop ? i < 6 : i < 3
    return shouldEagerLoad || hasLoaded ? "eager" : "lazy"
}

/**
 * Widows are images that do not take up a full row, leaving empty space to
 * the right. This component creates an empty div filling up that remaining
 * space because the className style `galleryContainer` uses justify-content
 * space-between and will cause widows to be spaced at the left and right
 * ends of the last row.
 *
 * Note: removing widows and using replacing justify-content with gap causes
 * image size issues when resizing.
 */
const Widow = ({ containerWidth, widowBoxes, boxSpacing }) => {
    const width =
        containerWidth -
        widowBoxes.reduce((acc, cur) => acc + cur.width, 0) -
        widowBoxes.length * boxSpacing
    return <div style={{ width: `${(width / containerWidth) * 100}%` }} />
}

Widow.propTypes = {
    containerWidth: PropTypes.number.isRequired,
    widowBoxes: PropTypes.arrayOf(
        PropTypes.shape({
            aspectRatio: PropTypes.number,
            height: PropTypes.number,
            left: PropTypes.number,
            top: PropTypes.number,
            width: PropTypes.number,
        })
    ).isRequired,
    boxSpacing: PropTypes.number.isRequired,
}

const Gallery = ({ fluidImages }) => {
    const { containerRef, width, isMobileSmall, hasResized } =
        useGallerySize(MOBILE_SMALL_QUERY)
    const isDesktop = useMediaQuery(DESKTOP_QUERY)

    const galleryLayout = useMemo(() => {
        return width && isMobileSmall !== null
            ? getImageLayout(width, isMobileSmall, fluidImages)
            : null
    }, [fluidImages, width, isMobileSmall])

    const lightboxRef = useRef(null)
    const hoverTimer = useRef(null)

    useEffect(() => {
        const lightbox = initializeLightbox()
        lightboxRef.current = lightbox
        return () => {
            lightbox.destroy()
            lightboxRef.current = null
        }
    }, [])

    // Filtering can remove a hovered link without a pointerleave event, leaving a
    // timer with an outdated index. Also runs on unmount. A layout effect, because
    // a normal one can run just after the link is gone, when it may be too late.
    useLayoutEffect(() => () => clearTimeout(hoverTimer.current), [fluidImages])

    // "sync" decodes photos before the page is drawn, so they aren't blank for a moment
    // when going back to a gallery. It makes resizing lag, so it's only used until then.
    // Set here because GatsbyImage always uses "async".
    useLayoutEffect(() => {
        containerRef.current
            .querySelectorAll("[data-main-image]")
            .forEach((image) => {
                image.decoding = "sync"
                // Photos can already be "async" here, but Firefox can still treat them
                // as "sync" until the value changes. So this can't be one assignment.
                if (hasResized) image.decoding = "async"
            })
    }, [containerRef, fluidImages, hasResized])

    const warm = (i) => warmImage(lightboxRef.current, i)
    const handlePointerEnter = (e, i) => {
        // Touch warms the image immediately while mouse pointers have a short delay to
        // skip warming on thumbnails that the pointer quickly passes over.
        if (e.pointerType !== "mouse") return warm(i)
        hoverTimer.current = setTimeout(() => warm(i), HOVER_WARM_DELAY_MS)
    }

    return (
        <div
            ref={containerRef}
            className={galleryContainer}
            id={GALLERY_ID}
            onLoadCapture={(e) =>
                loadedPhotos.add(e.target.getAttribute("src"))
            }
        >
            {/* useGallerySize watches this instead of the gallery. A ResizeObserver
                also reports height changes, and laying out the photos changes the
                gallery's height. That would trigger the observer again while it's
                still running, which browsers log as a "ResizeObserver loop" error.
                This is as wide as the gallery, but its height is always 0. */}
            <div style={{ width: "100%" }} />
            {galleryLayout &&
                fluidImages.map(({ alt, image }, i) => {
                    const { href, ...lightboxData } = getLightboxData(
                        alt,
                        image
                    )
                    const box = galleryLayout.boxes[i]
                    return (
                        <a
                            key={image.id}
                            rel="noreferrer"
                            href={href}
                            {...lightboxData}
                            onPointerEnter={(e) => handlePointerEnter(e, i)}
                            onPointerLeave={() =>
                                clearTimeout(hoverTimer.current)
                            }
                            onFocus={() => warm(i)}
                            // Until a new layout is drawn after a resize, percentage
                            // widths stop photos from wrapping, and fixed heights stop
                            // rows from moving. Photos fill this space, to keep the
                            // gaps even.
                            style={{
                                width: `${(box.width / width) * 100}%`,
                                height: box.height,
                                marginBottom: GALLERY_CONFIG.boxSpacing,
                            }}
                        >
                            <GatsbyImage
                                image={getImage(image)}
                                alt={alt}
                                style={{ height: "100%" }}
                                objectPosition="top"
                                loading={getImageLoadBehavior(
                                    isDesktop,
                                    i,
                                    loadedPhotos.has(getSrc(image))
                                )}
                            />
                        </a>
                    )
                })}
            {galleryLayout &&
                galleryLayout.widowCount > 0 &&
                galleryLayout.widowCount < fluidImages.length && (
                    <Widow
                        containerWidth={width}
                        widowBoxes={galleryLayout.boxes.slice(
                            galleryLayout.boxes.length -
                                galleryLayout.widowCount
                        )}
                        boxSpacing={GALLERY_CONFIG.boxSpacing}
                    />
                )}
        </div>
    )
}

Gallery.propTypes = {
    fluidImages: PropTypes.arrayOf(
        PropTypes.shape({
            alt: PropTypes.string.isRequired,
            type: PropTypes.string,
            image: PropTypes.shape(
                {
                    id: PropTypes.string.isRequired,
                    childImageSharp: PropTypes.shape({
                        gatsbyImageData: PropTypes.shape({
                            height: PropTypes.number,
                            images: PropTypes.shape({
                                fallback: PropTypes.shape({
                                    src: PropTypes.string,
                                    srcSet: PropTypes.string,
                                    sizes: PropTypes.string,
                                }),
                                sources: PropTypes.arrayOf(
                                    PropTypes.shape({
                                        srcSet: PropTypes.string,
                                        type: PropTypes.string,
                                        sizes: PropTypes.string,
                                    })
                                ),
                            }),
                            layout: PropTypes.string,
                            width: PropTypes.number,
                        }).isRequired,
                    }).isRequired,
                }.isRequired
            ),
        })
    ).isRequired,
}

export default Gallery
