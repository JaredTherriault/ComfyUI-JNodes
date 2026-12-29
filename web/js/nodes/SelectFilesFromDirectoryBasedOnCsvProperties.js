// Dynamic filter node that builds toggleable pill buttons for CSV column values.
// Fetches CSV content from /jnodes_load_text API and constructs per-value pill widgets for each column.
// Click a pill to include a value in the filter. No pills selected for a column = no filter (match all).
// Uses a single DOM widget (addComfyNodeWidget) containing all pill content, same pattern as TextManager.

import { api } from "/scripts/api.js"
import { app } from "/scripts/app.js";
import { $el } from "/scripts/ui.js";
import { utilitiesInstance } from "../common/Utilities.js";
import { SearchBar } from "../common/SearchBar.js";

// Inject pill stylesheet once
const PILL_STYLE_ID = "jnodes-pill-filter-styles";
if (typeof document !== "undefined" && !document.getElementById(PILL_STYLE_ID)) {
	const style = document.createElement("style");
	style.id = PILL_STYLE_ID;
	style.textContent = `
		.jp-jnode-pill-container {
			pointerEvents: auto;
			width: 100%;
			height: 260px;
			display: flex;
			flex-direction: column;
			background: #111;
			border-radius: 4px;
			overflow: hidden;
			box-sizing: border-box;
		}
		.jp-jnode-pill-toolbar {
			display: flex;
			flex-direction: row;
			align-items: center;
			gap: 4px;
			padding: 4px;
			border-bottom: 1px solid #333;
			flex-shrink: 0;
		}
		.jp-jnode-pill-toolbar input[type="text"] {
			background: #222;
			border: 1px solid #444;
			color: #ccc;
			border-radius: 4px;
			padding: 4px 6px;
			font-size: 11px;
			outline: none;
			flex: 1;
			min-width: 0;
		}
		.jp-jnode-pill-toolbar input[type="text"]:focus {
			border-color: #4a9eff;
		}
		.jp-jnode-pill-toolbar .JNodes-search-bar-clear-btn,
		.jp-jnode-pill-toolbar .JNodes-search-bar-match-btn {
			background: #333;
			border: 1px solid #555;
			color: #ccc;
			border-radius: 4px;
			padding: 2px 6px;
			cursor: pointer;
			font-size: 10px;
			flex-shrink: 0;
		}
		.jp-jnode-pill-toolbar .JNodes-search-bar-clear-btn:hover,
		.jp-jnode-pill-toolbar .JNodes-search-bar-match-btn:hover {
			background: #444;
		}
		.jp-jnode-pill-clear-btn {
			background: #333;
			border: 1px solid #555;
			color: #ccc;
			border-radius: 4px;
			padding: 2px 8px;
			cursor: pointer;
			font-size: 10px;
			white-space: nowrap;
			flex-shrink: 0;
		}
		.jp-jnode-pill-clear-btn:hover {
			background: #c0392b;
			color: #fff;
			border-color: #c0392b;
		}
		.jp-jnode-pill-scroll {
			flex: 1;
			overflow-y: auto;
			display: flex;
			flex-direction: column;
			gap: 2px;
			padding: 4px;
		}
		.jp-jnode-pill-section {
			display: block;
			padding: 6px 4px;
			border-bottom: 1px solid #222;
		}
		.jp-jnode-pill-section:last-child {
			border-bottom: none;
		}
		.jp-jnode-pill-column-label {
			font-size: 11px;
			font-weight: 600;
			color: #ccc;
			text-transform: uppercase;
			letter-spacing: 0.4px;
			padding: 0 0 4px 0;
		}
		.jp-jnode-pill-row {
			display: flex;
			flex-wrap: wrap;
			gap: 4px;
		}
		.jp-jnode-pill {
			display: inline-flex;
			align-items: center;
			padding: 3px 8px;
			border-radius: 10px;
			font-size: 10px;
			font-family: inherit;
			cursor: pointer;
			user-select: none;
			background: #2a2a2a;
			color: #999;
			border: 1px solid #444;
			transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
			white-space: nowrap;
			line-height: 1.3;
		}
		.jp-jnode-pill:hover {
			background: #363636;
			color: #bbb;
			border-color: #555;
		}
		.jp-jnode-pill.selected {
			background: #4a9eff;
			color: #fff;
			border-color: #4a9eff;
			box-shadow: 0 0 4px rgba(74, 158, 255, 0.25);
		}
		.jp-jnode-pill.selected:hover {
			background: #5caaff;
			border-color: #5caaff;
		}
		.jp-jnode-pill-empty {
			font-size: 10px;
			color: #666;
			font-style: italic;
			padding: 2px 0;
		}
	`;
	document.head.appendChild(style);
}

