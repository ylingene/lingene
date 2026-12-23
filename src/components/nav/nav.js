import classNames from "classnames/bind"
import React, { useState, useEffect, useRef } from "react"
import { Link } from "gatsby"
import PropTypes from "prop-types"

import Container from "../container/container"
import NavigationDots from "../dots/dots"
import { Instagram } from "../social/social"
import Cross from "../../../content/assets/cross.svg"
import Hamburger from "../../../content/assets/hamburger.svg"
import Logo from "../../../content/assets/logo.svg"
import { HOME_PATH, COLLECTIONS_PATH, PHOTOGRAPHY_PATH } from "../../utils/defs"
import { MENU_BUTTON_ID, wasTappedEarly } from "../../utils/early-menu-tap"

import {
    active,
    icon,
    mobileDots,
    mobileMenu,
    mobileMenuButton,
    mobileMenuOpen,
    mobileNavBar,
    mobileNavigation,
    mobileSocial,
    mobileSubLink,
    navigation,
    navigationContainer,
    navigationLink,
    navigationSubNav,
    navigationSubContainer,
    navigationSubLink,
    navigationSubLinks,
    wrapper,
    wrapperMobile,
} from "./style.scss"

const cx = classNames.bind({
    active,
    navigationLink,
    navigationSubLink,
    mobileMenuOpen,
    mobileSubLink,
})

/**
 * Returns the base or all styles, including active styles, based on an exact or partial match
 * of the path. Partial match only matches the path including trailing forward slash `/`.
 * Utilizes currying partials to store attributes for later use.
 * @param {string} baseStyles - base style classnames to apply if there is no match
 * @param {string} allStyles - base styles including active style classname
 * @param {string} path - the path the link is navigating to
 * @returns object containing the className to apply to the link component
 */
const isActive =
    (baseStyles, allStyles, path) =>
    ({ isCurrent, location }) => {
        const isPartiallyActive = location.pathname === `${path}/`
        const appliedStyles =
            isCurrent || isPartiallyActive ? allStyles : baseStyles
        return { className: appliedStyles }
    }

const NavLink = ({
    children,
    to,
    checkIsActive = false,
    linkStyles = navigationLink,
    ...props
}) => {
    const baseStyles = cx(linkStyles)
    const combinedStyles = cx(linkStyles, active)

    /**
     * getProps will overwrite what's passed into className so the callback must add the base styles
     * required for the link. The purpose of this is set the active style by doing partial matches of
     * /photography and /photography/ but not /photography/collections, since page refreshses add a
     * trailing slash (/). `partiallyActive` prop does not work because it would match
     * /photography/collections
     */
    const linkGetProps = checkIsActive
        ? isActive(baseStyles, combinedStyles, to)
        : undefined
    return (
        <Link
            getProps={linkGetProps}
            className={baseStyles}
            activeClassName={active}
            to={to}
            {...props}
        >
            {children}
        </Link>
    )
}

NavLink.propTypes = {
    children: PropTypes.node.isRequired,
    to: PropTypes.string.isRequired,
    checkIsActive: PropTypes.bool,
    linkStyles: PropTypes.oneOfType([PropTypes.string, PropTypes.array]),
}

const MobileNavLink = ({ children, isSubLink = false, ...props }) => {
    const mobileLinkStyles = [navigationLink, { mobileSubLink: isSubLink }]
    return (
        <NavLink linkStyles={mobileLinkStyles} {...props}>
            {children}
        </NavLink>
    )
}

MobileNavLink.propTypes = {
    children: PropTypes.node.isRequired,
    isSubLink: PropTypes.bool,
}

const MainNav = () => (
    <div className={wrapper}>
        <Link to={HOME_PATH}>
            <Logo className={icon} alt="logo" />
        </Link>
        <nav className={navigation}>
            <NavLink to={HOME_PATH}>About</NavLink>
            <span className={navigationSubNav}>
                <NavLink partiallyActive={true} to={PHOTOGRAPHY_PATH}>
                    Photography
                </NavLink>
                <div className={navigationSubContainer}>
                    <div className={navigationSubLinks}>
                        <NavLink
                            to={PHOTOGRAPHY_PATH}
                            checkIsActive={true}
                            linkStyles={navigationSubLink}
                        >
                            Gallery
                        </NavLink>
                        <NavLink
                            to={COLLECTIONS_PATH}
                            linkStyles={navigationSubLink}
                            partiallyActive={true}
                        >
                            Collections
                        </NavLink>
                    </div>
                </div>
            </span>
        </nav>
    </div>
)

const MobileNav = ({ location }) => {
    const [isOpen, setIsOpen] = useState(false)
    const menuButtonRef = useRef(null)

    useEffect(() => {
        if (wasTappedEarly(menuButtonRef.current)) {
            setIsOpen(true)
        }
    }, [])

    useEffect(() => {
        // prevent scrolling when mobile nav is open
        if (isOpen) {
            document.body.style.overflow = "hidden"
        } else {
            document.body.style.overflow = "unset"
        }
    }, [isOpen])

    return (
        <div className={wrapperMobile}>
            <div className={mobileNavBar}>
                <Link to={HOME_PATH} onClick={() => setIsOpen(false)}>
                    <Logo className={icon} alt="logo" />
                </Link>
                <button
                    aria-controls="mobile-menu"
                    aria-expanded={isOpen}
                    aria-label="Menu"
                    className={mobileMenuButton}
                    id={MENU_BUTTON_ID}
                    onClick={() => setIsOpen(!isOpen)}
                    ref={menuButtonRef}
                >
                    {!isOpen ? (
                        <Hamburger className={icon} alt="menu" />
                    ) : (
                        <Cross className={icon} alt="close menu" />
                    )}
                </button>
            </div>
            {/* Mobile menu shown with mobileMenuOpen class when isOpen is true and hidden when false */}
            <div
                id="mobile-menu"
                className={cx(mobileMenu, { mobileMenuOpen: isOpen })}
            >
                <nav className={mobileNavigation}>
                    <MobileNavLink
                        onClick={() => setIsOpen(false)}
                        to={HOME_PATH}
                    >
                        About
                    </MobileNavLink>
                    <div>Photography</div>
                    <MobileNavLink
                        checkIsActive={true}
                        isSubLink={true}
                        onClick={() => setIsOpen(false)}
                        to={PHOTOGRAPHY_PATH}
                    >
                        Gallery
                    </MobileNavLink>
                    <MobileNavLink
                        isSubLink={true}
                        onClick={() => setIsOpen(false)}
                        partiallyActive={true}
                        to={COLLECTIONS_PATH}
                    >
                        Collections
                    </MobileNavLink>
                </nav>
                <div className={mobileSocial}>
                    <Instagram />
                </div>
                <div className={mobileDots}>
                    <NavigationDots location={location} />
                </div>
            </div>
        </div>
    )
}

MobileNav.propTypes = {
    location: PropTypes.shape({
        pathname: PropTypes.string,
    }).isRequired,
}

// wrapper & wrapperMobile css media queries determines which nav to display
const Nav = ({ location }) => (
    <Container className={navigationContainer}>
        <MainNav />
        <MobileNav location={location} />
    </Container>
)

Nav.propTypes = {
    location: PropTypes.shape({
        pathname: PropTypes.string,
    }).isRequired,
}

export default Nav
