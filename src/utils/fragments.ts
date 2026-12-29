import { graphql } from "gatsby"

/**
 * Gatsby image fragment sub-class with custom image options. To be used for displaying
 * most images.
 *
 * Recommend loading smaller image sizes to the browser because the constrained
 * Gatsby images will never span the full screen on larger screen sizes.
 *
 * example:
 * (min-width: 400px) 50vw, 100vw -> if screen >= 400px image size is 50vw, else 100vw
 *
 * 84vw is the width of the page's container (components/container/style.scss).
 *
 * Each photo is resized to the widths in breakpoints that it's large enough for, and
 * to its full size. getShareImage uses the 1200 one.
 *
 * See
 *   - Gatsby blog: https://www.gatsbyjs.com/blog/meet-new-gatsby-image/
 *   - Mozilla: https://developer.mozilla.org/en-US/docs/Web/API/HTMLImageElement/sizes
 */
export const imageFragment = graphql`
    fragment ImageFragment on ImageSharp {
        gatsbyImageData(
            breakpoints: [640, 1200]
            sizes: "(min-width: 1250px) 60vw, 84vw"
        )
    }
`
/**
 * Used by components to provide image information (typically one image) so that social
 * media platforms can render them when sharing links.
 *
 * Only use this for share images. Asking for any part of `original` publishes the
 * original file, even if only its width is used.
 */
export const metaImageFragment = graphql`
    fragment MetaImageFragment on ImageSharp {
        original {
            src
            height
            width
        }
    }
`

/**
 * Used by components to render an image gallery. Each gallery is defined in a yaml file.
 */
export const galleryImageFragment = graphql`
    fragment GalleryImageFragment on Yaml {
        alt
        type
        image {
            id
            childImageSharp {
                ...ImageFragment
            }
        }
    }
`
