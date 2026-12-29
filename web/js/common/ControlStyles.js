// Restores the browser's default look for plain controls inside JNodes UI.
//
// The ComfyUI frontend resets every element on the page (Tailwind's preflight, in "@layer base"):
// no borders, padding or background on buttons, inputs and dropdowns, no heading sizes, and so on.
// JNodes builds most of its UI from unstyled elements, so without this they render as bare text.
//
// `revert` skips all page styles, layered ones included, and lands on the browser defaults.
// :where() keeps these rules at zero specificity, so any JNodes class or inline style still wins.

import { $el } from "/scripts/ui.js";

// Add this class to the root of any JNodes UI that isn't inside the image drawer.
// It also works directly on a single control.
export const controlsClassName = "JNodes-controls";

$el("style", {
	textContent: `
	:where(.JNodes-image-drawer, .${controlsClassName}) {
		line-height: normal;
	}

	:where(.JNodes-image-drawer, .${controlsClassName}) :where(button, input, select, textarea),
	:where(button, input, select, textarea):where(.${controlsClassName}) {
		margin: revert;
		padding: revert;
		border: revert;
		border-radius: revert;
		background-color: revert;
		color: revert;
		font: revert;
		letter-spacing: revert;
		box-sizing: revert;
	}

	:where(.JNodes-image-drawer, .${controlsClassName}) :where(h1, h2, h3, h4, h5, h6) {
		margin: revert;
		font-size: revert;
		font-weight: revert;
	}

	:where(.JNodes-image-drawer, .${controlsClassName}) :where(td, th) {
		padding: revert;
	}`,
	parent: document.body,
});
