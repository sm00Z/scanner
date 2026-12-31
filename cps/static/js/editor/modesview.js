// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// Copyright (c) 2026 lyra XE1POC (changes)
// The Codeplug Editor's Systems tab and the modes' part of the Radio tab (docs/spec/channel-modes.md): systems of
// every type in one list, each edited in a dialog of its generic header and its type's fields, its entries (sites,
// channels, plan rows) in a table per class, and its secret behind a button. What a type holds comes from its mode
// module (codeplug/mode_*.js); no mode is named here.

import { formDialog, fallbackOptions } from "./views.js?v=6aaeac0ab3";
import { specField, parseSpec, formatSpec, label } from "./modefields.js?v=de323eb434";
import { SYSTEM_TYPES, typeRow, typeName, offeredTypes, offeredKinds } from "../codeplug/modes.js?v=cccba65caf";
import { newSystem, numberSystems, syncModes, SHARE, MODE_LIMITS, KEY_ALGS, KEY_MAX, keyAlg, keyBytes, validKeyHex, newKey, scramblerSeed, scramblerKeyHex } from "../codeplug/channelmodes.js?v=13b155988e";
import { DMR_PRIV } from "../codeplug/records.js?v=006aa153a2";
import { remove } from "../codeplug/model.js?v=0f65274942";


// --- The tab ---

export function systemsTab(api, features) {
	const { model: m, t, h, button } = api;
	const systems = [...(m.systems ?? [])].sort((a, b) => a.number - b.number);
	const types = offeredTypes(m, features);
	const pick = h("select", { "aria-label": t("editor.modes.type") }, ...types.map((x) => h("option", { value: String(x.id) }, t(`editor.mode_name.${x.token}`))));
	const full = systems.length >= MODE_LIMITS.systems;
	const parts = [
		h("p", { class: "small muted" }, t("editor.modes.intro")),
		types.length ? h("div", { class: "ed-bar" }, h("div", { class: "ed-actions" }, pick,
			button(t("editor.modes.add"), () => {
				const s = newSystem(m, Number(pick.value), newName(m, t));
				s.tx = false;	// sm00Z only listens
				systemDialog(api, s, true);
			}, { disabled: full }))) : null,
	];
	if (!systems.length) parts.push(h("p", { class: "grid-empty muted" }, t("editor.empty.systems")));
	else {
		const head = ["#", t("editor.col.name"), t("editor.modes.type"), t("editor.modes.identity"),
			t("editor.modes.class.control"), t("editor.tab.channels"), ""];
		const rows = systems.map((s) => {
			const row = typeRow(s.type), mod = row?.module;
			const used = m.channels.filter((c) => c.system === s).length;
			const actions = mod ? [
				button(t("editor.modes.edit"), () => systemDialog(api, s, false), { quiet: true }),
			] : [];
			return h("tr", { "data-system": String(s.number) },
				h("td", {}, String(s.number)), h("td", {}, s.name), h("td", {}, row ? t(`editor.mode_name.${row.token}`) : typeName(s.type)),
				h("td", {}, mod ? mod.identity(s.fields) : t("editor.modes.type_unknown")),
				h("td", {}, String(s.entries.filter((e) => e.control).length + huntHz(s.entries).length)),
				h("td", {}, String(used)),
				h("td", {}, h("div", { class: "ed-actions" }, ...actions,
					button(t("editor.delete"), () => deleteSystem(api, s), { quiet: true, danger: true }))));
		});
		for (const tr of rows) head.forEach((x, i) => x && tr.children[i].setAttribute("data-label", x));	// (the phone shows a row as a card)
		parts.push(h("div", { class: "table-wrap" }, h("table", { class: "data systems-table" },
			h("thead", {}, h("tr", {}, ...head.map((x) => h("th", {}, x)))), h("tbody", {}, ...rows))));
	}
	return h("div", {}, ...parts);
}

