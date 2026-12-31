// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// "Get your first channels": the page a new listener sees after a first installation, and whenever the codeplug has no
// channels. Each way adds to the codeplug in the editor as one change that Undo takes back; only Write to Radio reaches
// the radio. Everything it makes is receive only.
// ctx: { api, read(), write() or null, openFile(name, bytes), fromRadio: the codeplug in the editor was read from a radio }
import { importRr, parseRrTone, RrError } from "../codeplug/rr.js?v=abd06c11ff";
import { LIMITS } from "../codeplug/records.js?v=006aa153a2";
import { wideParts, wideOf } from "../codeplug/radiosettings.js?v=075c620c87";
import { page as cat } from "../i18n.js?v=c0ea2b4cfd";
import { openRrImport } from "./rrpart.js?v=d75189c082";

// NOAA Weather Radio (weather.gov/nwr). Canada used the same seven until Weatheradio was switched off in March 2026
export const WEATHER = ["162.400", "162.425", "162.450", "162.475", "162.500", "162.525", "162.550"];
const WEATHER_ZONE = "Weather", MY_ZONE = "My channels";
const SCAN_FROM = 52, SCAN_TO = 54;		// radiosettings.js
export const BANDS = [[136, 174], [400, 480]];	// where the radio receives every mode, MHz
const { t } = cat;		// the texts: sm00z/texts/<language>.json
const RANGES = [
	[t("first.range.1"), 150, 162],
	[t("first.range.2"), 450, 470],
	[t("first.range.3"), 144, 148],
	[t("first.range.4"), 136, 174],
	[t("first.range.5"), 400, 480],
];
export const MODES = [["FMN", t("first.fm_narrow")], ["FM", t("first.fm_wide")], ["DMR", "DMR"], ["P25", "P25"], ["NXDN", "NXDN"]];
const CODE_NAME = { FMN: "first.code.tone", FM: "first.code.tone", DMR: "first.code.cc", P25: "NAC", NXDN: "RAN" };
const optional = (mode) => t("first.optional", { code: t(CODE_NAME[mode]) });
// A text with **bold** parts, as the page's nodes
const rich = (h, text) => text.split("**").map((x, i) => (i % 2 ? h("b", {}, x) : x));

const newRow = () => ({ freq: "", name: "", mode: "FMN", code: "" });
const st = { open: null, rows: [newRow()], from: "150", to: "162", saved: false };

const mhz = (text) => (/^\d{2,4}([.,]\d{1,6})?$/.test(text.trim()) ? Number(text.trim().replace(",", ".")) : NaN);
const bandOf = (f) => BANDS.find(([a, b]) => f >= a && f <= b) ?? null;

// The code as the importer reads it, by mode; null when it can't be one
export function codeText(mode, text) {
	const s = text.trim();
	if (!s) return "";
	const out = mode === "DMR" ? `CC ${s.replace(/^cc\s*/i, "")}` : mode === "P25" ? `NAC ${s.replace(/^nac\s*/i, "").padStart(3, "0")}`
		: mode === "NXDN" ? `RAN ${s.replace(/^ran\s*/i, "")}` : s;
	const key = { DMR: "cc", P25: "nac", NXDN: "ran" }[mode] ?? "tone";
	return parseRrTone(out)[key] === undefined ? null : out;
}

// What is wrong with a typed row, or null
export function rowProblem(r) {
	const f = mhz(r.freq);
	if (!Number.isFinite(f)) return t("first.bad.freq");
	if (!bandOf(f)) return t("first.bad.band");
	return codeText(r.mode, r.code) === null ? t({ DMR: "first.bad.cc", P25: "first.bad.nac", NXDN: "first.bad.ran" }[r.mode] ?? "first.bad.tone") : null;
}

// The rows into the codeplug, in one zone that grows; returns the importer's {counts, notes}
export function addRows(m, rows, zoneName) {
	return importRr(m, { kind: "conv", sections: [{ name: zoneName, rows: rows.map((r) => ({ tag: "", input: "", toneIn: "", desc: "", freq: mhz(r.freq).toFixed(6),
		alpha: r.name.trim() || mhz(r.freq).toFixed(4), mode: r.mode, tone: codeText(r.mode, r.code) })) }] },
	{ hamTx: false, zones: true, zoneName, mergeZones: true, systems: false });
}

const hasFm = (m, hz) => m.channels.some((c) => c.rxHz === hz && c.mode === "fm" && !c.kind);
export const weatherMissing = (m) => WEATHER.filter((f) => !hasFm(m, Math.round(Number(f) * 1e6)));
export const addWeather = (m) => addRows(m, weatherMissing(m).map((f) => ({ freq: f, name: `Weather ${f}`, mode: "FM", code: "" })), WEATHER_ZONE);

