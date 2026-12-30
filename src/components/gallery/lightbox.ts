import type { PhotoSwipeOptions } from "photoswipe"
import PhotoSwipeLightbox, { type Content } from "photoswipe/lightbox"

import type { PhotoImage } from "../../types/photo"

// A slide's content, with the <picture> that's added below. PhotoSwipe also allows
// slides that aren't images, but galleries here only have photos, so `element` is
// always an <img>.
type PictureContent = Content & {
    data: Required<Pick<Content["data"], "src" | "srcset" | "alt">>
    element: HTMLImageElement
    pictureElement?: HTMLPictureElement
}

// A dynamic import, so PhotoSwipe is built as its own file and the page can load
// without waiting for it. Every call shares one download, unless it fails.
const importPhotoSwipe = () => import("photoswipe")

const PHOTOSWIPE_OPTIONS: PhotoSwipeOptions = {
    zoom: false,
    counter: false,
    bgOpacity: 0.95,
    showHideAnimationType: "fade",
    imageClickAction: "next",
    tapAction: "next",
    showAnimationDuration: 0,
    hideAnimationDuration: 200,
    paddingFn: (viewportSize) => {
        // Have top & bottom lightbox padding on smaller screens.
        // Called often, so must be performant
        const padding = viewportSize.x < 800 ? 24 : 48
        return {
            top: padding,
            bottom: padding,
            left: 0,
            right: 0,
        }
    },
}

export const GALLERY_ID = "pswp-gallery"

export const HOVER_WARM_DELAY_MS = 50

/**
 * Gets the necessary data for Photoswipe from the corresponding image
 *
 * @param alt - alt text for the image
 * @param image - Gatsby Image object
 * @returns object of props to be passed into the Photoswipe child link elements
 */
export const getLightboxData = (alt: string, image: PhotoImage) => {
    const gatsbyImage = image.childImageSharp.gatsbyImageData
    return {
        href: gatsbyImage.images.fallback.src,
        "data-pswp-height": gatsbyImage.height,
        "data-pswp-width": gatsbyImage.width,
        "data-pswp-srcset": gatsbyImage.images.fallback.srcSet,
        // "data-pswp-avif-src": gatsbyImage.images.sources[0].srcSet,
        // "data-pswp-webp-src": gatsbyImage.images.sources[1].srcSet,
        "data-pswp-alt": alt,
    }
}

/**
 * Loads an image the same way a click would, so it's ready before the lightbox
 * opens. PhotoSwipe picks the size, so it's always the file it will show.
 *
 * Don't call decode() here. The thumbnail often shows the same file, and Safari can
 * draw it blank while the file is being decoded.
 *
 * @param lightbox - initialized lightbox
 * @param index - index of the image in the displayed gallery
 */
export const warmImage = (
    lightbox: PhotoSwipeLightbox | null,
    index: number
) => {
    if (!lightbox || lightbox.pswp) return // not ready, or already open

    // Set on every call, since filtering changes which images are in the gallery
    lightbox.options.dataSource = {
        gallery: document.getElementById(GALLERY_ID)!,
    }
    lightbox.lazyLoadData(lightbox.getItemData(index), index)
}

/**
 * On touch screens, keeps the lightbox over the visible part of the page without using
 * a fixed position. See .pswp--touch in photoswipe.scss for why.
 *
 * @param lightbox - lightbox that hasn't been opened yet
 */
const followPage = (lightbox: PhotoSwipeLightbox) => {
    const moveToScreen = () => {
        const { element, gestures } = lightbox.pswp!
        if (!gestures.supportsTouch) return
        element!.style.top = `${window.scrollY}px`
        element!.style.height = `${window.innerHeight}px`
    }
    lightbox.on("firstUpdate", () => {
        moveToScreen()
        window.addEventListener("resize", moveToScreen)
        window.addEventListener("scroll", moveToScreen)
    })
    lightbox.on("destroy", () => {
        window.removeEventListener("resize", moveToScreen)
        window.removeEventListener("scroll", moveToScreen)
    })
}

/**
 * Creates and initializes the lightbox. The caller must call destroy() on it when
 * the component unmounts.
 *
 * @returns initialized PhotoSwipeLightbox
 */
