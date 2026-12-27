import classNames from "classnames/bind"
import React from "react"

import { ACCENT_BLUE, ACCENT_GREEN, ACCENT_RED } from "../../utils/defs"

import {
    borderBlue,
    borderGreen,
    borderRed,
    description as descriptionStyle,
    header as headerStyle,
    title as titleStyle,
} from "./style.scss"

const cx = classNames.bind({
    borderBlue,
    borderGreen,
    borderRed,
})

type AccentColor = typeof ACCENT_BLUE | typeof ACCENT_GREEN | typeof ACCENT_RED

export type HeaderProps = {
    accentColor: AccentColor
    title: string
    sectionTitle: string
    description?: string
}

const getBorderClasses = (accentColor: AccentColor) =>
    cx({
        borderBlue: accentColor === ACCENT_BLUE,
        borderGreen: accentColor === ACCENT_GREEN,
        borderRed: accentColor === ACCENT_RED,
    })

const Header = ({
    accentColor,
    title,
    sectionTitle,
    description = ``,
}: HeaderProps) => (
    <header className={headerStyle}>
        <div className={titleStyle}>
            <div className={getBorderClasses(accentColor)}></div>
            <div>
                <h3>{title}</h3>
                <h1>{sectionTitle}</h1>
            </div>
        </div>
        {!!description && <div className={descriptionStyle}>{description}</div>}
    </header>
)

export default Header
