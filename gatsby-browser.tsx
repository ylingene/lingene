// custom typefaces
import "@fontsource/inter" // Default weight 400.
import "@fontsource/inter/700.css" // Weight 700.
import "@fontsource/roboto" // Default weight 400.

import "./src/styles/global.scss"

import type { GatsbyBrowser } from "gatsby"
import React from "react"
import Layout from "./src/components/layout/layout"

// Wraps every page in a component
// all props avaiable to a page will be available to Layout (incl. location prop)
export const wrapPageElement: GatsbyBrowser["wrapPageElement"] = ({
    element,
    props,
}) => {
    return <Layout {...props}>{element}</Layout>
}

// Leave restoring the scroll position to Gatsby. The browser does it before Gatsby
// switches pages, so Gatsby would save the new page's position for the old page.
export const onClientEntry: GatsbyBrowser["onClientEntry"] = () => {
    window.history.scrollRestoration = "manual"
}
