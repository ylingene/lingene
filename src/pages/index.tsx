import React from "react"
import { graphql, type HeadProps } from "gatsby"

import About from "../components/about/about"
import Seo from "../components/seo"
import type { OriginalImage } from "../types/photo"

const Index = () => <About />

export default Index

const IndexHead = ({ data }: HeadProps<IndexData>) => (
    <Seo
        metaImage={{
            ...data.profilePicture.childImageSharp.original,
            alt: "Lingene Yang",
        }}
    />
)

export const Head = IndexHead

type IndexData = {
    profilePicture: { childImageSharp: { original: OriginalImage } }
}

export const pageQuery = graphql`
    query {
        profilePicture: file(absolutePath: { regex: "/lingene.jpg/" }) {
            childImageSharp {
                ...MetaImageFragment
            }
        }
    }
`
