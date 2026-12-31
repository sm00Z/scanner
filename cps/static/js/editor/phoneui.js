// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The codeplug editor inside the sm00Z Android app: a list instead of the wide table, sheets and pickers from the bottom
// of the screen, a record's form over the whole screen (beside the list on a tablet), the title bar's buttons, and the
// phone's Back. The pages' data and actions are the same as on a computer, where nothing here runs.
import { inApp } from "../flasher/phoneapp.js?v=fe2058ac57";
import { h, t, button } from "../flasher/dom.js?v=cf4334354d";
import { Grid, modeFamily } from "./grid.js?v=691a12e7e9";
import { icon } from "../phone/shell.js?v=93d54ecfee";

const ICONS = { add: "M12 5v14M5 12h14", more: "M5 12h.01M12 12h.01M19 12h.01", back: "back", on: "M5 12l5 5 9-10", go: "M9 5l7 7-7 7", close: "M6 6l12 12M18 6 6 18" };
export const wide = () => matchMedia("(min-width: 960px)").matches;
// a mode as its tag shows it: short, and with its color ("AM (air band)" is AM)
const family = (text) => (/^AM\b/.test(text) ? "am" : modeFamily(text));
const iconButton = (name, label, fn) => h("button", { type: "button", class: "app-icon", "aria-label": label, title: label, onclick: fn }, icon(ICONS[name]));

// ---- the title bar and Back

let backStep = null;	// what Back does on this page; it returns false when there is nothing to go back to
// title; dirty: the codeplug has unsaved changes; back; actions: [[icon, label, fn]]; here: the place marked in the navigation
export function setBar({ title, dirty = false, back = null, actions = [], here = "codeplug" }) {
	const bar = document.querySelector(".app-bar"), name = bar?.querySelector(".app-title");
	if (!name) return;
	backStep = back;
	name.textContent = title;
	name.classList.toggle("is-dirty", dirty);
	name.title = dirty ? t("editor.status.unsaved") : "";
	bar.querySelector(".app-acts")?.remove();
	bar.append(h("span", { class: "app-acts" }, ...actions.map((a) => iconButton(...a))));
	for (const a of document.querySelectorAll(".app-nav a[data-place]")) {
		const on = a.dataset.place === here;
		a.classList.toggle("is-here", on);
		on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
	}
}

// One step back: out of the dialog on top, then out of the page. False: the app goes to its start page
export function goBack() {
	const top = [...document.querySelectorAll("dialog[open]")].at(-1);
	if (top) {
		if (top._back) top._back();
		else if (top.dispatchEvent(new Event("cancel", { cancelable: true }))) top.close();
		return true;
	}
	return !!backStep && backStep() !== false;
}
if (inApp) {
	window.__appBack = goBack;	// MainActivity.kt asks it first
	document.addEventListener("click", (e) => {
		if (e.target.closest(".app-back") && goBack()) e.preventDefault();
	}, true);
}

// ---- sheets and pickers

function openSheet(cls, ...parts) {
	const d = h("dialog", { class: `app-sheet ${cls}` }, ...parts);
	d.addEventListener("close", () => d.remove());
	d.addEventListener("click", (e) => { if (e.target === d) d.close(); });	// beside the sheet
	const head = d.querySelector("h2");	// it gets the focus: a search box would bring up the keyboard at once
	head?.setAttribute("tabindex", "-1");
	head?.setAttribute("autofocus", "");
	document.body.append(d);
	d.showModal();
	return d;
}

// items: {label, note, on (ticked), danger, disabled, fn}; null ones are left out
export function sheet(title, items) {
	const d = openSheet("", h("h2", {}, title), h("div", { class: "app-sheet-list" }, ...items.filter(Boolean).map((x) =>
		h("button", { type: "button", class: `app-sheet-item${x.danger ? " is-danger" : ""}`, disabled: !!x.disabled, "aria-pressed": x.on === undefined ? null : String(!!x.on),
			onclick: () => { d.close(); x.fn(); } },
		h("span", {}, x.label, x.note ? h("small", {}, x.note) : null), x.on ? icon(ICONS.on) : null))));
	return d;
}

export function ask(text, yes, fn, no = t("editor.cancel")) {
	const d = openSheet("is-ask", h("p", {}, text), h("div", { class: "app-sheet-acts" }, button(no, () => d.close()),
		button(yes, () => { d.close(); fn(); }, { danger: true })));
	return d;
}

