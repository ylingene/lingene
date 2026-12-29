import type { IGatsbyImageData } from "gatsby-plugin-image"

/** The full-size image. Matches MetaImageFragment in utils/fragments.ts. */
export type OriginalImage = { src: string; height: number; width: number }

/** Gatsby's type makes `fallback` optional, but images made by sharp always have it */
type PhotoImageData = IGatsbyImageData & {
    images: Required<Pick<IGatsbyImageData["images"], "fallback">>
}

export type PhotoImage = {
    id: string
    childImageSharp: {
        gatsbyImageData: PhotoImageData
        original: OriginalImage
    }
}

/** One photo in a gallery. Matches GalleryImageFragment in utils/fragments.ts. */
export type Photo = {
    alt: string
    /** Used for filtering. Null in galleries that don't set it. */
    type: string | null
    image: PhotoImage
}
