const fs = require(`fs`)
const path = require(`path`)
const { createFilePath } = require(`gatsby-source-filesystem`)

exports.createPages = async ({ graphql, actions }) => {
    const { createPage } = actions

    const collection = path.resolve(`./src/templates/collection-post.tsx`)
    const result = await graphql(`
        {
            allMarkdownRemark(
                sort: { frontmatter: { date: DESC } }
                limit: 1000
            ) {
                edges {
                    node {
                        fields {
                            slug
                        }
                        frontmatter {
                            title
                        }
                    }
                }
            }
        }
    `)

    if (result.errors) {
        throw result.errors
    }

    // Create collection pages.
    const posts = result.data.allMarkdownRemark.edges

    posts.forEach((post, index) => {
        const previous =
            index === posts.length - 1 ? null : posts[index + 1].node
        const next = index === 0 ? null : posts[index - 1].node

        createPage({
            path: post.node.fields.slug,
            component: collection,
            context: {
                slug: post.node.fields.slug,
                previous,
                next,
            },
        })
    })
}

exports.onCreateNode = ({ node, actions, getNode }) => {
    const { createNodeField } = actions

    if (node.internal.type === `MarkdownRemark`) {
        const relativeFilePath = createFilePath({
            node,
            getNode,
            trailingSlash: false,
        })
        createNodeField({
            name: `slug`,
            node,
            value: `/photography/collections${relativeFilePath}`,
        })
    }
}

/**
 * Lets the icons in content/assets be imported as React components
 */
exports.onCreateWebpackConfig = ({ actions, getConfig, rules, stage }) => {
    const icons = {
        test: /\.svg$/,
        include: path.resolve(`./content/assets`),
    }

    // Gatsby would otherwise also load the icons as image files
    const config = getConfig()
    const { test } = rules.images()
    const imageRule = config.module.rules.find(
        (rule) => String(rule.test) === String(test)
    )
    imageRule.exclude = { and: [icons.test, icons.include] }

    config.module.rules.push({
        ...icons,
        loader: require.resolve(`@svgr/webpack`),
        // Keep each icon as it's drawn. SVGO would remove its viewBox and title.
        options: { svgo: false },
    })

    // gatsby-plugin-image only needs React's non-streaming server renderer, so
    // leave out the streaming one. This has to come before Gatsby's own
    // react-dom alias, because webpack uses the first match.
    if (stage === `build-javascript`) {
        config.resolve.alias = {
            "react-dom/server$": path.join(
                path.dirname(require.resolve(`react-dom/package.json`)),
                `cjs/react-dom-server-legacy.browser.production.js`
            ),
            ...config.resolve.alias,
        }
    }

    actions.replaceWebpackConfig(config)
}

/**
 * Copies each page's <path>/index.html to <path>.html, so GitHub Pages serves it
 * at <path>. With only the folder, it would redirect <path> to <path>/. The folder
 * stays, so old links that end in a slash still work.
 */
exports.onPostBuild = ({ getNodesByType }) => {
    // The home page has no other URL, and Gatsby already makes 404.html
    const skippedPaths = [`/`, `/404`, `/404.html`]

    getNodesByType(`SitePage`).forEach((page) => {
        if (skippedPaths.includes(page.path)) return
        const file = `public${page.path}`
        fs.copyFileSync(`${file}/index.html`, `${file}.html`)
    })
}
