// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// W2WFP (docs/spec/w2wfp.md 18): the Scan tab of the Codeplug Editor, in the KPG style.
//   The Scan List table (add, delete, rename); the selected list's Channel List (add, delete, move); and the list's
//   settings: Priority 1 and Priority 2 (None, a channel, or the selected channel), the Revert channel PTT transmits on
//   during a scan, and the timing: dwell, dropout delay and look-back time.
//   N2UGS: no zone names a list. A zone scan uses the first list (by number) that holds the channel the radio is on;
//   a channel in no list scans its zone.
// ctx: { model, t, h, button, change, refresh }
import { LIMITS } from "../codeplug/records.js?v=006aa153a2";
import { LISTS_MAX, CHANNELS_MAX, newScanList } from "../codeplug/scanlists.js?v=d7fbc3d13d";

const sel = { list: 0 };
const priKey = (k) => "editor.w2s.pri_" + k;

// A list table: rows [cells], the selected index, onPick(i)
function table(h, heads, rows, at, onPick) {
	return h("table", { class: "w2-list" },
		h("thead", {}, h("tr", {}, ...heads.map((x) => h("th", {}, x)))),
		h("tbody", {}, ...rows.map((cells, i) => {
			const tr = h("tr", { class: i === at ? "w2-sel" : "", tabindex: "0" }, ...cells.map((x) => h("td", {}, x)));
			tr.addEventListener("click", () => onPick(i));
			return tr;
		})));
}

// sm00Z: the list the search found is the one shown
export const showScanList = (n) => { sel.list = n; };

