import React from "react"
import { Link, graphql } from "gatsby"
import PropTypes from "prop-types"

import Container from "../components/container/container"
import Gallery from "../components/gallery/gallery"
import Seo from "../components/seo"
import { COLLECTIONS_PATH } from "../utils/defs"

import {
    backLinkNavigation,
    collectionNavigation,
    content,
    contentSection,
    header as headerStyle,
} from "./style.scss"

const CollectionTemplate = ({ data, pageContext }) => {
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

CollectionTemplate.propTypes = {
    data: PropTypes.shape({
        markdownRemark: PropTypes.shape({
            id: PropTypes.string,
            html: PropTypes.string,
            frontmatter: PropTypes.shape({
                title: PropTypes.string,
                date: PropTypes.string,
                location: PropTypes.string,
                photos: PropTypes.shape({
                    childrenYaml: PropTypes.array,
                }),
            }),
        }),
    }).isRequired,
    pageContext: PropTypes.object.isRequired,
}

export default CollectionTemplate

const CollectionTemplateHead = ({ data }) => {
    const { excerpt, frontmatter } = data.markdownRemark
    const { description, hero, location, title } = frontmatter

    return (
        <Seo
            title={title}
            description={description || excerpt}
            keywords={[title, location, `photography`, `collection`]}
            metaImage={hero.childImageSharp.original}
        />
    )
}

CollectionTemplateHead.propTypes = {
    data: PropTypes.shape({
        markdownRemark: PropTypes.shape({
            excerpt: PropTypes.string,
            frontmatter: PropTypes.shape({
                title: PropTypes.string,
                description: PropTypes.string,
                hero: PropTypes.shape({
                    childImageSharp: PropTypes.shape({
                        original: PropTypes.object,
                    }),
                }),
                location: PropTypes.string,
            }),
        }),
    }).isRequired,
}

export const Head = CollectionTemplateHead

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
                        ...MetaImageFragment
                    }
                }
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