const SHOWN = 200;	// lines drawn at once; the search finds the others
function searchList(items, label, line) {
	const box = h("div", { class: "app-sheet-list" }), note = h("p", { class: "small muted" });
	const find = h("input", { type: "search", class: "ed-filter", placeholder: t("editor.filter"), "aria-label": t("editor.filter"), hidden: items.length < 12 });
	const draw = () => {
		const q = find.value.trim().toLowerCase(), found = items.filter((x) => !q || label(x).toLowerCase().includes(q));
		box.replaceChildren(...found.slice(0, SHOWN).map(line));
		note.textContent = found.length > SHOWN ? t("editor.phone.first_of", { shown: SHOWN, n: found.length }) : found.length ? "" : t("editor.grid.no_match");
	};
	find.addEventListener("input", draw);
	draw();
	return { find, box, note, draw };
}

// options: [[value, label, note]]
export function pickOne(title, options, value, fn) {
	const at = searchList(options, (o) => o[1], (o) => h("button", { type: "button", class: "app-sheet-item", "aria-pressed": String(o[0] === value), onclick: () => { d.close(); fn(o[0]); } },
		h("span", {}, o[1], o[2] ? h("small", {}, o[2]) : null), o[0] === value ? icon(ICONS.on) : null));
	const d = openSheet("is-tall", h("h2", {}, title), at.find, at.box, at.note);
	return d;
}

// Ticks in a long list; fn gets the set. max: refused past it
export function pickMany(title, items, label, chosen, max, fn) {
	const now = new Set(chosen), order = [...items].sort((a, b) => now.has(b) - now.has(a));
	const count = h("span", { class: "small muted" });
	const said = () => { count.textContent = t(now.size > max ? "editor.phone.chosen_max" : "editor.phone.chosen", { n: now.size, max }); done.disabled = now.size > max; };
	const done = button(t("editor.phone.done"), () => { d.close(); fn(now); }, { primary: true });
	const at = searchList(order, label, (x) => h("label", { class: "app-sheet-item" }, h("span", {}, label(x)),
		h("input", { type: "checkbox", checked: now.has(x), onchange: (e) => { e.target.checked ? now.add(x) : now.delete(x); said(); } })));
	const d = openSheet("is-tall is-many", h("h2", {}, title), at.find, at.box, at.note, h("div", { class: "app-sheet-acts" }, count, button(t("editor.cancel"), () => d.close()), done));
	said();
	return d;
}

// ---- a form over the whole screen; beside the list on a tablet

// dlg: a dialog of the editor (a heading, its parts, .confirm-actions with Cancel first), before it is shown.
// remove: also offers to delete the record; onDrop: closed without keeping it
export function phoneForm(dlg, { count = "", remove = null, onDrop = null } = {}) {
	dlg.classList.add("app-form");
	const title = dlg.querySelector("h2"), acts = dlg.querySelector(".confirm-actions"), cancel = acts.firstElementChild;
	let changed = false, kept = false;
	const drop = () => { dlg.close(); };
	const back = () => (changed ? ask(t("editor.phone.leave"), t("editor.phone.drop"), drop, t("editor.phone.keep_editing")) : drop());
	const head = h("div", { class: "app-form-head" }, iconButton("back", t("editor.cancel"), back), title, count ? h("span", { class: "small muted" }, count) : null);
	const mark = (e) => { if (!e.target.closest(".app-form-head, .confirm-actions")) changed = true; };
	dlg.addEventListener("input", mark);
	dlg.addEventListener("change", mark);
	dlg.addEventListener("click", (e) => {
		if (e.target.closest("button:not(.form-toggle, .app-member)")) mark(e);	// (.app-member opens a sheet, which says itself what changed)
		if (e.target !== dlg) return;
		// beside the form: back to the list, and on to the row tapped when nothing would be lost
		const free = !changed;
		back();
		if (free) document.elementFromPoint(e.clientX, e.clientY)?.closest(".row-main")?.click();
	});
	dlg.addEventListener("cancel", (e) => { e.preventDefault(); back(); });
	dlg._back = back;
	dlg._changed = () => { changed = true; };
	dlg._kept = () => { kept = true; };
	dlg.addEventListener("close", () => {
		document.documentElement.classList.remove("has-form");
		if (!kept) onDrop?.();
	});
	dlg.prepend(head);
	if (remove) cancel.replaceWith(button(t("editor.delete"), () => { kept = true; dlg.close(); remove(); }, { danger: true }));
	else cancel.remove();
	acts.lastElementChild.textContent = t("editor.phone.done");
	document.documentElement.classList.add("has-form");
}