export function scanTab(ctx) {
	const { model: m, t, h, button, change } = ctx;
	m.scanLists ??= [];
	const lists = m.scanLists;
	if (sel.list >= lists.length) sel.list = Math.max(0, lists.length - 1);
	const l = lists[sel.list];
	const redraw = () => ctx.refresh();
	const edit = (fn) => change(t("editor.undo.edit"), fn);

	// The zones a channel is in, for the table: a list takes channels from any zone
	const zoneOf = (c) => m.zones.find((z) => z.channels.includes(c))?.name ?? "—";

	const addList = () => edit(() => {
		if (lists.length >= LISTS_MAX) return false;
		let n = 1;
		while (lists.some((x) => x.name === `${t("editor.w2s.list")} ${n}`)) n++;
		lists.push(newScanList({ name: `${t("editor.w2s.list")} ${n}`, dwell: 250 }));	// W2WFP: a little longer than the radio's 150 ms, for light traffic
		sel.list = lists.length - 1;
	});
	const delList = () => l && edit(() => { lists.splice(sel.list, 1); });
	const nameIn = h("input", { type: "text", value: l?.name ?? "", maxlength: 16, disabled: !l });
	nameIn.addEventListener("change", () => l && edit(() => { l.name = nameIn.value.trim() || l.name; }));

	// sm00Z: what every scan does (the scan display) is on Radio > Scanning (scanShowRow); a receive-only radio has
	// no resume after transmit and no revert channel
	const all = h("p", { class: "small muted" }, t("editor.w2s.all_moved"));

	const left = h("div", { class: "w2-col w2-narrow" },
		h("h3", {}, t("editor.w2s.list_title")),
		h("p", { class: "small muted" }, t("editor.w2s.rule_help")),
		table(h, [t("editor.w2k.no"), t("editor.w2s.name"), t("editor.w2k.ch")],
			lists.map((x, i) => [String(i + 1), x.name, String(x.channels.length)]), sel.list, (i) => { sel.list = i; redraw(); }),
		h("div", { class: "form-row" }, h("label", {}, t("editor.w2s.name")), nameIn),
		h("div", { class: "w2-btns" }, button(t("editor.w2k.add"), addList), button(t("editor.w2k.delete"), delList, { disabled: !l })),
		all);
	if (!l) {
		return h("div", { class: "w2-kpg" }, left,
			h("div", { class: "w2-col" }, h("p", { class: "muted" }, t("editor.w2s.no_lists"))));
	}

	// The list's channels
	const addSelect = h("select", {}, ...m.channels.filter((c) => !l.channels.includes(c))
		.map((c, i) => h("option", { value: String(i) }, `${c.name} (${zoneOf(c)})`)));
	const addCh = () => edit(() => {
		const c = m.channels.filter((x) => !l.channels.includes(x))[Number(addSelect.value)];
		if (!c || l.channels.length >= CHANNELS_MAX) return false;
		l.channels.push(c);
	});
	const pickAdd = h("div", { class: "w2-btns" },
		addSelect, button(t("editor.w2s.add_channel"), addCh, { disabled: !m.channels.some((c) => !l.channels.includes(c)) }));
	const at = Math.min(sel.entry ?? 0, Math.max(0, l.channels.length - 1));
	const move = (d) => {
		const j = at + d;
		if (j < 0 || j >= l.channels.length) return;
		edit(() => {
			[l.channels[at], l.channels[j]] = [l.channels[j], l.channels[at]];
			sel.entry = j;
		});
	};
	const removeCh = () => l.channels.length && edit(() => {
		const c = l.channels[at];
		l.channels.splice(at, 1);
		// a priority channel that leaves the list is no priority channel any more (the Problems tab would say so)
		for (const p of [l.p1, l.p2]) if (p?.kind === "channel" && p.ch === c) { p.kind = "none"; p.ch = null; }
	});
	// sm00Z: which channel is priority 1 or 2, in the table; the highlighted row made one with a click
	const priOf = (c) => ["p1", "p2"].filter((k) => l[k]?.kind === "channel" && l[k].ch === c).map((k) => k.toUpperCase()).join(" ");
	const makePri = (key) => l.channels.length && edit(() => {
		const c = l.channels[at];
		const was = l[key]?.kind === "channel" && l[key].ch === c;
		l[key] = was ? { kind: "none", ch: null } : { kind: "channel", ch: c };
		const other = key === "p1" ? "p2" : "p1";
		if (!was && l[other]?.kind === "channel" && l[other].ch === c) l[other] = { kind: "none", ch: null };	// one channel is one priority
	});
	const isPri = (key) => l.channels.length > 0 && l[key]?.kind === "channel" && l[key].ch === l.channels[at];
	const middle = h("div", { class: "w2-col w2-narrow" },
		h("h3", {}, t("editor.w2s.channel_list"), h("span", { class: "small muted" }, `  ${t("editor.w2k.total")} ${l.channels.length}/${CHANNELS_MAX}`)),
		table(h, [t("editor.w2k.no"), t("editor.w2k.channel_name"), t("editor.w2s.zone"), t("editor.w2s.pri_col")],
			l.channels.map((c, i) => [String(i + 1), c.name, zoneOf(c), priOf(c)]), at, (i) => { sel.entry = i; redraw(); }),
		pickAdd,
		h("div", { class: "w2-btns" }, button(t("editor.w2k.delete"), removeCh, { disabled: !l.channels.length }),
			button("↑", () => move(-1), { disabled: at <= 0 }), button("↓", () => move(1), { disabled: at >= l.channels.length - 1 })),
		h("div", { class: "w2-btns" },
			button(isPri("p1") ? t("editor.w2s.unmake_p1") : t("editor.w2s.make_p1"), () => makePri("p1"), { disabled: !l.channels.length }),
			button(isPri("p2") ? t("editor.w2s.unmake_p2") : t("editor.w2s.make_p2"), () => makePri("p2"), { disabled: !l.channels.length })),
		h("p", { class: "small muted" }, t("editor.w2s.make_help")));

	// Priority channels, revert channel and timing
	// sm00Z: one choice per priority: none, the channel the radio is on when the scan starts, or a channel of the list
	const priRow = (label, key) => {
		const p = l[key] ?? { kind: "none", ch: null };
		const at0 = p.kind === "channel" ? l.channels.indexOf(p.ch) : -1;
		const one = h("select", {},
			h("option", { value: "none" }, t(priKey("none"))),
			h("option", { value: "selected" }, t(priKey("selected"))),
			...l.channels.map((c, i) => h("option", { value: "ch" + i }, `${i + 1}: ${c.name}`)));
		one.value = p.kind === "selected" ? "selected" : at0 >= 0 ? "ch" + at0 : "none";
		one.addEventListener("change", () => edit(() => {
			const v = one.value;
			l[key] = v.startsWith("ch") ? { kind: "channel", ch: l.channels[Number(v.slice(2))] ?? null } : { kind: v, ch: null };
		}));
		return h("div", { class: "form-row" }, h("label", {}, label), one);
	};
	const p1 = l.p1 ?? {}, p2 = l.p2 ?? {};
	const samePri = p1.kind && p1.kind !== "none" && p1.kind === p2.kind && (p1.kind === "selected" || p1.ch === p2.ch);
	const numIn = (key, value, min, max, label, placeholder) => {
		const el = h("input", { type: "text", value: value ?? "", maxlength: 5, inputmode: "numeric", placeholder });
		el.addEventListener("change", () => {
			const v = el.value.trim(), n = Number(v);
			if (v !== "" && !(Number.isInteger(n) && n >= min && n <= max)) return void (el.value = l[key] ?? "");
			edit(() => { l[key] = v === "" ? null : n; });
		});
		return h("div", { class: "form-row" }, h("label", {}, label), el);
	};
	const right = h("div", { class: "w2-col" },
		h("div", { class: "w2-box" }, h("h4", {}, t("editor.w2s.priority")),
			h("div", { class: "form-grid" }, priRow(t("editor.w2s.p1"), "p1"), priRow(t("editor.w2s.p2"), "p2")),
			samePri ? h("p", { class: "small", style: "color: var(--warn)" }, t("editor.w2s.pri_same")) : null,
			h("p", { class: "small muted" }, t("editor.w2s.priority_help"))),
		h("div", { class: "w2-box" }, h("h4", {}, t("editor.w2s.timing")),
			h("div", { class: "form-grid" },
				numIn("dwell", l.dwell, 50, 10000, t("editor.w2s.dwell"), t("editor.w2s.radio_own")),
				numIn("dropout", l.dropout, 0, 30000, t("editor.w2s.dropout"), t("editor.w2s.radio_own")),
				// Look-back has no radio setting: empty is 2000 ms with a priority channel, and never while holding a call
				numIn("lookback", l.lookback, 0, 60000, t("editor.w2s.lookback"), "2000"),
				numIn("lookbackB", l.lookbackB, 0, 60000, t("editor.w2s.lookbackB"), t("editor.w2s.never"))),
			h("p", { class: "small muted" }, t("editor.w2s.timing_help"))));
	return h("div", { class: "w2-kpg" }, left, middle, right);
}

// sm00Z: the scan display, for every scan (list or zone): Radio > Scanning
export function scanShowRow(ctx) {
	const { model: m, t, h, change } = ctx;
	const g = m.general ?? {};
	const showSel = h("select", { id: "g-scanShow" }, h("option", { value: "" }, t("editor.w2s.show_static")), h("option", { value: "1" }, t("editor.w2s.show_each")));
	showSel.value = g.scanShow === 1 ? "1" : "";
	showSel.addEventListener("change", () => change(t("editor.undo.edit"), () => { m.general = { ...m.general, scanShow: showSel.value === "1" ? 1 : null }; }));
	return h("div", { class: "form-row" }, h("label", { for: "g-scanShow" }, t("editor.w2s.show")), showSel,
		h("span", { class: "small muted" }, t("editor.w2s.show_help")));
}
