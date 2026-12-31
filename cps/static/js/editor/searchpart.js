// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z: one search for the whole codeplug: pages, their sections and settings, what a table's columns are, channels, zones,
// talk groups, contacts, systems and scan lists. Choosing a line opens the place and marks it. No radio is asked
import { h, t } from "../flasher/dom.js?v=cf4334354d";

const MAX = 8, MAX_ONE = 40;	// lines of a kind, and when only one kind was found
const plain = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[‘’]/g, "'");

// How well text answers the words: 0 not at all, else less is better (the whole, a start, a word's start, anywhere)
function rank(q, words, name, more) {
	const n = plain(name), all = `${n} ${plain(more)}`;
	if (!words.every((w) => all.includes(w))) return 0;
	return n === q ? 1 : n.startsWith(q) ? 2 : ` ${n}`.includes(` ${q}`) ? 3 : words.every((w) => n.includes(w)) ? 4 : 5;
}

// sources(): [{kind, items: () => [{name, note, more, open}]}], made when the search begins. Returns {el, focus}
export function searchPart(sources) {
	const input = h("input", { type: "search", class: "ed-find", placeholder: t("editor.search.hint"), "aria-label": t("editor.search.hint"), role: "combobox",
		"aria-expanded": "false", "aria-controls": "ed-found", autocomplete: "off", spellcheck: "false" });
	const list = h("div", { class: "ed-found", id: "ed-found", role: "listbox", "aria-label": t("editor.search.results"), hidden: true });
	let known = null, lines = [], at = -1;
	const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); lines = []; at = -1; };
	const go = (item) => {
		close();
		input.value = "";
		known = null;
		input.blur();
		item.open();
	};
	const mark = (i) => {
		at = i;
		lines.forEach(([el], k) => el.setAttribute("aria-selected", String(k === i)));
		lines[i]?.[0].scrollIntoView({ block: "nearest" });
		if (lines[i]) input.setAttribute("aria-activedescendant", lines[i][0].id);
	};
	const draw = () => {
		const q = plain(input.value.trim()), words = q.split(/\s+/).filter(Boolean);
		if (!words.length) return close();
		known ??= sources().map((s) => ({ kind: s.kind, items: s.items() }));
		const found = known.map(({ kind, items }) => ({ kind, hits: items.map((x, i) => [rank(q, words, x.name, `${x.note ?? ""} ${x.more ?? ""}`), i, x]).filter(([r]) => r)
			.sort((a, b) => a[0] - b[0] || a[1] - b[1]) })).filter((x) => x.hits.length);
		lines = [];
		const out = [];
		// the kind with the best answer first
		for (const { kind, hits } of found.map((x, i) => [x, i]).sort((a, b) => Math.min(3, a[0].hits[0][0]) - Math.min(3, b[0].hits[0][0]) || a[1] - b[1]).map(([x]) => x)) {
			const max = found.length === 1 ? MAX_ONE : MAX;
			out.push(h("div", { class: "ed-found-kind", role: "presentation" }, t(`editor.search.kind.${kind}`)));
			for (const [, , x] of hits.slice(0, max)) {
				const el = h("div", { role: "option", class: "ed-found-line", id: `ed-found-${lines.length}`, "aria-selected": "false", onmousedown: (e) => e.preventDefault(), onclick: () => go(x) },
					h("span", { class: "ed-found-name" }, x.name), x.note ? h("span", { class: "ed-found-note" }, x.note) : null);
				lines.push([el, x]);
				out.push(el);
			}
			if (hits.length > max) out.push(h("p", { class: "small muted ed-found-more" }, t("editor.search.more", { n: hits.length - max })));
		}
		if (!out.length) out.push(h("p", { class: "small muted ed-found-more" }, t("editor.search.none")));
		list.replaceChildren(...out);
		list.hidden = false;
		input.setAttribute("aria-expanded", "true");
		list.scrollTop = 0;
		if (lines.length) mark(0);
	};
	input.addEventListener("input", draw);
	input.addEventListener("focus", () => { known = null; if (input.value) draw(); });
	input.addEventListener("blur", close);
	input.addEventListener("keydown", (e) => {
		if (e.key === "Escape") { if (input.value) e.preventDefault(); input.value = ""; close(); }
		else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			if (lines.length) mark((at + (e.key === "ArrowDown" ? 1 : lines.length - 1)) % lines.length);
		} else if (e.key === "Enter" && lines[at]) { e.preventDefault(); go(lines[at][1]); }
	});
	document.addEventListener("keydown", (e) => {	// Ctrl+K from anywhere on the page
		if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) { e.preventDefault(); input.focus(); input.select(); }
	});
	return h("div", { class: "ed-search" }, input, list);
}

// Brings el into view and marks it for a moment
export function point(el, focus = null) {
	if (!el) return;
	for (let d = el.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
	el.scrollIntoView({ block: "center" });
	el.classList.remove("ed-here");
	void el.offsetWidth;	// the mark starts again
	el.classList.add("ed-here");
	setTimeout(() => el.classList.remove("ed-here"), 2600);
	focus?.focus({ preventScroll: true });
}

// The settings and sections of a page as it is drawn: [{name, note, more, find(page)}]; find gives the same one on the page shown later
export function rowsOf(page, title) {
	const out = [], seen = new Map();
	const add = (kind, el, name, more) => {
		if (!name || el.closest("[hidden]")) return;
		const k = `${kind}${name}`, nth = seen.get(k) ?? 0;
		seen.set(k, nth + 1);
		out.push({ name, note: title, more, find: (p) => [...p.querySelectorAll(kind)].filter((x) => nameOf(x) === name)[nth] });
	};
	for (const el of page.querySelectorAll(KINDS)) add(el.matches(".form-row") ? ".form-row" : el.tagName === "TR" ? "table.w2-keys tbody tr" : "h3, h4", el, nameOf(el),
		el.matches(".form-row") ? `${el.dataset.search ?? ""} ${el.querySelector(".muted")?.textContent ?? ""} ${[...el.querySelectorAll("option")].slice(0, 40).map((o) => o.textContent).join(" ")}` : "");
	return out;
}
const KINDS = ".form-row, h3, h4, table.w2-keys tbody tr";
const nameOf = (el) => (el.matches(".form-row") ? el.querySelector("label, legend, strong")?.textContent : el.tagName === "TR" ? el.children[0]?.textContent : el.textContent)?.trim().replace(/:$/, "") ?? "";
