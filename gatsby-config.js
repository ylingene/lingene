module.exports = {
    trailingSlash: `never`,
    siteMetadata: {
        title: `Lingene Yang`,
        author: {
            name: `Lingene Yang`,
        },
        description: `Portfolio website of Lingene Yang. Software engineer and artist.`,
        keywords: [`Lingene`],
        siteUrl: `https://www.lingeneyang.com`,
    },
    plugins: [
        {
            resolve: `gatsby-source-filesystem`,
            options: {
                path: `${__dirname}/content/collections`,
                name: `collections`,
            },
        },
        {
            resolve: `gatsby-source-filesystem`,
            options: {
                path: `${__dirname}/content/assets`,
                name: `assets`,
            },
        },
        {
            resolve: `gatsby-source-filesystem`,
            options: {
                path: `${__dirname}/content/images`,
                name: `images`,
            },
        },
        {
            resolve: `gatsby-source-filesystem`,
            options: {
                path: `${__dirname}/content/galleries`,
                name: `galleries`,
            },
        },
        {
            resolve: `gatsby-transformer-yaml`,
            options: {
                typeName: `Yaml`,
            },
        },
        {
            resolve: `gatsby-transformer-remark`,
            options: {
                plugins: [
                    {
                        resolve: `gatsby-remark-images`,
                        options: {
                            maxWidth: 590,
                        },
                    },
                    `gatsby-remark-smartypants`,
                ],
            },
        },
        `gatsby-plugin-image`,
        `gatsby-transformer-sharp`,
        {
            resolve: `gatsby-plugin-sharp`,
            options: {
                useMozJpeg: false,
                stripMetadata: false,
                /**
                 * 100 quality doubles the generated file size from the original. May need to export
                 * photos at different settings if gatsby compression causes artifacts and pixelation.
                 */
                defaults: {
                    formats: [`auto`],
                    placeholder: `none`,
                    quality: 85,
                },
            },
        },
        {
            // generates favicon for browser tabs
            resolve: `gatsby-plugin-manifest`,
            options: {
                name: `Lingene Yang`,
                short_name: `Lingene`,
                start_url: `/`,
                background_color: `#ffffff`,
                theme_color: `#ffffff`,
                display: `minimal-ui`,
                icon: `content/assets/logo.svg`,
            },
        },
        {
            resolve: `gatsby-plugin-sass`,
            options: {
                // Override the file regex for CSS modules
                sassRuleModulesTest: /style\.s(a|c)ss$/,
            },
        },
        {
            resolve: `gatsby-plugin-sitemap`,
            options: {
                excludes: [`/illustrations`],
                createLinkInHead: false,
                // Fragments from src/ can't be used here
                query: `
                    {
                        site {
                            siteMetadata {
                                siteUrl
                            }
                        }
                        allSitePage {
                            nodes {
                                path
                            }
                        }
                        allMarkdownRemark {
                            nodes {
                                fields {
                                    slug
                                }
                                frontmatter {
                                    photos {
                                        childrenYaml {
                                            image {
                                                childImageSharp {
                                                    gatsbyImageData
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        allFile(
                            filter: {
                                sourceInstanceName: { eq: "galleries" }
                                name: { eq: "photography" }
                            }
                        ) {
                            nodes {
                                childrenYaml {
                                    image {
                                        childImageSharp {
                                            gatsbyImageData
                                        }
                                    }
                                }
                            }
                        }
                    }
                `,
                resolvePages: ({ allSitePage, allMarkdownRemark, allFile }) => {
                    const galleries = { "/photography": allFile.nodes[0] }
                    allMarkdownRemark.nodes.forEach(
                        ({ fields, frontmatter }) => {
                            galleries[fields.slug] = frontmatter.photos
                        }
                    )

                    return allSitePage.nodes.map(({ path }) => ({
                        path,
                        photos: galleries[path]?.childrenYaml || [],
                    }))
                },
                serialize: ({ path, photos }) => ({
                    url: path,
                    img: photos.map(({ image }) => ({
                        url: image.childImageSharp.gatsbyImageData.images
                            .fallback.src,
                    })),
                }),
            },
        },
    ],
}
