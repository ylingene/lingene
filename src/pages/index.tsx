import React from "react"
import { graphql, type HeadProps } from "gatsby"

import About from "../components/about/about"
import Seo from "../components/seo"
import { getShareImage } from "../utils/utils"
import type { PhotoImage } from "../types/photo"

const Index = () => <About />

export default Index

const IndexHead = ({ data }: HeadProps<IndexData>) => (
    <Seo metaImage={getShareImage(data.profilePicture, "Lingene Yang")} />
)

export const Head = IndexHead

type IndexData = {
    profilePicture: Pick<PhotoImage, "childImageSharp">
}

export const pageQuery = graphql`
    query {
        profilePicture: file(absolutePath: { regex: "/lingene.jpg/" }) {
            childImageSharp {
                ...ImageFragment
            }
        }
    }
`
