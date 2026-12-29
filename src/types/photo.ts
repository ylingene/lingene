import type { IGatsbyImageData } from "gatsby-plugin-image"

/** The image shown when a page is shared. See getShareImage in utils/utils.ts. */
export type ShareImage = {
    src: string
    height: number
    width: number
    alt: string
}

/** Gatsby's type makes `fallback` optional, but images made by sharp always have it */
type PhotoImageData = IGatsbyImageData & {
    images: Required<Pick<IGatsbyImageData["images"], "fallback">>
}

export type PhotoImage = {
    id: string
    childImageSharp: {
        gatsbyImageData: PhotoImageData
    }
}

/** One photo in a gallery. Matches GalleryImageFragment in utils/fragments.ts. */
export type Photo = {
    alt: string
    /** Used for filtering. Null in galleries that don't set it. */
    type: string | null
    image: PhotoImage
}