// Pill-level + section-level search filtering.
// If column name matches search → show all pills in that section.
// If individual pill value matches → show only matching pills.
// Sections where nothing matches are hidden.
function filterPillsBySearch(scrollArea, searchText, matchAny) {
	const trimmed = searchText.trim().toLowerCase();
	const tokens = trimmed ? trimmed.split(/\s+/) : [];

	const sections = scrollArea.querySelectorAll(".jp-jnode-pill-section");
	for (const section of sections) {
		const columnLabel = section.querySelector(".jp-jnode-pill-column-label");
		const columnName = columnLabel ? columnLabel.textContent.toLowerCase() : "";

		const pills = section.querySelectorAll(".jp-jnode-pill");
		let anyVisible = false;

		for (const pill of pills) {
			const pillText = pill.textContent.toLowerCase();

			const matchFn = (t) => columnName.includes(t) || pillText.includes(t);
			const passes = tokens.length === 0 || (matchAny ? tokens.some(matchFn) : tokens.every(matchFn));

			if (passes) {
				pill.style.display = "";
				anyVisible = true;
			} else {
				pill.style.display = "none";
			}
		}

		// If no pills survived filtering, hide the section entirely
		section.style.display = anyVisible ? "" : "none";
	}
}

function createPillContainer(node) {

	const container = $el("div", {
		className: "jp-jnode-pill-container",
	});

	// ── Toolbar: search + clear all ──────────────────────────
	const toolbar = $el("div", { className: "jp-jnode-pill-toolbar" });

	// Scroll area for pill content (searchable by SearchBar)
	const scrollArea = $el("div", { className: "jp-jnode-pill-scroll" });

	// Create SearchBar — it will search scrollArea's children (sections)
	const searchBar = new SearchBar();
	const searchBarEl = searchBar.createSearchBar(scrollArea);
	toolbar.appendChild(searchBarEl);

	// Hide the randomize button (not useful here)
	const randomizeBtn = searchBarEl.querySelector(".JNodes-search-randomize-btn");
	if (randomizeBtn) randomizeBtn.style.display = "none";

	// Clear All button — deselects every pill
	const clearAllBtn = $el("button", {
		className: "jp-jnode-pill-clear-btn",
		textContent: "Clear All",
	});
	clearAllBtn.addEventListener("click", () => {
		const pills = container._pillElements || {};
		for (const key in pills) {
			pills[key].selected = false;
			if (pills[key].element) {
				pills[key].element.classList.remove("selected");
			}
		}
		node.serializeFilters();
	});
	toolbar.appendChild(clearAllBtn);

	container.appendChild(toolbar);
	container.appendChild(scrollArea);

	// Pill-level filtering after SearchBar executes (overrides section-level hiding)
	searchBar._searchBarContainer.addEventListener("searchexecuted", (e) => {
		filterPillsBySearch(scrollArea, e.detail.searchText || "", searchBar._bMatchAny);
	});

	// ── Rebuild: creates sections + pills in scrollArea ──────
	container.rebuild = function(columns, properties, pillElements) {
		container._pillElements = pillElements;

		while (scrollArea.firstChild) {
			scrollArea.removeChild(scrollArea.firstChild);
		}

		if (columns.length === 0) {
			scrollArea.appendChild($el("div", {
				className: "jp-jnode-pill-empty",
				textContent: "No columns found. Click Refresh.",
			}));
			return;
		}

		for (const column of columns) {
			const availableValues = properties[column];

			const pills = availableValues.map(value => {
				const key = `${column}:::${value}`;
				const pill = $el("div", {
					className: "jp-jnode-pill",
					textContent: value,
					dataset: { pillKey: key },
				});

				pill.addEventListener("click", () => {
					const isSelected = pill.classList.toggle("selected");
					pillElements[key].selected = isSelected;
					node.serializeFilters();
				});

				return pill;
			});

			const labelEl = $el("div", {
				className: "jp-jnode-pill-column-label",
				textContent: column,
			});

			const pillRow = $el("div", {
				className: "jp-jnode-pill-row",
			}, pills);

			const section = $el("div", {
				className: "jp-jnode-pill-section",
			}, [labelEl, pillRow]);

			// Expose search terms so SearchBar can filter at section level
			section.getSearchTerms = () => {
				return column + " " + availableValues.join(" ");
			};

			scrollArea.appendChild(section);
		}

		// Re-apply current search to newly created sections
		searchBar.executeSearchWithEnteredSearchText();
	};

	// Expose references for external access
	container.searchBar = searchBar;
	container.scrollArea = scrollArea;

	return container;
}

