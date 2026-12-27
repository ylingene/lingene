import classNames from "classnames/bind"
import React, { useState, useEffect } from "react"

import type { Photo } from "../../types/photo"
import Container from "../container/container"
import Gallery from "../gallery/gallery"
import Header, { type HeaderProps } from "../header/header"

import { filter as filterStyle, filterActive, filters } from "./style.scss"

const cx = classNames.bind({
    filterStyle,
    filterActive,
    filters,
})

type FiltersProps = {
    filterValues: string[]
    activeFilter: string
    onFilterUpdate: (filter: string) => void
}

const Filters = ({
    filterValues,
    activeFilter,
    onFilterUpdate,
}: FiltersProps) => {
    return (
        <div className={filters}>
            {filterValues.map((filter) => (
                <button
                    key={filter}
                    className={cx({
                        filterStyle: true,
                        filterActive: filter === activeFilter,
                    })}
                    onClick={() => onFilterUpdate(filter)}
                    onMouseDown={(e) => e.preventDefault()}
                >
                    {filter}
                </button>
            ))}
        </div>
    )
}

type PortfolioProps = {
    headerData: HeaderProps
    filters?: string[]
    fluidImages: Photo[]
}

const Portfolio = ({
    headerData,
    filters = [],
    fluidImages,
}: PortfolioProps) => {
    const allFilters = ["all"].concat(filters)
    const [activeFilter, updateActiveFilter] = useState(allFilters[0])
    const [displayedImages, setDisplayedImages] = useState(fluidImages)

    /**
     * Based on the activeFilter, filter the images that are displayed
     * determined by the image's type attribute. Updates the displayedImages,
     * which is passed into the Gallery component
     */
    useEffect(() => {
        if (activeFilter === "all") {
            setDisplayedImages(fluidImages)
        } else {
            setDisplayedImages(
                fluidImages.filter((image) => image.type === activeFilter)
            )
        }
    }, [activeFilter, fluidImages])

    return (
        <Container>
            <Header {...headerData} />
            {filters.length > 0 && (
                <Filters
                    filterValues={allFilters}
                    activeFilter={activeFilter}
                    onFilterUpdate={updateActiveFilter}
                />
            )}
            <Gallery fluidImages={displayedImages} />
        </Container>
    )
}

export default Portfolio
