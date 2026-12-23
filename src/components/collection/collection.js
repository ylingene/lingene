import { Link } from "gatsby"
import { GatsbyImage } from "gatsby-plugin-image"
import React from "react"
import PropTypes from "prop-types"

import Container from "../container/container"
import Header from "../header/header"

import {
    header,
    hero,
    heroWrapper,
    post,
    postDetail,
    postTitle,
} from "./style.scss"

/**
 * Gets the loading behavior of the given image. Earlier images should be loaded
 * ASAP for a better user experience (reduce Largest Contentful Paint).
 * Both mobile and desktop will see at most 2 posts in the initial viewport, so
 * eager load them.
 * @param {int} i - index of the photo in the gallery. Used to determine whether
 * to eager load the image or not.
 * @returns string "eager" or "lazy" denoting to eager or lazy loading the image
 */
const getImageLoadBehavior = (i) => {
    return i < 2 ? "eager" : "lazy"
}

const CollectionPost = ({ frontmatter, fields }, i) => {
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

CollectionPost.propTypes = {
    frontmatter: PropTypes.shape({
        date: PropTypes.string.isRequired,
        title: PropTypes.string.isRequired,
        description: PropTypes.string,
        location: PropTypes.string.isRequired,
        backgroundColor: PropTypes.string.isRequired,
        hero: PropTypes.shape({
            childImageSharp: PropTypes.shape({
                gatsbyImageData: PropTypes.object.isRequired,
            }).isRequired,
        }).isRequired,
        heroAlt: PropTypes.string.isRequired,
    }).isRequired,
    fields: PropTypes.shape({
        slug: PropTypes.string.isRequired,
    }).isRequired,
}

const Collection = ({ headerData, posts }) => {
    return (
        <Container>
            <Header {...headerData} />
            {posts.map((post, i) => CollectionPost(post, i))}
        </Container>
    )
}

Collection.propTypes = {
    headerData: PropTypes.shape({
        description: PropTypes.string,
        sectionTitle: PropTypes.string.isRequired,
        title: PropTypes.string.isRequired,
    }).isRequired,
    posts: PropTypes.arrayOf(
        PropTypes.shape({
            frontmatter: PropTypes.shape({
                hero: PropTypes.shape({
                    childImageSharp: PropTypes.shape({
                        gatsbyImageData: PropTypes.object.isRequired,
                    }).isRequired,
                }).isRequired,
            }),
        })
    ).isRequired,
}

export default Collection
