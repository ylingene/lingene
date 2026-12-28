import React from "react"
import { graphql, type HeadProps, type PageProps } from "gatsby"

import { ACCENT_GREEN } from "../utils/defs"
import Seo from "../components/seo"
import Portfolio from "../components/portfolio/portfolio"
import { getMetaImage } from "../utils/utils"
import type { HeaderProps } from "../components/header/header"
import type { Photo } from "../types/photo"

const headerData: HeaderProps = {
    accentColor: ACCENT_GREEN,
    title: "Gallery",
    sectionTitle: "Illustrations",
    description: "Coming soon.",
}

const Illustrations = ({ data }: PageProps<IllustrationsData>) => {
    return (
        <Portfolio
            headerData={headerData}
            fluidImages={data.allFile.nodes[0].childrenYaml}
        />
    )
}

export default Illustrations

const IllustrationsHead = ({ data }: HeadProps<IllustrationsData>) => (
    <Seo
        title={`${headerData.sectionTitle} ${headerData.title}`}
        description={headerData.description}
        metaImage={getMetaImage(data.allFile.nodes[0].childrenYaml)}
    />
)

export const Head = IllustrationsHead

type IllustrationsData = {
    allFile: { nodes: { childrenYaml: Photo[] }[] }
}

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