// sm00Z only listens: what a system's form asks only of a radio that registers or transmits isn't offered (registering,
// its own ID and key, power save, remote commands, sharing over the air). The stored values stay as they are
const TX_SECTIONS = new Set(["radio", "commands", "sharing"]);
const TX_ONLY = new Set(["planSplitHz", "planTxLow", "txOffsetHz"]);
const TX_ENTRY = new Set(["txHz", "txOffsetHz"]);

// Whether the tab is shown: a system type offered, or systems in the codeplug
export const systemsShown = (m, features) => offeredTypes(m, features).length > 0 || (m.systems ?? []).length > 0;

function newName(m, t) {
	const names = new Set((m.systems ?? []).map((s) => s.name));
	let i = (m.systems ?? []).length + 1;
	while (names.has(`${t("editor.modes.new_name")} ${i}`)) i++;
	return `${t("editor.modes.new_name")} ${i}`;
}

function deleteSystem(api, s) {
	const { t, model: m } = api;
	const used = m.channels.filter((c) => c.system === s).length;
	api.confirmDialog(t("editor.modes.delete_confirm", { name: s.name, n: used }), t("editor.delete"),
		() => api.change(t("editor.undo.delete"), () => remove(m, "systems", [s])));
}

// --- A system's header and its type's fields ---

export function systemDialog(api, s, isNew) {
	const { model: m, t } = api;
	const row = typeRow(s.type), mod = row.module;
	const holder = { get: (r) => r.fields, put: (r, key, v) => (r.fields = { ...r.fields, [key]: v }) };
	const specs = mod.fields().filter((x) => !TX_ONLY.has(x.key) && (!x.feature || s.fields?.[x.key] || api.features == null || String(api.features).split(",").includes(x.feature)));
	// The editor's own fields, by section; the type's fields follow them in each
	const own = {
		identity: [
			{ key: "name", label: t("editor.col.name"), type: "text", help: t("editor.modes.name_help"), parse: (r, k, v) => {
				v = String(v ?? "").trim();
				if (!v) return t("editor.err.no_name");
				if (v.length > MODE_LIMITS.name) return t("editor.err.too_long", { max: MODE_LIMITS.name });
				r.name = v;
			} },
		],
		fallback: [
			{ key: "fallback", label: t("editor.modes.fallback"), type: "select", options: (r) => fallbackOptions(m, t, r.fallback, null, t("editor.none")),
				help: t(mod.fallbackHelp ?? "editor.modes.fallback_help") },
		],
	};
	const sections = (mod.sections ?? [{ id: "identity" }, { id: "fallback" }]).filter((x) => !TX_SECTIONS.has(x.id));
	const fields = sections.flatMap((sec) => {
		const items = [...(own[sec.id] ?? []), ...specs.filter((x) => (x.section ?? "identity") === sec.id).map((x) => specField(x, t, holder, "sys"))].filter(Boolean);
		if (!items.length) return [];
		const intro = sec.intro ? [{ type: "note", key: `sys.intro.${sec.id}`, text: () => t(sec.intro) }] : [];
		return [{ group: t(`editor.modes.sec.${sec.id}`), ...(sec.advanced ? { collapsed: true } : {}) }, ...intro, ...items];
	});
	// the entry tables: control channels right after the identity, the optional ones (sites, plan) before sharing
	const tables = entryTables(api, s);
	const at = (id) => fields.findIndex((f) => f.group === t(`editor.modes.sec.${id}`));
	const ctl = tables.filter((x) => x.control), opt = tables.filter((x) => !x.control);
	const calls = [at("calls"), at("fallback")].find((i) => i >= 0) ?? fields.length;
	fields.splice(calls, 0, ...ctl.flatMap((x) => x.fields));
	fields.push(...opt.flatMap((x) => x.fields));
	const sec = mod.secret;	// (a key already stored is kept)
	formDialog(t(isNew ? "editor.modes.add_title" : "editor.modes.edit_title", { name: s.name, type: t(`editor.mode_name.${row.token}`) }), fields, s, t, (work) => api.change(t("editor.undo.edit"), () => {
		if (isNew) {
			m.systems.push(s);
			numberSystems(m.systems);
		}
		const v = work.secret;
		Object.assign(s, work, { number: s.number });
		if (sec) s.secret = !v || Object.values(v).every((x) => x === "" || x === 0) ? null : v;
		syncModes(m);
	}), { list: true });
}