app.registerExtension({
	name: "JNodes.SelectFilesFromDirectoryBasedOnCsvProperties",

	async beforeRegisterNodeDef(nodeType, nodeData, app) {

		const nodePrototype = nodeType.prototype;

		if (nodeData.name === "JNodes_SelectFilesFromDirectoryBasedOnCsvProperties") {

			const onNodeCreated = nodePrototype.onNodeCreated;
			nodePrototype.onNodeCreated = function () {

				onNodeCreated ? onNodeCreated.apply(this, []) : undefined;

				const node = this;

				// All pill DOM elements indexed by "column:::value" for fast lookup
				this.pillElements = {};

				const init = () => {

					this.input_folder_widget = this.widgets[0];
					this.csv_path_widget = this.widgets[1];
					this.filename_column_widget = this.widgets[2];
					this.filter_data_widget = this.widgets[3];
					this.extension_filter_widget = this.widgets[4];
					this.limit_widget = this.widgets[5];

					// Set filter_data to read-only
					if (this.filter_data_widget && this.filter_data_widget.inputEl) {
						this.filter_data_widget.inputEl.readOnly = true;
					}

					const oldSize = this.size;
					this.refresh_button = this.addWidget(
						"button",
						"refresh",
						null,
						() => {
							this.rebuildFilterWidgets();
						}
					);
					const newSize = this.size;
					this.setSize(new Float32Array([oldSize[0], newSize[1]]));

					// Create the single pill container and register as one DOM widget
					this.pillContainer = createPillContainer(node);

					this.pillWidget = utilitiesInstance.addComfyNodeWidget(
						node,
						this.pillContainer,
						"pill_filters",
						"pill_filters",
						{
							serialize: false,
							hideOnZoom: false,
						}
					);

					// Fixed height for the pill area (toolbar + scrollable content)
					const pillAreaHeight = 260;
					this.pillWidget.computeSize = function(width) {
						return [width, pillAreaHeight];
					};

					// Ensure the wrapper chain doesn't expand beyond the computed size
					this.pillWidget.element.style.overflow = "hidden";
					if (this.pillWidget.parentEl) {
						this.pillWidget.parentEl.style.overflow = "hidden";
					}
				};

				init();

				// ── Fetch CSV properties ──────────────────────────────────

				this.fetchCSVProperties = async function (csvPath) {

					try {
						const response = await api.fetchApi(`/jnodes_load_text`, {
							method: "POST",
							body: JSON.stringify({ path: csvPath })
						});

						const decodedString = await utilitiesInstance.decodeReadableStream(response.body);
						const asJson = JSON.parse(decodedString);

						if (asJson?.success && asJson?.payload) {

							const csvText = asJson.payload;
							const lines = csvText.split("\n").filter(line => line.trim().length > 0);

							if (lines.length < 2) {
								return { columns: [], properties: {} };
							}

							const headers = lines[0].split(",").map(h => h.trim());

							const properties = {};
							for (const header of headers) {
								properties[header] = new Set();
							}

							for (let i = 1; i < lines.length; i++) {
								const values = lines[i].split(",").map(v => v.trim());
								for (let j = 0; j < headers.length && j < values.length; j++) {
									if (values[j] !== "") {
										properties[headers[j]].add(values[j]);
									}
								}
							}

							// Filter columns: skip those with >50 unique values or matching filename_column
							const filenameColumn = this.filename_column_widget.value;
							const columns = [];

							for (const header of headers) {
								if (properties[header].size > 50) {
									continue;
								}
								if (filenameColumn !== "" && header === filenameColumn) {
									continue;
								}
								columns.push(header);
							}

							const resultProperties = {};
							for (const col of columns) {
								resultProperties[col] = [...properties[col]].sort();
							}

							return { columns: columns, properties: resultProperties };
						}

					} catch (e) {
						console.error(`Could not fetch CSV properties from "${csvPath}": ${e}`);
					}

					return { columns: [], properties: {} };
				};

				// ── Serialize all pill states to JSON ─────────────────────

				this.serializeFilters = function () {

					const filterObj = {};

					for (const key in this.pillElements) {
						const entry = this.pillElements[key];
						if (entry.selected) {
							if (!filterObj[entry.column]) {
								filterObj[entry.column] = [];
							}
							filterObj[entry.column].push(entry.value);
						}
					}

					const filterJson = JSON.stringify(filterObj);

					this.filter_data_widget.value = filterJson;
					this.setOutputData(0, filterJson);
				};

				// ── Rebuild all filter widgets from CSV ───────────────────

				this.rebuildFilterWidgets = async function () {

					const csvPath = this.csv_path_widget.value;

					if (!csvPath || csvPath.trim() === "") {
						this.pillElements = {};
						this.pillContainer.rebuild([], {}, this.pillElements);
						this.filter_data_widget.value = "{}";
						this.setOutputData(0, "{}");
						return;
					}

					const { columns, properties } = await this.fetchCSVProperties(csvPath);

					// Reset pill elements
					this.pillElements = {};

					// Build the pill elements index first (before rebuild, so click handlers have it)
					for (const column of columns) {
						for (const value of properties[column]) {
							this.pillElements[`${column}:::${value}`] = {
								element: null,
								column,
								value,
								selected: false,
							};
						}
					}

					// Rebuild the DOM (this creates the pill elements and wires click handlers)
					this.pillContainer.rebuild(columns, properties, this.pillElements);

					// Now set element references on pillElements (pills are in DOM now)
					for (const key in this.pillElements) {
						const entry = this.pillElements[key];
						const pillEl = this.pillContainer.querySelector(
							`.jp-jnode-pill[data-pill-key="${key}"]`
						);
						if (pillEl) {
							entry.element = pillEl;
						}
					}

					// Restore previous filter selections if any
					const existingFilterJson = this.filter_data_widget.value;
					if (existingFilterJson && existingFilterJson !== "{}") {
						try {
							const existingFilters = JSON.parse(existingFilterJson);

							for (const key in this.pillElements) {
								const entry = this.pillElements[key];
								if (existingFilters[entry.column] && existingFilters[entry.column].includes(entry.value)) {
									entry.selected = true;
									if (entry.element) {
										entry.element.classList.add("selected");
									}
								}
							}
						} catch (e) {
							console.warn("Could not restore previous filter selections:", e);
						}
					}

					this.serializeFilters();
				};

				// ── Restore state on configure ────────────────────────────

				this.onConfigure = function () {

					const filterJson = this.filter_data_widget.value;

					if (filterJson && filterJson !== "{}") {
						this.rebuildFilterWidgets();
					}
				};

			}
		}
	},
});