// The VFO scan's limits, and the VFO finding the kind of signal from power up
export function setRange(m, from, to) {
	const g = m.general;
	m.general = { ...g, vfoAutoBoot: 1, radioSettings: { ...(g.radioSettings ?? {}), ...wideParts(SCAN_FROM, Math.round(from * 1e6)), ...wideParts(SCAN_TO, Math.round(to * 1e6)) } };
}
export function rangeProblem(from, to) {
	if (!Number.isFinite(from) || !Number.isFinite(to)) return t("first.bad.range");
	if (to <= from) return t("first.bad.order");
	return bandOf(from) && bandOf(from) === bandOf(to) ? null : t("first.bad.both");
}

export function firstTab(ctx) {
	const { api } = ctx, { h, button } = api, m = api.model;
	const bold = (x) => h("b", {}, x), p = (...x) => h("p", {}, ...x), small = (...x) => h("p", { class: "small muted" }, ...x);
	const steps = (...x) => h("ol", {}, ...x.map((s) => h("li", {}, ...[s].flat())));
	const guard = (fn) => {
		let r = null;
		api.change(t("first.undo.add"), () => {
			try {
				r = fn();
			} catch (e) {
				if (!(e instanceof RrError)) throw e;
				return false;
			}
		});
		if (!r) return api.say(t("first.no_room"), "warn");
		const full = r.notes.some((x) => x.code === "too_many_channels" || x.code === "too_many_zones");
		api.say(full ? t("first.some_added") : t("first.added", { n: r.counts.channels }), full ? "warn" : "ok");
	};
	// a file replaces the codeplug (a read asks by itself)
	const replacing = (what, fn) => (api.model.channels.length
		? api.confirmDialog(t("first.replaces", { n: api.model.channels.length }), what, fn) : fn());

	const keep = () => {
		const input = h("input", { type: "file", accept: ".zip,.bin,.data", hidden: true, onchange: async () => {
			const f = input.files?.[0];
			input.value = "";
			if (f) await ctx.openFile(f.name, new Uint8Array(await f.arrayBuffer()));
		} });
		return [
			p(...rich(h, t("first.keep.now"))),
			h("div", { class: "actions" }, button(t("first.read"), ctx.read)),
			p(...rich(h, t("first.keep.backup"))),
			h("div", { class: "actions" }, button(t("first.open_backup"), () => replacing(t("first.open_backup"), () => input.click())), input),
			small(t("first.rx_only")),
		];
	};
	const paste = () => [
		p(t("first.rr.what")),
		steps(t("first.rr.1"), t("first.rr.2"),
			t("first.rr.3")),
		h("div", { class: "actions" }, button(t("first.rr.open"), () => openRrImport(api))),
		small(t("first.rr.terms")),
	];
	const search = () => {
		const pick = h("select", { "aria-label": t("first.range") }, ...RANGES.map(([label, a, b], i) => h("option", { value: String(i), selected: Number(st.from) === a && Number(st.to) === b }, label)),
			h("option", { value: "", selected: !RANGES.some(([, a, b]) => Number(st.from) === a && Number(st.to) === b) }, t("first.own_range")));
		const box = (key, label) => h("label", {}, `${label} `, h("input", { type: "text", inputmode: "decimal", size: 9, id: `first-${key}`, value: st[key], oninput: (e) => { st[key] = e.target.value; pick.value = ""; } }), " MHz");
		const from = box("from", t("first.from")), to = box("to", t("first.to")), wrong = h("p", { class: "small ed-err", role: "alert" });
		pick.addEventListener("change", () => {
			if (pick.value === "") return;
			[, st.from, st.to] = RANGES[pick.value].map(String);
			from.querySelector("input").value = st.from;
			to.querySelector("input").value = st.to;
		});
		const now = [SCAN_FROM, SCAN_TO].map((c) => wideOf(m.general.radioSettings, c)), set = now[0] && now[1];
		const [a, b] = set ? now.map((x) => x / 1e6) : [150, 162], eg = `${Math.floor((a + b) / 2)}000`;
		return [
			p(t("first.search.what")),
			h("div", { class: "first-line" }, pick, from, to),
			wrong,
			h("div", { class: "actions" }, button(t("first.use_range"), () => {
				const a = mhz(st.from), b = mhz(st.to), bad = rangeProblem(a, b);
				if (bad) return void (wrong.textContent = bad);
				api.change(t("first.undo.range"), () => setRange(api.model, a, b));
				api.say(t("first.range_set"), "ok");
			})),
			set ? p(...rich(h, t("first.range_now", { from: now[0] / 1e6, to: now[1] / 1e6 }))) : null,
			steps(rich(h, t("first.search.1")),
				rich(h, t("first.search.2", { keys: [...eg].join(" "), freq: `${eg.slice(0, 3)}.${eg.slice(3)}` })),
				rich(h, t("first.search.3")),
				rich(h, t("first.search.4")),
				rich(h, t("first.search.5"))),
			small(t("first.search.note")),
		];
	};
	const type = () => {
		const list = h("div", { class: "first-rows" }), wrong = h("p", { class: "small ed-err", role: "alert" });
		const draw = () => list.replaceChildren(...st.rows.map((r, i) => {
			const code = h("input", { type: "text", value: r.code, size: 12, placeholder: optional(r.mode), "aria-label": t("first.code_label"), oninput: (e) => (r.code = e.target.value) });
			return h("div", { class: "first-row" },
				h("input", { type: "text", inputmode: "decimal", value: r.freq, size: 10, placeholder: t("first.freq_hint"), "aria-label": t("first.freq_label"), oninput: (e) => (r.freq = e.target.value) }),
				h("input", { type: "text", value: r.name, maxlength: LIMITS.name, placeholder: t("first.name"), "aria-label": t("first.name"), oninput: (e) => (r.name = e.target.value) }),
				h("select", { "aria-label": t("first.kind"), onchange: (e) => { r.mode = e.target.value; code.placeholder = optional(r.mode); } }, ...MODES.map(([v, label]) => h("option", { value: v, selected: v === r.mode }, label))),
				code,
				button(t("first.remove"), () => { st.rows.splice(i, 1); if (!st.rows.length) st.rows.push(newRow()); draw(); }, { quiet: true }));
		}));
		draw();
		return [
			p(...rich(h, t("first.type.what", { zone: MY_ZONE }))),
			list, wrong,
			h("div", { class: "actions" }, button(t("first.another"), () => { st.rows.push(newRow()); draw(); list.lastElementChild.querySelector("input").focus(); }, { quiet: true }),
				button(t("first.add_these"), () => {
					const rows = st.rows.filter((r) => r.freq.trim() || r.name.trim());
					const bad = rows.length ? rows.map(rowProblem).find(Boolean) : t("first.freq_first");
					if (bad) return void (wrong.textContent = bad);
					guard(() => { const r = addRows(api.model, rows, MY_ZONE); st.rows = [newRow()]; return r; });
				})),
			small(t("first.type.note")),
		];
	};
	const weather = () => {
		const left = weatherMissing(m).length;
		return [
			p(...rich(h, t("first.weather.what", { zone: WEATHER_ZONE }))),
			h("div", { class: "actions" }, button(left ? t("first.weather.add") : t("first.weather.added"), () => guard(() => addWeather(api.model)), { disabled: !left })),
			small(t("first.weather.note")),
		];
	};
	const WAYS = [["keep", t("first.way.keep"), t("first.way.keep.note"), keep], ["paste", t("first.way.paste"), t("first.way.paste.note"), paste],
		["search", t("first.way.search"), t("first.way.search.note"), search], ["type", t("first.way.type"), t("first.way.type.note"), type],
		["weather", t("first.way.weather"), t("first.way.weather.note"), weather]];
	const cards = WAYS.map(([key, title, note, body]) => {
		const d = h("details", { class: "first-way", id: `first-way-${key}`, open: st.open === key }, h("summary", {}, h("strong", {}, title), h("span", { class: "small muted" }, note)), h("div", { class: "first-body" }, ...body()));
		d.addEventListener("toggle", () => {
			if (d.open) {
				st.open = key;
				for (const x of cards) if (x !== d) x.open = false;
			} else if (st.open === key) st.open = null;
		});
		return d;
	});
	const nCh = m.channels.length, nZ = m.zones.length, ranged = !!wideOf(m.general.radioSettings, SCAN_FROM);
	return h("div", { class: "first-page" },
		h("h2", {}, t("first.title")),
		p(...rich(h, t("first.intro"))),
		ctx.fromRadio ? null : h("div", { class: "notice action", id: "first-read" }, p(bold(t("first.read_first"))),
			p(t("first.read_why")),
			h("div", { class: "actions" }, button(t("first.read"), ctx.read, { primary: !nCh }))),
		...cards,
		h("div", { class: "first-end" },
			p(bold(nCh ? t("first.have", { channels: nCh, zones: nZ }) : t("first.have_none"))),
			h("div", { class: "actions" }, button(t("first.see"), () => api.show("channels"), { disabled: !nCh, quiet: true }),
				ctx.write ? button(t("first.write"), ctx.write, { primary: true, disabled: !nCh && !(ranged && ctx.fromRadio) }) : null),
			ctx.write ? null : p(t("first.cant_write")),
			nCh ? steps(rich(h, t("first.after.1")),
				t("first.after.2")) : null));
}

// The radio's channels that a codeplug doesn't have (same frequency, name and kind): a write takes them off the radio
export function lostChannels(radio, m) {
	const key = (c) => `${c.rxHz}|${c.name}|${c.mode}|${c.kind ?? 0}`, have = new Set(m.channels.map(key));
	return radio.channels.filter((c) => !have.has(key(c)));
}

// What stands above the empty channel list
export const firstBanner = (api) => api.h("div", { class: "notice info first-banner" }, api.h("p", {}, ...rich(api.h, t("first.banner"))),
	api.button(t("first.button"), () => api.show("first")));
