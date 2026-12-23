import React from "react"
import { graphql } from "gatsby"
import PropTypes from "prop-types"

import { ACCENT_RED } from "../../utils/defs"
import Seo from "../../components/seo"
import Collection from "../../components/collection/collection"

const headerData = {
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
 * @param {List[object]} posts - list of objects that contain info about
 * each posts' image src, height, and width. Used for metadata images
 * @returns object containing src, height, and width attributes
 */
const getMetaImageFromPost = (posts) => {
    if (!posts.length) {
        return undefined
    }
    return posts[0].frontmatter.hero.childImageSharp.original
}

const Collections = ({ data }) => {
    const posts = data.allMarkdownRemark.nodes

    return <Collection headerData={headerData} posts={posts} />
}

Collections.propTypes = {
    data: PropTypes.shape({
        allMarkdownRemark: PropTypes.shape({
            nodes: PropTypes.arrayOf(PropTypes.object),
        }),
    }).isRequired,
}

export default Collections

const CollectionsHead = ({ data }) => (
    <Seo
        title={`${headerData.sectionTitle} ${headerData.title}`}
        description={headerData.description}
        keywords={[headerData.sectionTitle, headerData.title]}
        metaImage={getMetaImageFromPost(data.allMarkdownRemark.nodes)}
    />
)

CollectionsHead.propTypes = Collections.propTypes

export const Head = CollectionsHead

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
