import React from "react"
import { graphql } from "gatsby"
import PropTypes from "prop-types"

import { ACCENT_BLUE } from "../../utils/defs"
import Seo from "../../components/seo"
import Portfolio from "../../components/portfolio/portfolio"
import { getMetaImage } from "../../utils/utils"

const headerData = {
    accentColor: ACCENT_BLUE,
    title: "Gallery",
    sectionTitle: "Photography",
}

const Photography = ({ data }) => {
    return (
        <Portfolio
            headerData={headerData}
            filters={["environment", "portrait", "landscape"]}
            fluidImages={data.allFile.nodes[0].childrenYaml}
        />
    )
}

Photography.propTypes = {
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

export default Photography

const PhotographyHead = ({ data }) => (
    <Seo
        title={`${headerData.sectionTitle} ${headerData.title}`}
        description="Lingene's photography portfolio."
        keywords={[headerData.sectionTitle, headerData.title]}
        metaImage={getMetaImage(data.allFile.nodes[0].childrenYaml)}
    />
)

PhotographyHead.propTypes = Photography.propTypes

export const Head = PhotographyHead

export const pageQuery = graphql`
    query {
        allFile(
            filter: {
                sourceInstanceName: { eq: "galleries" }
                name: { eq: "photography" }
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
