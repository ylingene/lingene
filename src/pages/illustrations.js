import React from "react"
import { graphql } from "gatsby"
import PropTypes from "prop-types"

import { ACCENT_GREEN } from "../utils/defs"
import Seo from "../components/seo"
import Portfolio from "../components/portfolio/portfolio"
import { getMetaImage } from "../utils/utils"

const headerData = {
    accentColor: ACCENT_GREEN,
    title: "Gallery",
    sectionTitle: "Illustrations",
    description: "Coming soon.",
}

const Illustrations = ({ data }) => {
    return (
        <Portfolio
            headerData={headerData}
            fluidImages={data.allFile.nodes[0].childrenYaml}
        />
    )
}

Illustrations.propTypes = {
    data: PropTypes.shape({
        allFile: PropTypes.shape({
            nodes: PropTypes.arrayOf(
                PropTypes.shape({
                    childrenYaml: PropTypes.array,
                })
            ),
        }),
    }).isRequired,
}

export default Illustrations

const IllustrationsHead = ({ data }) => (
    <Seo
        title={`${headerData.sectionTitle} ${headerData.title}`}
        description={headerData.description}
        keywords={[headerData.sectionTitle, headerData.title]}
        metaImage={getMetaImage(data.allFile.nodes[0].childrenYaml)}
    />
)

IllustrationsHead.propTypes = Illustrations.propTypes

export const Head = IllustrationsHead

export const pageQuery = graphql`
    query {
        allFile(
            filter: {
                sourceInstanceName: { eq: "galleries" }
                name: { eq: "illustrations" }
            }
        ) {
            nodes {
                childrenYaml {
                    ...GalleryImageFragment
                }
            }
        }
    }
`
