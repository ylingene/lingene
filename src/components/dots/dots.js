import classNames from "classnames/bind"
import React from "react"
import PropTypes from "prop-types"

import { COLLECTIONS, ILLUSTRATIONS, PHOTOGRAPHY } from "../../utils/defs"
import { getPage } from "../../utils/utils"

import {
    blueDot,
    redDot,
    greenDot,
    largeDot,
    dotWrapper,
    navigationDots,
} from "./style.scss"

const cx = classNames.bind({
    blueDot,
    redDot,
    greenDot,
    largeDot,
})

const Dot = ({ className, colorClassName, isLarge = false }) => (
    <div className={cx(className, colorClassName, { largeDot: isLarge })}></div>
)

Dot.propTypes = {
    className: PropTypes.string,
    colorClassName: PropTypes.string.isRequired,
    isLarge: PropTypes.bool,
}

const colorDotPropTypes = {
    className: PropTypes.string,
    isLarge: PropTypes.bool,
}

export const BlueDot = ({ className, isLarge = false }) => (
    <Dot className={className} colorClassName={blueDot} isLarge={isLarge} />
)
BlueDot.propTypes = colorDotPropTypes

export const GreenDot = ({ className, isLarge = false }) => (
    <Dot className={className} colorClassName={greenDot} isLarge={isLarge} />
)
GreenDot.propTypes = colorDotPropTypes

export const RedDot = ({ className, isLarge = false }) => (
    <Dot className={className} colorClassName={redDot} isLarge={isLarge} />
)
RedDot.propTypes = colorDotPropTypes

const Dots = ({ location }) => {
    const currentPage = getPage(location)
    return (
        <div className={navigationDots}>
            <div className={dotWrapper}>
                <BlueDot isLarge={PHOTOGRAPHY === currentPage} />
            </div>
            <div className={dotWrapper}>
                <RedDot isLarge={COLLECTIONS === currentPage} />
            </div>
            <div className={dotWrapper}>
                <GreenDot isLarge={ILLUSTRATIONS === currentPage} />
            </div>
        </div>
    )
}

Dots.propTypes = {
    location: PropTypes.shape({
        pathname: PropTypes.string,
    }).isRequired,
}

export default Dots
