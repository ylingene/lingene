import React, { useEffect, useState } from "react"
import { graphql, useStaticQuery } from "gatsby"

import type { LocationProps } from "../../types/location"
import Container from "../container/container"
import NavigationDots from "../dots/dots"
import { Instagram } from "../social/social"

import { copyright, footer, wrapper } from "./style.scss"

type BuildYearQuery = { site: { buildTime: string } }

/**
 * Hook that returns the current year. The first render has to match the built
 * HTML, or React reports an error and renders the whole page again. So it starts
 * with the year the site was built, which can be out of date.
 */
const useCurrentYear = () => {
    const { site } = useStaticQuery<BuildYearQuery>(graphql`
        query {
            site {
                buildTime(formatString: "YYYY")
            }
        }
    `)
    const [year, setYear] = useState<string | number>(site.buildTime)
    useEffect(() => setYear(new Date().getFullYear()), [])
    return year
}

const Footer = ({ location }: LocationProps) => {
    const year = useCurrentYear()
    return (
        <footer>
            <Container className={wrapper}>
                <NavigationDots location={location} />
                <div className={footer}>
                    <Instagram />
                    <div className={copyright}>© Lingene Yang {year}</div>
                </div>
            </Container>
        </footer>
    )
}

export default Footer
