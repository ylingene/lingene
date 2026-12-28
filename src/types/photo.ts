import type { IGatsbyImageData } from "gatsby-plugin-image"

/** The full-size image. Matches MetaImageFragment in utils/fragments.js. */
export type OriginalImage = { src: string; height: number; width: number }

export type PhotoImage = {
    id: string
    childImageSharp: {
        gatsbyImageData: IGatsbyImageData
        original: OriginalImage
    }
}

/** One photo in a gallery. Matches GalleryImageFragment in utils/fragments.js. */
export type Photo = {
    alt: string
    /** Used for filtering. Null in galleries that don't set it. */
    type: string | null
    image: PhotoImage
}
