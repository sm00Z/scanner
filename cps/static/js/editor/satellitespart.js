// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// The Satellites page (satellites.js): which satellites the radio works out passes for, their frequencies and their orbit data
import { AMATEUR, GOOD_DAYS, KNOWN, SATELLITES_MAX, SAT_FREQS, SAT_NAME, SAT_USES, USED_DAYS, ageDays, askOrbits, keepOrbits, keptOrbit, mayAsk, parseOrbits, useOrbits } from "../codeplug/satellites.js?v=254d200e31";
import { SM00Z_RX_BANDS } from "./firmwarefeatures.js?v=0e1d570886";
import { mhz, parseFreq } from "../codeplug/fields.js?v=33f6aa5be1";
import { page } from "../i18n.js?v=c0ea2b4cfd";
import { inApp } from "../flasher/phoneapp.js?v=fe2058ac57";

const off = new Map();	// satellites of one's own that were unticked: still offered while the editor is open
const LATIN = /[^\x20-\xFF]/g;

export function satellitesTab({ S, h, t, change, button, dialog, say, refresh, getOrbits }) {
	const m = S.model, list = m.satellites ??= [], edit = (fn) => change(t("editor.undo.edit"), fn);
	const clock = (d) => page.date(d, { hour: "numeric", minute: "2-digit" });
	const names = (l) => l.map((s) => s.name).join(", ");
	const lacking = () => list.filter((s) => !s.orbit || ageDays(s.orbit) > USED_DAYS);

	// --- Orbit data ---
	const apply = (count, found) => {	// what came is kept: the ticked ones take theirs
		let n = 0;
		edit(() => ((n = useOrbits(m)) ? undefined : false));
		if (!list.length) return say(t("editor.sat.kept", { n: count }), "ok");
		const without = lacking();
		say([n ? t("editor.sat.updated", { n }) : found ? t("editor.sat.same") : "", without.length ? t("editor.sat.not_in", { names: names(without) }) : ""].filter(Boolean).join(" "), without.length ? "warn" : "ok");
		refresh();
	};
	const ask = async (what, el) => {
		const wait = mayAsk(what);
		if (wait) {	// its data is here already
			apply(0, true);
			return say(t("editor.sat.wait", { time: clock(wait) }), "warn");
		}
		el.disabled = true;
		try {
			apply((await askOrbits(what, getOrbits ? { get: (url, w) => getOrbits(w) } : {})).length, true);
		} catch (e) {
			say(t(`editor.sat.err_${e.key ?? "offline"}`), "warn");
			refresh();
		} finally {
			el.disabled = false;
		}
	};
	const file = h("input", { type: "file", accept: ".csv,.json,.txt,.tle,.3le,text/*", hidden: true, onchange: async () => {
		const f = file.files[0];
		file.value = "";
		if (!f) return;
		const got = f.size < 32e6 ? parseOrbits(await f.text()) : [];
		if (!got.length) return say(t("editor.sat.bad_file", { file: f.name }), "warn");
		keepOrbits(got);
		apply(got.length, true);
	} });
	const oldest = list.filter((s) => s.orbit).reduce((a, s) => Math.max(a, ageDays(s.orbit)), -Infinity), missing = list.filter((s) => !s.orbit);
	const age = () => {
		if (!list.length) return t("editor.sat.pick_first");
		if (missing.length === list.length) return t("editor.sat.no_data");
		const days = Math.max(0, Math.floor(oldest)), how = days ? t("editor.sat.age", { n: days }) : t("editor.sat.today");
		return `${how} ${t(oldest > USED_DAYS ? "editor.sat.too_old" : oldest > GOOD_DAYS ? "editor.sat.old" : "editor.sat.good", { good: GOOD_DAYS, days: USED_DAYS })}`;
	};
	const update = button(t("editor.sat.update"), () => ask(AMATEUR, update), { primary: true });
	// Not in the amateur satellites' file: one more click for each, once that file was asked for
	const alone = mayAsk(AMATEUR) || lacking().some((s) => mayAsk(s.catalog)) ? lacking().map((s) => {
		const b = button(t("editor.sat.get_one", { name: s.name }), () => ask(s.catalog, b), { quiet: true });
		return b;
	}) : [];

	// --- The satellites ---
	const mine = (s) => !KNOWN.some((k) => k.catalog === s.catalog);
	const rows = [...list, ...KNOWN.filter((k) => !list.some((s) => s.catalog === k.catalog)), ...[...off.values()].filter((o) => !list.some((s) => s.catalog === o.catalog))];
	const add = (s) => ({ name: s.name, catalog: s.catalog, freqs: s.freqs.map((f) => [...f]), orbit: s.orbit ?? keptOrbit(s.catalog) });
	const tick = (s, on) => {
		if (on && list.length >= SATELLITES_MAX) {
			refresh();
			return say(t("editor.sat.full", { max: SATELLITES_MAX }), "warn");
		}
		if (!on && mine(s)) off.set(s.catalog, s);
		return edit(() => { m.satellites = on ? [...list, add(s)] : list.filter((x) => x !== s); });
	};
	const freqText = (s) => s.freqs.map(([hz, use]) => (s.freqs.length > 1 || use ? `${mhz(hz)} ${t(`editor.sat.use_${SAT_USES[use] ?? "data"}`)}` : mhz(hz))).join(", ");

	const form = (s) => {	// s: one of the list, one offered, or null: a new one
		const field = (label, el) => h("label", { class: "sat-field" }, h("span", {}, label), el);
		const name = h("input", { type: "text", maxlength: SAT_NAME, value: s?.name ?? "" }), number = h("input", { type: "text", inputmode: "numeric", maxlength: 10, value: s?.catalog ?? "" });
		const freqs = Array.from({ length: SAT_FREQS }, (_, i) => {
			const f = s?.freqs[i], label = t("editor.sat.freq_n", { n: i + 1 });
			return [h("input", { type: "text", inputmode: "decimal", value: f ? mhz(f[0]) : "", placeholder: "145.800", "aria-label": label }),
				h("select", { "aria-label": `${label}: ${t("editor.sat.for")}` }, ...SAT_USES.map((u, k) => h("option", { value: k, selected: (f?.[1] ?? 0) === k }, t(`editor.sat.use_${u}`))))];
		});
		const wrong = h("p", { class: "form-error", role: "alert" }), listed = s && list.includes(s);
		const save = (close) => {
			const n = { name: name.value.replace(LATIN, "").trim(), catalog: Number(number.value.trim()), freqs: [], orbit: null };
			const bad = (el, key, more) => { wrong.textContent = t(`editor.sat.bad_${key}`, more); el.focus(); };
			if (!n.name) return bad(name, "name");
			if (!/^\d{1,10}$/.test(number.value.trim()) || n.catalog < 1 || n.catalog > 0xFFFFFFFF) return bad(number, "number");
			if (list.some((x) => x !== s && x.catalog === n.catalog)) return bad(number, "twice", { name: list.find((x) => x !== s && x.catalog === n.catalog).name });
			for (const [el, use] of freqs) {
				if (!el.value.trim()) continue;
				const hz = parseFreq(el.value.trim().replace(",", "."));
				if (!hz || !SM00Z_RX_BANDS.some(([a, b]) => hz >= a && hz <= b)) return bad(el, "freq");
				n.freqs.push([hz, Number(use.value)]);
			}
			if (!n.freqs.length) return bad(freqs[0][0], "no_freq");
			if (!listed && list.length >= SATELLITES_MAX) return void (wrong.textContent = t("editor.sat.full", { max: SATELLITES_MAX }));
			n.orbit = s?.catalog === n.catalog && s.orbit ? s.orbit : keptOrbit(n.catalog);
			close();
			return edit(() => {
				if (listed) Object.assign(s, n);
				else m.satellites = [...list, n];
			});
		};
		dialog(s ? t("editor.sat.edit_title", { name: s.name }) : t("editor.sat.add"), [
			field(t("editor.sat.name"), name), field(t("editor.sat.number"), number), h("p", { class: "small muted" }, t("editor.sat.number_help")),
			h("fieldset", { class: "sat-freqs" }, h("legend", {}, t("editor.sat.freqs")), ...freqs.map((f) => h("div", { class: "sat-freq" }, ...f))), wrong], s ? t("editor.sat.done") : t("editor.sat.add"), save);
	};
	const row = (s) => {
		const on = list.includes(s), box = h("input", { type: "checkbox", checked: on, "aria-label": t("editor.sat.tick", { name: s.name }), onchange: (e) => tick(s, e.target.checked) });
		return h("tr", { "data-sat": String(s.catalog) }, h("td", {}, box), h("td", { class: "sat-name" }, s.name), h("td", { class: "num" }, String(s.catalog)), h("td", {}, freqText(s)),
			h("td", { class: "calls-acts" }, button(t("editor.sat.edit"), () => form(s), { quiet: true })));
	};
	return h("div", { class: "ed-scanner satellites" },
		h("h2", {}, t("editor.tab.satellites")), h("p", { class: "small muted" }, `${t("editor.sat.intro")} ${t("editor.sat.experimental")}`),
		h("h3", {}, t("editor.sat.orbit")), h("p", { class: "sat-age" }, age(), missing.length && missing.length < list.length ? ` ${t("editor.sat.none_for", { names: names(missing) })}` : ""),
		h("div", { class: "w2-btns" }, ...(inApp && !getOrbits ? [] : [update]), ...alone, button(t("editor.sat.use_file"), () => file.click(), { quiet: !inApp || !!getOrbits, primary: inApp && !getOrbits }), file),
		h("p", { class: "small muted" }, t(inApp && !getOrbits ? "editor.sat.help_file" : "editor.sat.help")),
		h("h3", {}, t("editor.sat.list", { n: list.length, max: SATELLITES_MAX })),
		h("div", { class: "ed-scanner-table calls-table" }, h("table", {}, h("thead", {}, h("tr", {}, ...["", t("editor.sat.name"), t("editor.sat.number"), t("editor.sat.freqs"), ""].map((x) => h("th", {}, x)))),
			h("tbody", {}, ...rows.map(row)))),
		h("div", { class: "w2-btns" }, button(t("editor.sat.add"), () => form(null), { quiet: true })),
		h("p", { class: "small muted" }, t("editor.sat.reminder")));
}
