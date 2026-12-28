/**
 * SEO component that queries for data with
 *  Gatsby's useStaticQuery React hook
 *
 * See: https://www.gatsbyjs.org/docs/use-static-query/
 */

import React from "react"
import { useLocation } from "@reach/router"
import { useStaticQuery, graphql } from "gatsby"

import type { OriginalImage } from "../types/photo"

type SiteQuery = {
    site: {
        siteMetadata: { title: string; description: string; siteUrl: string }
    }
}

type SeoProps = {
    description?: string
    hasUrl?: boolean
    metaImage?: OriginalImage & { alt: string }
    title?: string
}

const Seo = ({ description, hasUrl = true, metaImage, title }: SeoProps) => {
    const { pathname } = useLocation()
    const { site } = useStaticQuery<SiteQuery>(graphql`
        query {
            site {
                siteMetadata {
                    title
                    description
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
    const siteTitle = site.siteMetadata.title
    const metaTitle = title || siteTitle
    const pageUrl = `${site.siteMetadata.siteUrl}${pathname}`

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

            {/* open graph metadata for social media cards */}
            <meta property="og:title" content={metaTitle} />
            <meta property="og:description" content={metaDescription} />
            <meta property="og:type" content="website" />

            {/* twitter specific metadata for cards */}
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
                    <meta
                        property="og:image:width"
                        content={String(metaImage.width)}
                    />
                    <meta
                        property="og:image:height"
                        content={String(metaImage.height)}
                    />
                    <meta property="og:image:alt" content={metaImage.alt} />
                </>
            )}

            {hasUrl && (
                <>
                    <link rel="canonical" href={pageUrl} />
                    <meta property="og:url" content={pageUrl} />
                </>
            )}
        </>
    )
}

export default Seo