const initializeLightbox = () => {
    const lightbox = new PhotoSwipeLightbox({
        gallery: "#" + GALLERY_ID, // id of the parent container
        children: "a", // child pswp elements within parent container
        ...PHOTOSWIPE_OPTIONS,
        pswpModule: importPhotoSwipe,
    })

    /*
    // commenting out since showAnimationDuration: 0, so no placeholder will be shown.
    // there's a problem with stretching of placeholder and lightbox image when loading.
    // issue: https://github.com/dimsemenov/PhotoSwipe/issues/1966

    // update msrc, the source of the thumbnail placeholder, when opening the lightbox
    lightbox.addFilter("domItemData", (itemData, element, linkEl) => {
        // Use the currently presented image url (srcset) for the thumbnail placeholder when
        // transitioning and loading in the larger image. As a fallback, use the extracted
        // smallest image in the srcset. Photoswipe doesn't fetch the correct img in
        // GatsbyImage. See photoswipe/src/js/core/base.js thumbnailEl
        // https://github.com/dimsemenov/PhotoSwipe/blob/beb4810b17e90b8b01a8331974b4c66169cd23a5/src/js/core/base.js#L157-L164
        const imageEl = linkEl.querySelector("picture img")
        const backupSrc = itemData.srcset.split(",")[0].split(" ")[0]
        itemData.msrc = imageEl.currentSrc || backupSrc
        return itemData
    })
    */

    // add custom attributes to pswp data
    lightbox.addFilter("itemData", (itemData) => {
        // itemData.webpSrc = itemData.element.dataset.pswpWebpSrc
        // itemData.avifSrc = itemData.element.dataset.pswpAvifSrc
        itemData.alt = itemData.element!.dataset.pswpAlt
        return itemData
    })

    // use <picture> instead of <img> for webp images
    lightbox.on("contentLoadImage", (e) => {
        const { content } = e as { content: PictureContent }

        // prevent to stop the default behavior
        e.preventDefault()

        // create most broadly compatible html for webp & avif images
        content.pictureElement = document.createElement("picture")

        // const sourceAvif = document.createElement("source")
        // sourceAvif.srcset = content.data.avifSrc
        // sourceAvif.type = "image/avif"

        // const sourceWebp = document.createElement("source")
        // sourceWebp.srcset = content.data.webpSrc
        // sourceWebp.type = "image/webp"

        content.element = document.createElement("img")
        // Decode while drawing, so the slide isn't blank until decoding finishes
        content.element.decoding = "sync"
        content.element.src = content.data.src
        content.element.srcset = content.data.srcset
        content.element.setAttribute("alt", content.data.alt)
        content.element.className = "pswp__img"

        // content.pictureElement.appendChild(sourceAvif)
        // content.pictureElement.appendChild(sourceWebp)
        content.pictureElement.appendChild(content.element)

        // call this since it's skipped when not doing default behavior
        // https://github.com/dimsemenov/PhotoSwipe/blob/beb4810b17e90b8b01a8331974b4c66169cd23a5/src/js/slide/content.js#L130
        content.updateSrcsetSizes()

        content.state = "loading"

        if (content.element.complete) {
            content.onLoaded()
        } else {
            content.element.onload = () => {
                content.onLoaded()
            }

            content.element.onerror = () => {
                content.onError()
            }
        }
    })

    // PhotoSwipe adds the opened image right away, except in Safari, where it waits for
    // decode() and leaves the slide blank. If the image has loaded, don't wait.
    lightbox.on("contentAppend", (e) => {
        const { content } = e
        if (content.slide?.isActive && content.state === "loaded") {
            e.preventDefault()
            content.appendImage()
        }
    })

    // by default PhotoSwipe appends <img>, but we want to append <picture>
    lightbox.on("contentAppendImage", (e) => {
        const { content } = e as { content: PictureContent }
        if (content.pictureElement && !content.pictureElement.parentNode) {
            e.preventDefault()

            /**
             * when using compatible webp html, pswp often doesn't display image correctly due
             * to the image width not being set. For these cases, use the sizes attribute that
             * is the appropriately sized width to be displayed. See updateSrcsetSizes method:
             *
             * https://github.com/dimsemenov/PhotoSwipe/blob/beb4810b17e90b8b01a8331974b4c66169cd23a5/src/js/slide/content.js#L304-L310
             * issue: https://github.com/dimsemenov/PhotoSwipe/issues/2005
             *
             * update 2024/01/02: a workaround "fix" was merged in but it introduces constant
             * flickering of images even though they've been loaded
             * PR: https://github.com/dimsemenov/PhotoSwipe/pull/2024
             */
            if (!content.element.style.width) {
                content.element.style.width = content.element.sizes
                content.element.style.height = "auto"
            }

            content.slide!.container.appendChild(content.pictureElement)
        }
    })

    // for next/prev navigation with <picture>
    // by default PhotoSwipe removes <img>,
    // but we want to remove <picture>
    lightbox.on("contentRemove", (e) => {
        const { content } = e as { content: PictureContent }
        if (content.pictureElement && content.pictureElement.parentNode) {
            e.preventDefault()
            content.pictureElement.remove()
        }
    })

    followPage(lightbox)

    // managing the lightbox
    lightbox.init()

    // Download PhotoSwipe now, so the first photo opens without waiting for it. If
    // this fails, opening a photo tries again. Without the catch, Gatsby would
    // reload the page.
    importPhotoSwipe().catch(() => {})
    return lightbox
}

export default initializeLightbox