// --- A system's entries: a table per class, inside the system form ---

// Each class's part of the system form: { control, fields: [heading, help, the table] }. The rows are copies until the
// form saves; entries of classes the module doesn't edit are kept as they are.
function entryTables(api, s) {
	const { t, h, button } = api;
	const mod = typeRow(s.type).module;
	// a small button with a symbol: its name for the tooltip and screen readers
	const icon = (sym, name, fn, opts) => {
		const b = button(sym, fn, opts);
		b.title = name;
		b.setAttribute("aria-label", name);
		return b;
	};
	// scanner fork: a P25 system's compact hunt list (class 129) as its own table of receive frequencies, after the
	// control channels; packed back into entries of 15 when the form saves
	const ctlClass = mod.classes.find((c) => c.control && c.cls === 0);
	const hunt = s.type === 3 && ctlClass ? { cls: HUNT, name: "hunt", control: true, fields: [ctlClass.fields.find((f) => f.key === "rxHz")], newEntry: () => ({ rxHz: 0 }) } : null;
	const others = s.entries.filter((e) => !mod.classes.some((c) => c.cls === e.cls) && !(hunt && e.cls === HUNT));
	const work = [...mod.classes].sort((a, b) => !!b.control - !!a.control).map((c) => ({ c, rows: s.entries.filter((e) => e.cls === c.cls).map((e) => ({ ...e })) }));
	if (hunt) work.splice(work.findIndex((w) => w.c === ctlClass) + 1, 0, { c: hunt, rows: huntHz(s.entries).map((rxHz) => ({ cls: HUNT, group: 0xFF, flags: 0, control: false, rxHz })) });
	// a control channel table starts with one row to type into; left untouched, it isn't saved
	const fresh = (c, rows) => ({ cls: c.cls, group: 0xFF, flags: 0, control: false, ...c.newEntry(rows) });
	for (const w of work) if (w.c.control && w.c !== hunt && !w.rows.length && !(hunt && huntHz(s.entries).length)) w.rows.push({ ...fresh(w.c, w.rows), _blank: true });
	// a control channel's site goes last: the frequencies come first
	const columns = (c) => {
		const g = c.group ? [{ key: "group", label: c.groupLabel, type: "int", min: 0, max: c.groupMax }] : [];
		const own = c.fields.filter((f) => !TX_ENTRY.has(f.key));
		return c.control ? [...own, ...g] : [...g, ...own];
	};
	const parseAll = (form) => {
		const bad = [], out = [];
		for (const { c, rows } of work) {
			rows.forEach((r, i) => {
				if (r._blank && !r._text) return;
				const e = { ...r };
				delete e._blank;
				for (const col of columns(c)) {
					if (col.type === "bool" || col.type === "select") continue;
					const res = parseSpec(col, r._text?.[col.key] ?? formatSpec(col, r[col.key], t), t, e);
					if (res.error) bad.push(`${t(`editor.modes.class.${c.name}`)} ${i + 1}, ${label(t, col.label)}: ${res.error}`);
					else e[col.key] = res.value;
				}
				delete e._text;
				out.push(e);
			});
		}
		if (!bad.length) {
			const hz = out.filter((e) => e.cls === HUNT).map((e) => e.rxHz).filter((f) => f > 0);
			form.entries = [...out.filter((e) => e.cls !== HUNT), ...huntEntries(s, hz), ...others];
		}
		return bad;
	};
	return work.map(({ c, rows }, n) => {
		const cols = columns(c);
		const tbody = h("tbody", {});
		const draw = () => {
			tbody.replaceChildren(...rows.map((r, i) => h("tr", {}, ...cols.map((col) => h("td", { "data-label": label(t, col.label) }, cell(h, t, col, r))),
				h("td", {}, h("div", { class: "ed-actions" },
					c.control ? icon("↑", t("editor.modes.up"), () => {
						if (i) [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]];
						draw();
					}, { quiet: true, disabled: !i }) : null,
					icon("−", t("editor.modes.remove_row"), () => {
						rows.splice(i, 1);
						draw();
					}, { quiet: true, danger: true }))))));
		};
		draw();
		const table = h("div", { class: "form-table" },
			h("div", { class: "table-wrap" }, h("table", { class: "data" },
				h("thead", {}, h("tr", {}, ...cols.map((x) => h("th", {}, label(t, x.label))), h("th", {}, ""))), tbody)),
			button(`+ ${t(`editor.modes.add_${c.name}`)}`, () => {
				rows.push(fresh(c, rows));
				draw();
			}, { quiet: true }));
		return {
			control: !!c.control,
			fields: [
				{ group: t(`editor.modes.class.${c.name}`), ...(c.control ? {} : { collapsed: !rows.length }) },
				{ type: "note", key: `sys.cls${c.cls}`, text: () => t(`editor.modes.class.${c.name}_help`) },
				// one parse covers every table: the first table's field does it
				{ type: "custom", key: `sys.tbl${c.cls}`, render: () => table, parse: (form) => (n === 0 ? parseAll(form) : []) },
			],
		};
	});
}

