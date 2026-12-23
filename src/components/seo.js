/**
 * SEO component that queries for data with
 *  Gatsby's useStaticQuery React hook
 *
 * See: https://www.gatsbyjs.org/docs/use-static-query/
 */

import React from "react"
import { useStaticQuery, graphql } from "gatsby"
import PropTypes from "prop-types"

const Seo = ({ description, keywords = [], metaImage, title }) => {
    const { site } = useStaticQuery(graphql`
        query {
            site {
                siteMetadata {
                    title
                    description
                    author {
                        name
                    }
                    keywords
                    siteUrl
                }
            }
        }
    `)

    // Collapse whitespace so hard-wrapped markdown excerpts don't carry literal
    // newlines into meta tags
    const metaDescription = (description || site.siteMetadata.description)
        .replace(/\s+/g, " ")
        .trim()
    const metaKeywords = site.siteMetadata.keywords.concat(keywords)
    const siteTitle = site.siteMetadata.title
    const metaTitle = title || siteTitle

    /**
     * The text that's shown in the browser tab
     * Example 1: title is Photography -> "Photography | Lingene Yang"
     * Example 2: title is undefined -> "Lingene Yang"
     */
    const tabTitle = title ? `${title} | ${siteTitle}` : siteTitle

    return (
        <>
            <html lang="en" />
            <title>{tabTitle}</title>
            <meta name="description" content={metaDescription} />
            <meta name="keywords" content={metaKeywords.join(",")} />

            {/* open graph metadata for social media cards */}
            <meta property="og:title" content={metaTitle} />
            <meta property="og:description" content={metaDescription} />
            <meta property="og:type" content="website" />

            {/* twitter specific metadata for cards */}
            <meta
                name="twitter:creator"
                content={site.siteMetadata.author.name}
            />
            <meta name="twitter:title" content={metaTitle} />
            <meta name="twitter:description" content={metaDescription} />
            <meta
                name="twitter:card"
                content={metaImage ? "summary_large_image" : "summary"}
            />

            {metaImage && (
                <>
                    <meta
                        property="og:image"
                        content={`${site.siteMetadata.siteUrl}${metaImage.src}`}
                    />
                    <meta property="og:image:width" content={metaImage.width} />
                    <meta
                        property="og:image:height"
                        content={metaImage.height}
                    />
                </>
            )}
        </>
    )
}

Seo.propTypes = {
    description: PropTypes.string,
    keywords: PropTypes.arrayOf(PropTypes.string),
    metaImage: PropTypes.shape({
        src: PropTypes.string,
        height: PropTypes.number,
        width: PropTypes.number,
    }),
    title: PropTypes.string,
}

export default Seo
