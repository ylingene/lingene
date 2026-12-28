import React from "react"
import { Link, useStaticQuery, graphql } from "gatsby"
import { GatsbyImage, type IGatsbyImageData } from "gatsby-plugin-image"

import Container from "../container/container"
import { BlueDot, RedDot } from "../dots/dots"
import SocialLinks from "../social/social"
import { COLLECTIONS_PATH, PHOTOGRAPHY_PATH } from "../../utils/defs"

import {
    aboutMe,
    aboutSection,
    aboutWrapper,
    dot,
    header,
    headerLine,
    link,
    links,
    pictureWrapper,
    profilePicture,
    square,
    wrapper,
} from "./style.scss"

type ProfileQuery = {
    profilePicture: { childImageSharp: { gatsbyImageData: IGatsbyImageData } }
    site: { siteMetadata: { author: { name: string } } }
}

const Picture = ({
    author,
    image,
}: {
    author: { name: string }
    image: IGatsbyImageData
}) => (
    <div className={square}>
        <GatsbyImage
            image={image}
            alt={author.name}
            className={profilePicture}
            loading="eager"
        />
    </div>
)

const AboutMe = () => (
    <div className={aboutMe}>
        <header className={header}>
            <h1>Lingene</h1>
            <div className={headerLine} />
        </header>
        <p>I'm an engineer and an artist.</p>
        <p>
            I'm currently a staff software engineer at Patreon in San Francisco,
            CA and was previously at Affirm. I graduated with a B.S.E. in
            Computer Science and Engineering from the University of Michigan in
            2018.
        </p>
        <p>
            As an artist, I'm drawn to environments and nature. I capture them
            primarily through photographs, but I also enjoy exploring them
            through other art mediums.
        </p>
        <p>Connect with me:</p>
        <SocialLinks />
    </div>
)

const Works = () => (
    <div>
        <header className={header}>
            <h2>Check out my work</h2>
        </header>
        <div className={links}>
            <Link className={link} to={PHOTOGRAPHY_PATH}>
                Photo Gallery
                <BlueDot className={dot} />
            </Link>
            <Link className={link} to={COLLECTIONS_PATH}>
                Photo Collections
                <RedDot className={dot} />
            </Link>
        </div>
    </div>
)

const About = () => {
    const data = useStaticQuery<ProfileQuery>(graphql`
        query ProfileQuery {
            profilePicture: file(absolutePath: { regex: "/lingene.jpg/" }) {
                childImageSharp {
                    gatsbyImageData(width: 300)
                }
            }
            site {
                siteMetadata {
                    author {
                        name
                    }
                }
            }
        }
    `)

    const image = data.profilePicture.childImageSharp.gatsbyImageData
    const { author } = data.site.siteMetadata
    return (
        <Container className={wrapper}>
            <div className={pictureWrapper}>
                <Picture author={author} image={image} />
            </div>
            <div className={aboutWrapper}>
                <div className={aboutSection}>
                    <AboutMe />
                    <Works />
                </div>
            </div>
        </Container>
    )
}

export default About
