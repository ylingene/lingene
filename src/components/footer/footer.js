import React, { useEffect, useState } from "react"
import { graphql, useStaticQuery } from "gatsby"
import PropTypes from "prop-types"

import Container from "../container/container"
import NavigationDots from "../dots/dots"
import { Instagram } from "../social/social"

import { copyright, footer, wrapper } from "./style.scss"

/**
 * Hook that returns the current year. The first render has to match the built
 * HTML, or React reports an error and renders the whole page again. So it starts
 * with the year the site was built, which can be out of date.
 */
const useCurrentYear = () => {
    const { site } = useStaticQuery(graphql`
        query {
            site {
                buildTime(formatString: "YYYY")
            }
        }
    `)
    const [year, setYear] = useState(site.buildTime)
    useEffect(() => setYear(new Date().getFullYear()), [])
    return year
}

const Footer = ({ location }) => {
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

Footer.propTypes = {
    location: PropTypes.shape({
        pathname: PropTypes.string,
    }).isRequired,
}

export default Footer