// A zone's channels, or a list's talk groups: in their order, moved and removed by tapping, others added from a list with ticks
export function phoneMembers({ title, name = null, members, pool, max, label, add, onSave, remove = null, onDrop = null }) {
	let list = members.slice();
	const text = (x) => (typeof x === "number" ? t("editor.missing", { n: x }) : label(x));
	const box = h("div", { class: "app-members" }), count = h("p", { class: "small muted" });
	const put = (next) => { list = next; dlg._changed(); draw(); };
	const moved = (i, j) => { const next = list.slice(); next.splice(j, 0, next.splice(i, 1)[0]); put(next); };
	const draw = () => {
		count.textContent = t("editor.members.count", { n: list.length, max });
		box.replaceChildren(...list.map((x, i) => h("button", { type: "button", class: "app-member", onclick: () => sheet(text(x), [
			{ label: t("editor.move_up"), disabled: i === 0, fn: () => moved(i, i - 1) },
			{ label: t("editor.move_down"), disabled: i === list.length - 1, fn: () => moved(i, i + 1) },
			{ label: t("editor.phone.to_top"), disabled: i === 0, fn: () => moved(i, 0) },
			{ label: t("editor.phone.to_end"), disabled: i === list.length - 1, fn: () => moved(i, list.length - 1) },
			{ label: t("editor.modes.remove_row"), danger: true, fn: () => put(list.filter((_, k) => k !== i)) },
		]) }, h("span", {}, text(x)), icon(ICONS.more))));
	};
	const nameIn = name === null ? null : h("input", { type: "text", id: "m-name", value: name, spellcheck: "false" });
	const errs = h("p", { class: "notice bad", hidden: true });
	const save = () => {
		const err = onSave(list, nameIn?.value.trim());
		errs.hidden = !err;
		errs.textContent = err || "";
		if (err) return;
		dlg._kept();
		dlg.close();
	};
	const dlg = h("dialog", { class: "confirm editor-dialog" }, h("h2", {}, title),
		h("div", { class: "form-grid" }, nameIn ? h("div", { class: "form-row" }, h("label", { for: "m-name" }, t("editor.col.name")), nameIn) : null,
			h("div", { class: "app-members-head" }, count, button(add, () => pickMany(add, pool.filter((x) => !list.includes(x)), label, [], max - list.length,
				(more) => { if (more.size) put([...list, ...pool.filter((x) => more.has(x))]); }), { disabled: false })), box), errs,
		h("div", { class: "confirm-actions" }, button(t("editor.cancel"), () => dlg.close()), button(t("editor.save_record"), save, { primary: true })));
	phoneForm(dlg, { remove, onDrop });
	draw();
	dlg.addEventListener("close", () => dlg.remove());
	document.body.append(dlg);
	dlg.showModal();
}

// ---- the list

const HOLD = 500;	// ms: a row held down starts choosing several

// Grid's rows, filter and selection, each row two lines and as wide as the screen. look(row): {num, title, sub, tag, end}
export class RowList extends Grid {
	constructor(o) {
		super(o);
		this.look = o.look;
		this.only = null;	// a filter besides the text's: row => boolean
		this.picking = false;
		this.rowH = 68;
		this.el = h("div", { class: "rows", role: "list", style: "overflow-anchor:none" });
		this.el.addEventListener("scroll", () => this.scrolled(), { passive: true });
		this.el.addEventListener("contextmenu", (e) => e.preventDefault());
		this.render();
	}

	shown() {
		const list = super.shown();
		return this.only ? list.filter(this.only) : list;
	}

	render() {
		if (!this.look) return;	// (Grid's constructor draws first)
		this.view = this.shown();
		this.drawRows();
	}

	drawRows() {
		const n = this.view.length, [a, b] = this.inView();
		this.from = Math.max(0, Math.min(a, n - 1) - 15);
		this.to = Math.min(n, b + 15);
		const space = (rows) => (rows > 0 ? [h("div", { "aria-hidden": "true", style: `height:${rows * this.rowH}px` })] : []);
		this.el.replaceChildren(...space(this.from), ...this.view.slice(this.from, this.to).map((r, k) => this.drawRow(r, this.from + k)), ...space(n - this.to));
		if (!n) this.el.append(h("p", { class: "muted rows-empty" }, this.rows.length ? t("editor.grid.no_match") : this.empty));
	}

	scrolled() {
		const [a, b] = this.inView();
		if ((a < this.from + 5 && this.from > 0) || (b > this.to - 5 && this.to < this.view.length)) this.drawRows();
	}

