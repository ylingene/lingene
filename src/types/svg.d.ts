// Icons become React components. See onCreateWebpackConfig in gatsby-node.js.
declare module "*.svg" {
    import type { FunctionComponent, SVGProps } from "react"

    const Icon: FunctionComponent<SVGProps<SVGSVGElement> & { alt?: string }>
    export default Icon
}
