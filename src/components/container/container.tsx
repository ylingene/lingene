import classNames from "classnames"
import React from "react"

import { container } from "./style.scss"

const Container = ({
    children,
    className = ``,
}: {
    children: React.ReactNode
    className?: string
}) => <div className={classNames(container, className)}>{children}</div>

export default Container