	drawRow(r, i) {
		const x = this.look(r), on = this.selected.has(r);
		let timer = 0, held = false, from = null;
		const stop = () => clearTimeout(timer);
		const main = h("button", { type: "button", class: "row-main", "aria-pressed": this.picking ? String(on) : null, onclick: () => {
			if (held) return void (held = false);
			this.picking ? this.toggle(r) : this.onOpen(r);
		} },
		this.picking ? h("span", { class: "row-tick" }, on ? icon(ICONS.on) : null) : x.num != null ? h("span", { class: "row-num" }, String(x.num)) : null,
		h("span", { class: "row-text" }, h("strong", {}, x.title || "\u2013"), h("small", {}, x.sub || "\u00a0")),
		x.tag ? h("span", { class: "mode-tag", "data-mode": family(x.tag) }, x.tag.replace(/ \(.*\)$/, "")) : null, x.end || this.picking ? null : icon(ICONS.go));
		main.addEventListener("pointerdown", (e) => {
			held = false;
			from = [e.clientX, e.clientY];
			timer = setTimeout(() => { held = true; navigator.vibrate?.(15); this.pick(r); }, HOLD);
		});
		main.addEventListener("pointermove", (e) => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10) stop(); });
		for (const e of ["pointerup", "pointercancel", "pointerleave"]) main.addEventListener(e, stop);
		return h("div", { class: `row${on ? " is-on" : ""}`, role: "listitem", "data-i": i }, main, this.picking ? null : x.end);
	}

	toggle(r) {
		this.selected.has(r) ? this.selected.delete(r) : this.selected.add(r);
		this.drawRows();
		this.onSelect?.(this.selection());
	}

	// Several rows to act on, starting with this one; null: over
	pick(r) {
		this.picking = r !== null;
		if (!r) this.selected.clear();
		else if (r !== true) this.selected.add(r);
		this.drawRows();
		this.onSelect?.(this.selection());
	}

	all() {
		for (const r of this.view) this.selected.add(r);
		this.drawRows();
		this.onSelect?.(this.selection());
	}

	targets() { return this.selection(); }

	focusRow(row) {
		const i = this.view.indexOf(row);
		if (i < 0) return;
		requestAnimationFrame(() => {	// (once it has its place on the page)
			this.el.scrollTop = Math.max(0, i * this.rowH - this.el.clientHeight / 3);
			this.drawRows();
			this.el.querySelector(`[data-i="${i}"]`)?.classList.add("is-found");
		});
	}
}

export const chip = (label, on, fn) => h("button", { type: "button", class: `app-chip-btn${on ? " is-on" : ""}`, "aria-pressed": String(!!on), onclick: fn }, label);

export function searchBox(value, onInput, label = t("editor.filter")) {
	return h("input", { type: "search", class: "ed-filter", placeholder: label, "aria-label": label, value, oninput: (e) => onInput(e.target.value) });
}

// The channels' own filters: their kinds, and one zone's
export function channelChips(g, m, state, redraw) {
	const col = g.columns.find((c) => c.key === "mode"), kind = (r) => family(g.text(col, r));
	const count = new Map();
	for (const r of m.channels) count.set(kind(r), (count.get(kind(r)) || 0) + 1);
	if (state.zone && !m.zones.includes(state.zone)) state.zone = null;
	if (state.kind && !count.has(state.kind)) state.kind = null;
	const inZone = state.zone && new Set(state.zone.channels);
	g.only = state.kind || inZone ? (r) => (!state.kind || kind(r) === state.kind) && (!inZone || inZone.has(r)) : null;
	const names = { fm: "FM", am: "AM", dmr: "DMR", p25: "P25", nxdn: "NXDN", dstar: "D-STAR", m17: "M17", ysf: "YSF", other: t("editor.phone.other") };
	return [chip(t("editor.phone.all", { n: m.channels.length }), !state.kind && !inZone, () => { state.kind = state.zone = null; redraw(); }),
		...[...count.keys()].map((k) => chip(names[k], state.kind === k, () => { state.kind = state.kind === k ? null : k; redraw(); })),
		m.zones.length ? chip(state.zone ? t("editor.phone.zone_is", { name: state.zone.name }) : `${t("editor.phone.zone")} \u203a`, !!state.zone, () => pickOne(t("editor.phone.channels_of"), [[null, t("editor.phone.every_zone")], ...m.zones.map((z) => [z, z.name, t("editor.phone.channels", { n: z.channels.length })])],
			state.zone, (z) => { state.zone = z; redraw(); })) : null].filter(Boolean);
}
