import classNames from "classnames/bind"
import React from "react"

import type { LocationProps } from "../../types/location"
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

type ColorDotProps = {
    className?: string
    isLarge?: boolean
}

type DotProps = ColorDotProps & { colorClassName: string }

const Dot = ({ className, colorClassName, isLarge = false }: DotProps) => (
    <div className={cx(className, colorClassName, { largeDot: isLarge })}></div>
)

export const BlueDot = ({ className, isLarge = false }: ColorDotProps) => (
    <Dot className={className} colorClassName={blueDot} isLarge={isLarge} />
)

export const GreenDot = ({ className, isLarge = false }: ColorDotProps) => (
    <Dot className={className} colorClassName={greenDot} isLarge={isLarge} />
)

export const RedDot = ({ className, isLarge = false }: ColorDotProps) => (
    <Dot className={className} colorClassName={redDot} isLarge={isLarge} />
)

const Dots = ({ location }: LocationProps) => {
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

export default Dots
