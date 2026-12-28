import classNames from "classnames/bind"
import React from "react"

import { container } from "./style.scss"

// This is called without bind(), which works but isn't allowed by its types
type UnboundClassNames = OmitThisParameter<typeof classNames>

const Container = ({
    children,
    className = ``,
}: {
    children: React.ReactNode
    className?: string
}) => (
    <div className={(classNames as UnboundClassNames)(container, className)}>
        {children}
    </div>
)

export default Container
