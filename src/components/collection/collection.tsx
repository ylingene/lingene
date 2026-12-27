import { Link } from "gatsby"
import { GatsbyImage } from "gatsby-plugin-image"
import React from "react"

import type { PhotoImage } from "../../types/photo"
import Container from "../container/container"
import Header, { type HeaderProps } from "../header/header"

import {
    header,
    hero,
    heroWrapper,
    post,
    postDetail,
    postTitle,
} from "./style.scss"

/** Matches the query in pages/photography/collections.js */
export type CollectionPostData = {
    fields: { slug: string }
    frontmatter: {
        date: string
        title: string
        /** Null in collections that don't set it */
        description: string | null
        location: string
        backgroundColor: string
        hero: Pick<PhotoImage, "childImageSharp">
        heroAlt: string
    }
}

type CollectionProps = {
    headerData: HeaderProps
    posts: CollectionPostData[]
}

/**
 * Gets the loading behavior of the given image. Earlier images should be loaded
 * ASAP for a better user experience (reduce Largest Contentful Paint).
 * Both mobile and desktop will see at most 2 posts in the initial viewport, so
 * eager load them.
 * @param i - index of the photo in the gallery. Used to determine whether
 * to eager load the image or not.
 * @returns string "eager" or "lazy" denoting to eager or lazy loading the image
 */
const getImageLoadBehavior = (i: number) => {
    return i < 2 ? "eager" : "lazy"
}

const CollectionPost = (
    { frontmatter, fields }: CollectionPostData,
    i: number
) => {
    return (
        <article
            key={fields.slug}
            style={{ backgroundColor: frontmatter.backgroundColor }}
        >
            <Link to={fields.slug} className={post}>
                <div className={heroWrapper}>
                    <GatsbyImage
                        alt={frontmatter.heroAlt}
                        className={hero}
                        image={frontmatter.hero.childImageSharp.gatsbyImageData}
                        loading={getImageLoadBehavior(i)}
                    />
                </div>
                <header className={header}>
                    <small className={postDetail}>{frontmatter.location}</small>
                    <h2 className={postTitle}>{frontmatter.title}</h2>
                    <small className={postDetail}>{frontmatter.date}</small>
                </header>
            </Link>
        </article>
    )
}

const Collection = ({ headerData, posts }: CollectionProps) => {
    return (
        <Container>
            <Header {...headerData} />
            {posts.map((post, i) => CollectionPost(post, i))}
        </Container>
    )
}

export default Collection
