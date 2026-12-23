/**
 * The menu button is on the page before React has loaded, which can take seconds on a slow
 * connection. React ignores taps from before then, so this script, which runs as soon as the
 * page starts loading, marks the button as tapped. The nav then opens the menu once it's ready.
 */
export const MENU_BUTTON_ID = "mobile-menu-button"

export const earlyMenuTapScript = `
document.addEventListener("click", function (event) {
    var button = event.target.closest("#${MENU_BUTTON_ID}")
    if (button) button.wasTapped = true
})`

/**
 * Only meaningful when the nav first mounts, since later taps mark the button too.
 * Ignores the tap if the visitor has scrolled past the button, because opening the menu stops
 * the page scrolling and they wouldn't see why.
 */
export const wasTappedEarly = (button) =>
    !!button.wasTapped && button.getBoundingClientRect().bottom > 0