// Scanner fork (p25-codeplug.md 3.5): a compact hunt list's frequencies (Hz) in order, and frequencies as its entries
const HUNT = 129, HUNT_PER = 15;
function huntHz(entries) {
	const out = [];
	for (const e of entries) {
		if (e.cls !== HUNT || !e.raw) continue;
		const v = new DataView(e.raw.buffer, e.raw.byteOffset, e.raw.byteLength);
		for (let i = 4; i + 4 <= e.raw.length; i += 4) out.push(v.getUint32(i, true));
	}
	return out.filter((f) => f > 0);
}
function huntEntries(s, hz) {
	const out = [];
	for (let i = 0; i < hz.length; i += HUNT_PER) {
		const part = hz.slice(i, i + HUNT_PER), raw = new Uint8Array(4 + 4 * part.length);
		raw.set([Math.max(0, (s.number ?? 1) - 1), HUNT, 0xFF, 0]);
		part.forEach((f, k) => new DataView(raw.buffer).setUint32(4 + 4 * k, f, true));
		out.push({ cls: HUNT, group: 0xFF, control: false, flags: 0, raw });
	}
	return out;
}

// One cell's input: a checkbox, a select, or text kept as typed until Save parses it
function cell(h, t, col, r) {
	if (col.type === "bool") {
		const box = h("input", { type: "checkbox", "aria-label": label(t, col.label) });
		box.checked = !!r[col.key];
		box.addEventListener("change", () => (r[col.key] = box.checked));
		return box;
	}
	if (col.type === "select") {
		const opts = col.options();
		const sel = h("select", { "aria-label": label(t, col.label) }, ...opts.map(([, l], i) => h("option", { value: String(i) }, label(t, l))));
		sel.selectedIndex = Math.max(0, opts.findIndex(([v]) => v === r[col.key]));
		sel.addEventListener("change", () => (r[col.key] = opts[sel.selectedIndex][0]));
		return sel;
	}
	const input = h("input", { type: "text", size: col.type === "freq" ? 9 : 5, spellcheck: "false", "aria-label": label(t, col.label), value: r._text?.[col.key] ?? formatSpec(col, r[col.key], t) });
	input.addEventListener("input", () => (r._text = { ...r._text, [col.key]: input.value }));
	return input;
}

// --- Radio tab: each offered kind's radio-wide record ---

