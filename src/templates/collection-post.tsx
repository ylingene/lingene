import React from "react"
import { Link, graphql, type HeadProps, type PageProps } from "gatsby"

import Container from "../components/container/container"
import Gallery from "../components/gallery/gallery"
import Seo from "../components/seo"
import { COLLECTIONS_PATH } from "../utils/defs"
import { getShareImage } from "../utils/utils"
import type { Photo, PhotoImage } from "../types/photo"

import {
    backLinkNavigation,
    collectionNavigation,
    content,
    contentSection,
    header as headerStyle,
} from "./style.scss"

export type AdjacentPost = {
    fields: { slug: string }
    frontmatter: { title: string }
}

/** Matches the context in gatsby-node.ts */
export type CollectionPageContext = {
    slug: string
    /** The next older collection. Null on the oldest. */
    previous: AdjacentPost | null
    /** The next newer collection. Null on the newest. */
    next: AdjacentPost | null
}

const CollectionTemplate = ({
    data,
    pageContext,
}: PageProps<CollectionData, CollectionPageContext>) => {
    const post = data.markdownRemark
    const { date, location, photos, title } = post.frontmatter
    const images = photos ? photos.childrenYaml : []
    const { previous, next } = pageContext

    return (
        <Container>
            <header className={headerStyle}>
                <h3>{location}</h3>
                <h1>{title}</h1>
                <small>{date}</small>
            </header>
            <div className={contentSection}>
                <article>
                    <section
                        className={content}
                        dangerouslySetInnerHTML={{ __html: post.html }}
                    />
                </article>
                <div className={backLinkNavigation}>
                    <Link to={COLLECTIONS_PATH}>back to collections</Link>
                </div>
            </div>
            <Gallery fluidImages={images} />
            <nav>
                <ul className={collectionNavigation}>
                    <li>
                        {previous && (
                            <Link to={previous.fields.slug} rel="prev">
                                ← {previous.frontmatter.title}
                            </Link>
                        )}
                    </li>
                    <li>
                        {next && (
                            <Link to={next.fields.slug} rel="next">
                                {next.frontmatter.title} →
                            </Link>
                        )}
                    </li>
                </ul>
            </nav>
        </Container>
    )
}

export default CollectionTemplate

const CollectionTemplateHead = ({ data }: HeadProps<CollectionData>) => {
    const { excerpt, frontmatter } = data.markdownRemark
    const { description, hero, heroAlt, title } = frontmatter

    return (
        <Seo
            title={title}
            description={description || excerpt}
            metaImage={getShareImage(hero, heroAlt)}
        />
    )
}

export const Head = CollectionTemplateHead

type CollectionData = {
    markdownRemark: {
        id: string
        excerpt: string
        html: string
        frontmatter: {
            title: string
            date: string
            description: string | null
            hero: Pick<PhotoImage, "childImageSharp">
            heroAlt: string
            location: string
            /** Null in collections without a gallery */
            photos: { childrenYaml: Photo[] } | null
        }
    }
}

export const pageQuery = graphql`
    query CollectionBySlug($slug: String!) {
        markdownRemark(fields: { slug: { eq: $slug } }) {
            id
            excerpt(pruneLength: 160)
            html
            frontmatter {
                title
                date(formatString: "MMMM YYYY")
                description
                hero {
                    childImageSharp {
                        ...ImageFragment
                    }
                }
                heroAlt
                location
                photos {
                    childrenYaml {
                        ...GalleryImageFragment
                    }
                }
            }
        }
    }
`
