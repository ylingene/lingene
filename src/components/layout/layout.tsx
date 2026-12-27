import React from "react"

import type { LocationProps } from "../../types/location"
import Footer from "../footer/footer"
import Nav from "../nav/nav"

import { mainContent, mainWrapper } from "./style.scss"

const Layout = ({
    location,
    children,
}: LocationProps & { children: React.ReactNode }) => {
    return (
        <div className={mainWrapper}>
            <Nav location={location} />
            <main className={mainContent}>{children}</main>
            <Footer location={location} />
        </div>
    )
}

export default Layout