export function modeSettingsPart(api, features) {
	const { model: m, t, h } = api;
	const out = [];
	for (const k of offeredKinds(m, features)) {
		const st = k.module.settings;
		if (!st) continue;
		const now = m.modeSettings?.[k.id] ?? st.decode(null);
		const rows = st.fields.map((spec) => {
			const id = `ms-${k.id}-${spec.key}`;
			const input = h("input", { type: "text", id, value: formatSpec(spec, now[spec.key] || null, t), spellcheck: "false" });
			const err = h("span", { class: "small ed-err" });
			input.addEventListener("change", () => {
				const res = parseSpec(spec, input.value, t, now);
				err.textContent = res.error ?? "";
				if (res.error) return;
				api.change(t("editor.undo.edit"), () => (m.modeSettings = { ...m.modeSettings, [k.id]: { ...(m.modeSettings?.[k.id] ?? now), [spec.key]: res.value } }));
			});
			return h("div", { class: "form-row" }, h("label", { for: id }, `${k.short}: ${label(t, spec.label)}`), input, spec.help ? h("span", { class: "small muted" }, t(spec.help)) : null, err);
		});
		out.push(...rows);
	}
	return out;
}

const DMR_KEY_PRIVACY = { 0x21: DMR_PRIV.enhanced, 0x24: DMR_PRIV.aes128, 0x25: DMR_PRIV.aes };

