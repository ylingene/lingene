import React from "react"
import { graphql } from "gatsby"
import PropTypes from "prop-types"

import About from "../components/about/about"
import Seo from "../components/seo"

const Index = () => <About />

export default Index

const IndexHead = ({ data }) => (
    <Seo
        keywords={[`software`, `engineer`, `Affirm`, `artist`]}
        metaImage={data.profilePicture.childImageSharp.original}
    />
)

IndexHead.propTypes = {
    data: PropTypes.shape({
        profilePicture: PropTypes.shape({
            childImageSharp: PropTypes.shape({
                original: PropTypes.object,
            }),
        }),
    }).isRequired,
}

export const Head = IndexHead

export const pageQuery = graphql`
    query {
        profilePicture: file(absolutePath: { regex: "/lingene.jpg/" }) {
            childImageSharp {
                ...MetaImageFragment
            }
        }
    }
`
