import React from "react"
import { graphql, type HeadProps, type PageProps } from "gatsby"

import { ACCENT_BLUE } from "../../utils/defs"
import Seo from "../../components/seo"
import Portfolio from "../../components/portfolio/portfolio"
import { getMetaImage } from "../../utils/utils"
import type { HeaderProps } from "../../components/header/header"
import type { Photo } from "../../types/photo"

const headerData: HeaderProps = {
    accentColor: ACCENT_BLUE,
    title: "Gallery",
    sectionTitle: "Photography",
}

const Photography = ({ data }: PageProps<PhotographyData>) => {
    return (
        <Portfolio
            headerData={headerData}
            filters={["environment", "portrait", "landscape"]}
            fluidImages={data.allFile.nodes[0].childrenYaml}
        />
    )
}

export default Photography

const PhotographyHead = ({ data }: HeadProps<PhotographyData>) => (
    <Seo
        title={`${headerData.sectionTitle} ${headerData.title}`}
        description="Lingene's photography portfolio."
        metaImage={getMetaImage(data.allFile.nodes[0].childrenYaml)}
    />
)

export const Head = PhotographyHead

type PhotographyData = {
    allFile: { nodes: { childrenYaml: Photo[] }[] }
}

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