// The keyring (docs/spec/air-encryption.md 4) in the Radio tab: traffic keys of the air modes the radio runs, or the
// codeplug holds. A channel names a key by its algorithm and key id; the key itself never goes in a shared zone and
// is left out of exported codeplugs. Each key is a row: its ID, masked key and delete.
export function keyringPart(api, features) {
	const { model: m, t, h, button } = api;
	const ring = m.keyring ?? [];
	const offered = offeredKinds(m, features).map((k) => k.token);
	const have = Array.isArray(features) ? features : String(features ?? "").split(",");
	const algs = KEY_ALGS.filter((a) => offered.includes(a.token.toUpperCase()) || (a.feature && have.includes(a.feature)) ||
		((a.token === "dmr" || a.token === "dmr128" || a.token === "arc4") && (have.includes("DMR") || m.channels.some((c) => c.mode === "dmr" && !c.kind))));
	if (!algs.length && !ring.length) return [];
	const set = (k, patch) => api.change(t("editor.undo.edit"), () => (m.keyring = (m.keyring ?? []).map((x) => (x === k ? { ...x, ...patch } : x))));
	const rows = ring.map((k, i) => {
		const a = keyAlg(k.alg);
		const id = h("input", { type: "text", id: `kr-id-${i}`, value: a.hex ? k.id.toString(16).toUpperCase().padStart(4, "0") : String(k.id), size: "6", spellcheck: "false" });
		const hexLength = 2 * keyBytes(k.alg);
		const keyLength = a.decimalSeed ? 5 : hexLength;
		const shownKey = a.decimalSeed && k.key ? String(scramblerSeed(k.key)) : k.key;
		const key = h("input", { type: "password", id: `kr-key-${i}`,
			value: shownKey, size: String(keyLength + 2),
			inputmode: a.decimalSeed ? "numeric" : "text", spellcheck: "false", autocomplete: "off" });
		const err = h("span", { class: "small ed-err", "aria-live": "polite" });
		id.addEventListener("change", () => {
			const value = id.value.trim();
			const n = a.hex ? parseInt(value, 16) : Number(value);
			const digits = a.hex ? /^[0-9A-Fa-f]+$/ : /^[0-9]+$/;
			if (!digits.test(value) || n < (a.idMin ?? 0) || n > a.idMax) {
				id.value = a.hex ? k.id.toString(16).toUpperCase().padStart(4, "0") : String(k.id);
				err.textContent = t("editor.err.range", { min: a.idMin ?? 0, max: a.idMax });
				return;
			}
			if (n === k.id) return;
			if (ring.some((other) => other !== k && other.alg === k.alg && other.id === n)) {
				id.value = a.hex ? k.id.toString(16).toUpperCase().padStart(4, "0") : String(k.id);
				err.textContent = t("editor.problem.key_duplicate");
				return;
			}
			err.textContent = "";
			const privacy = DMR_KEY_PRIVACY[k.alg];
			api.change(t("editor.undo.edit"), () => {
				m.keyring = m.keyring.map((other) => other === k ? { ...k, id: n } : other);
				if (privacy === undefined || !validKeyHex(k.alg, k.key)) return;
				for (const ch of m.channels) {
					const currentPrivacy = ch.dmrPrivacy ?? (ch.dmrAesKid ? DMR_PRIV.aes : DMR_PRIV.default);
					if (ch.mode === "dmr" && !ch.kind && currentPrivacy === privacy &&
						(ch.dmrPrivacyKey ?? ch.dmrAesKid) === k.id) {
						ch.dmrPrivacy = privacy;
						ch.dmrPrivacyKey = n;
					}
				}
			});
		});
		const keyChars = a.decimalSeed ? /^[0-9]+$/ : /^[0-9A-Fa-f\s:-]+$/;
		const badKey = () => t(a.decimalSeed ? "editor.keys.bad_seed" : "editor.keys.bad", { n: hexLength });
		const validDraft = (value) => (!value || keyChars.test(value)) &&
			(a.decimalSeed ? value : value.replace(/[\s:-]/g, "")).length <= keyLength;
		let lastDraft = shownKey;
		key.addEventListener("beforeinput", (event) => {
			if (event.isComposing || event.data == null) return;
			const start = key.selectionStart ?? key.value.length;
			const end = key.selectionEnd ?? start;
			const candidate = key.value.slice(0, start) + event.data + key.value.slice(end);
			if (!validDraft(candidate)) {
				event.preventDefault();
				err.textContent = badKey();
			}
		});
		// Some paste, autofill and IME events have no beforeinput data.
		key.addEventListener("input", (event) => {
			if (event?.isComposing) return;
			if (!validDraft(key.value)) {
				key.value = lastDraft;
				err.textContent = badKey();
				return;
			}
			lastDraft = key.value;
			err.textContent = "";
		});
		key.addEventListener("compositionend", () => {
			if (!validDraft(key.value)) {
				key.value = lastDraft;
				err.textContent = badKey();
			} else {
				lastDraft = key.value;
				err.textContent = "";
			}
		});
		key.addEventListener("change", () => {
			const value = key.value.trim();
			const normalized = a.decimalSeed ? (keyChars.test(value) ? scramblerKeyHex(Number(value)) : "") :
				value.replace(/[\s:-]/g, "").toUpperCase();
			if (!validKeyHex(k.alg, normalized)) {
				key.value = lastDraft = shownKey;
				err.textContent = badKey();
				return;
			}
			err.textContent = "";
			set(k, { key: normalized });
		});
		return h("div", { class: "form-row" }, h("label", { for: `kr-id-${i}` }, t(`editor.keys.alg.${a.token}`) + " " + t("editor.keys.id")), id,
			h("label", { for: `kr-key-${i}` }, t("editor.keys.key")), key,
			button(t("editor.delete"), () => api.change(t("editor.undo.delete"), () => (m.keyring = (m.keyring ?? []).filter((x) => x !== k))), { quiet: true, danger: true }), err);
	});
	const pick = h("select", { "aria-label": t("editor.keys.title") }, ...KEY_ALGS.filter((a) => !a.feature || features == null || have.includes(a.feature)).map((a) => h("option", { value: String(a.alg) }, t(`editor.keys.alg.${a.token}`))));
	return [
		h("h3", {}, t("editor.keys.title")),
		h("p", { class: "small muted" }, t("editor.keys.intro")),
		...rows,
		h("div", { class: "ed-actions" }, pick, button(t("editor.keys.add"), () => api.change(t("editor.undo.add"), () => (m.keyring = [...(m.keyring ?? []), newKey(Number(pick.value))])), { disabled: ring.length >= KEY_MAX })),
	];
}

export { SYSTEM_TYPES };
