import fs from "fs"
import { createRequire } from "node:module"
import path from "path"
import type { GatsbyNode } from "gatsby"
import { createFilePath } from "gatsby-source-filesystem"

import type {
    AdjacentPost,
    CollectionPageContext,
} from "./src/templates/collection-post"

// Gatsby compiles this file with Parcel, which doesn't support require.resolve
const siteRequire = createRequire(path.resolve(`gatsby-node.ts`))

type CollectionsQuery = {
    allMarkdownRemark: { edges: { node: AdjacentPost }[] }
}

type WebpackRule = {
    test?: RegExp
    include?: string
    exclude?: object
    loader?: string
    options?: object
    parser?: object
}

/** The parts of webpack's config that are used here */
type WebpackConfig = {
    module: { rules: WebpackRule[] }
    resolve: { alias: Record<string, string> }
}

export const createPages: GatsbyNode["createPages"] = async ({
    graphql,
    actions,
}) => {
    const { createPage } = actions

    const collection = path.resolve(`./src/templates/collection-post.tsx`)
    const result = await graphql<CollectionsQuery>(`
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
    const posts = result.data!.allMarkdownRemark.edges

    posts.forEach((post, index) => {
        const previous =
            index === posts.length - 1 ? null : posts[index + 1].node
        const next = index === 0 ? null : posts[index - 1].node

        createPage<CollectionPageContext>({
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

export const onCreateNode: GatsbyNode["onCreateNode"] = ({
    node,
    actions,
    getNode,
}) => {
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
export const onCreateWebpackConfig: GatsbyNode["onCreateWebpackConfig"] = ({
    actions,
    getConfig,
    rules,
    stage,
}) => {
    const icons = {
        test: /\.svg$/,
        include: path.resolve(`./content/assets`),
    }

    // Gatsby would otherwise also load the icons as image files
    const config: WebpackConfig = getConfig()
    const { test }: WebpackRule = rules.images()
    const imageRule = config.module.rules.find(
        (rule) => String(rule.test) === String(test)
    )!
    imageRule.exclude = { and: [icons.test, icons.include] }

    config.module.rules.push({
        ...icons,
        loader: siteRequire.resolve(`@svgr/webpack`),
        // Keep each icon as it's drawn. SVGO would remove its viewBox and title.
        options: { svgo: false },
    })

    // Fail the build when a file imports a name that doesn't exist, such as a
    // misspelled class name from a stylesheet. Webpack would otherwise only warn, and
    // the element would lose its styles.
    config.module.rules.push({
        include: path.resolve(`./src`),
        parser: { exportsPresence: `error` },
    })

    // gatsby-plugin-image only needs React's non-streaming server renderer, so
    // leave out the streaming one. This has to come before Gatsby's own
    // react-dom alias, because webpack uses the first match.
    if (stage === `build-javascript`) {
        config.resolve.alias = {
            "react-dom/server$": path.join(
                path.dirname(siteRequire.resolve(`react-dom/package.json`)),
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
export const onPostBuild: GatsbyNode["onPostBuild"] = ({ getNodesByType }) => {
    // The home page has no other URL, and Gatsby already makes 404.html
    const skippedPaths = [`/`, `/404`, `/404.html`]

    getNodesByType(`SitePage`).forEach((page) => {
        if (skippedPaths.includes(page.path as string)) return
        const file = `public${page.path}`
        fs.copyFileSync(`${file}/index.html`, `${file}.html`)
    })
}
