// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z: Radio > Listening > Weather alert places (weatherplaces.js): chosen by state and county, or by their number
import { WEATHER_PLACES_MAX, WEATHER_NAME_MAX, states, countiesOf, suggestedName, placeName, placeCode, codeText } from "../codeplug/weatherplaces.js?v=aa0048a2c0";

let state = "";		// kept over a redraw

export function weatherPart({ g, S, h, t, change }) {
	const places = g.weatherPlaces ?? [];
	const put = (next) => change(t("editor.undo.edit"), () => (S.model.general = { ...S.model.general, weatherPlaces: next.length ? next : null }));
	const err = h("p", { class: "small ed-err", role: "alert" });
	const full = places.length >= WEATHER_PLACES_MAX;
	const add = (code, name) => {
		if (places.some((p) => p.code === code)) err.textContent = t("editor.wx.err_twice");
		else put([...places, { code, name }]);
	};
	const county = h("select", { id: "wx-county", "aria-label": t("editor.wx.county"), disabled: full });
	const fill = () => county.replaceChildren(h("option", { value: "" }, t("editor.wx.county")),
		...(state ? [h("option", { value: "000" }, t("editor.wx.whole_state")), ...countiesOf(state).map((c) => h("option", { value: c.number }, c.name))] : []));
	fill();
	const pick = h("select", { id: "wx-state", "aria-label": t("editor.wx.state"), disabled: full }, h("option", { value: "" }, t("editor.wx.state")),
		...states.map((s) => h("option", { value: s.number }, s.letters)));
	pick.value = state;
	pick.addEventListener("change", () => { state = pick.value; fill(); });
	county.addEventListener("change", () => county.value && add(Number(state + county.value), suggestedName(states.find((s) => s.number === state).letters, county.value)));
	const code = h("input", { id: "wx-code", type: "text", inputmode: "numeric", maxlength: 6, placeholder: "000000", "aria-label": t("editor.wx.code"), disabled: full });
	const byCode = () => {
		const n = placeCode(code.value);
		if (n == null) err.textContent = t("editor.wx.err_code");
		else add(n, "");
	};
	const row = (p, i) => {
		const name = h("input", { type: "text", maxlength: WEATHER_NAME_MAX, value: p.name, "aria-label": `${t("editor.wx.name")} ${codeText(p.code)}` });
		name.addEventListener("change", () => put(places.map((x, k) => (k === i ? { ...x, name: placeName(name.value) } : x))));
		const gone = t("editor.wx.remove", { name: p.name || codeText(p.code) });
		return h("tr", {}, h("td", {}, codeText(p.code)), h("td", {}, name),
			h("td", {}, h("button", { type: "button", class: "btn quiet", "aria-label": gone, title: gone, onclick: () => put(places.filter((_, k) => k !== i)) }, "\u00D7")));
	};
	return h("section", { id: "g-weatherPlaces" },
		h("h3", {}, t("editor.wx.title")),
		h("p", { class: "small muted" }, t("editor.wx.intro", { n: WEATHER_PLACES_MAX })),
		places.length ? h("table", { class: "asnd-steps wx-places" },
			h("thead", {}, h("tr", {}, h("th", {}, t("editor.wx.code")), h("th", {}, t("editor.wx.name")), h("th", {}))),
			h("tbody", {}, ...places.map(row))) : h("p", { class: "small muted" }, t("editor.wx.none")),
		h("div", { class: "asnd-tools" }, pick, county, code, h("button", { type: "button", class: "btn quiet", onclick: byCode, disabled: full }, t("editor.wx.add_code"))),
		err);
}
