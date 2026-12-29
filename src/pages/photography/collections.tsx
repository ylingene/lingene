import React from "react"
import { graphql, type HeadProps, type PageProps } from "gatsby"

import { ACCENT_RED } from "../../utils/defs"
import Seo from "../../components/seo"
import Collection from "../../components/collection/collection"
import type { HeaderProps } from "../../components/header/header"
import type { OriginalImage, PhotoImage } from "../../types/photo"

const headerData: HeaderProps = {
    accentColor: ACCENT_RED,
    title: "Collections",
    sectionTitle: "Photography",
    description:
        "Moments from my life and past trips. Photographs taken on both digital and film.",
}

/**
 * Gets the first post's image data to be used for the metadata image tags
 * when sharing on social media
 *
 * @param posts - list of objects that contain info about
 * each posts' image src, height, width, and alt. Used for metadata images
 * @returns object containing src, height, width, and alt attributes
 */
const getMetaImageFromPost = (posts: CollectionPostData[]) => {
    if (!posts.length) {
        return undefined
    }
    const { hero, heroAlt } = posts[0].frontmatter
    return { ...hero.childImageSharp.original, alt: heroAlt }
}

const Collections = ({ data }: PageProps<CollectionsData>) => {
    const posts = data.allMarkdownRemark.nodes

    return <Collection headerData={headerData} posts={posts} />
}

export default Collections

const CollectionsHead = ({ data }: HeadProps<CollectionsData>) => (
    <Seo
        title={`${headerData.sectionTitle} ${headerData.title}`}
        description={headerData.description}
        metaImage={getMetaImageFromPost(data.allMarkdownRemark.nodes)}
    />
)

export const Head = CollectionsHead

export type CollectionPostData = {
    fields: { slug: string }
    frontmatter: {
        date: string
        title: string
        description: string | null
        location: string
        backgroundColor: string
        hero: {
            childImageSharp: PhotoImage["childImageSharp"] & {
                original: OriginalImage
            }
        }
        heroAlt: string
    }
}

type CollectionsData = {
    allMarkdownRemark: { nodes: CollectionPostData[] }
}

export const pageQuery = graphql`
    query {
        allMarkdownRemark(sort: { frontmatter: { date: DESC } }) {
            nodes {
                fields {
                    slug
                }
                frontmatter {
                    date(formatString: "YYYY")
                    title
                    description
                    location
                    backgroundColor
                    hero {
                        childImageSharp {
                            ...ImageFragment
                            ...MetaImageFragment
                        }
                    }
                    heroAlt
                }
            }
        }
    }
`
