// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The talk groups inside the sm00Z Android app: one list with each talk group's priority on it, where a computer shows the
// tree of folders (talkgroups.js, still there under the page's menu: folders, ranges of IDs, RadioReference). A priority
// belongs to a trunked system, so the list shows one system's at a time.
import { RowList, setBar, sheet, pickOne, chip, searchBox } from "./phoneui.js?v=960ac1ecc3";
import { policyOf, setPolicy, followedContacts, trunkSystems, trunkChannels } from "./scannerpart.js?v=0edbeec564";
import { formDialog } from "./views.js?v=6aaeac0ab3";
import { isTalkgroup } from "../codeplug/contactfolders.js?v=538c9c0172";
import { newContact, remove } from "../codeplug/model.js?v=0f65274942";
import { ID_RANGES, MODES } from "../codeplug/contactmodes.js?v=8a86323f50";
import { LIMITS } from "../codeplug/records.js?v=006aa153a2";
import { t as words } from "../flasher/dom.js?v=cf4334354d";
import { P25_POLICY_LOCKOUT as LOCKOUT } from "../codeplug/mode_p25.js?v=5e84355141";

const OTHER = words("editor.phone.other");
const S = { filter: "", group: null, show: null, sys: null, list: null, tree: false };
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
// Its folder, or without one what its name starts with, as the tree groups them ("12" of "12-FIRE 1")
const groupOf = (c) => c.folder?.name ?? (c.name.match(/^\d\d(?=[\s-]|[A-Z])/) ?? c.name.match(/^[A-Za-z]+/) ?? [OTHER])[0].toUpperCase();
const p25 = (c) => c.type === "group" && (!c.mode || c.mode === "any" || c.mode === "p25");

// ctx: the pages' (app.js kpgCtx), with bar: what the title bar needs besides this page's own; tree(): the computer's page
export function phoneTalkgroups(ctx, { bar, tree, undoItems }) {
	const { model: m, h, t, button, change, refresh } = ctx;
	if (S.tree) {
		setBar({ ...bar, title: t("editor.phone.folders"), back: () => { S.tree = false; refresh(); } });
		return tree();
	}
	const edit = (fn) => change(t("editor.undo.edit"), fn);
	const tk = (k, v) => t(`editor.w2c.${k}`, v);
	const systems = trunkSystems(m);
	if (!systems.includes(S.sys)) S.sys = systems[0] ?? null;
	const s = S.sys, pol = s ? policyOf(s) : new Map(), sysName = (x) => x.name || t("editor.prio.system_n", { number: x.number });
	const chans = trunkChannels(m).filter((c) => c.system === s || (!c.system && s === systems[0]));
	const every = chans.some((c) => c.params?.followAll), followed = new Set(every ? [] : chans.flatMap(followedContacts));
	const isFollowed = (c) => p25(c) && !!s && (every || followed.has(c));
	const kin = s ? systems.filter((x) => x !== s && x.fields?.wacn === s.fields?.wacn && x.fields?.sysid === s.fields?.sysid && policyOf(x).size) : [];
	const all = m.contacts.filter(isTalkgroup), groups = new Map();
	for (const c of all) groups.set(groupOf(c), (groups.get(groupOf(c)) || 0) + 1);
	if (S.group && !groups.has(S.group)) S.group = null;

	const put = (list, id, f) => edit(() => {
		for (const x of list) {
			const map = policyOf(x);
			if (f) map.set(id, f);
			else map.delete(id);
			setPolicy(x, map);
		}
	});
	const priority = (c) => {
		const f = pol.get(c.id) ?? 0, set = (n) => put([s], c.id, n);
		sheet(t("editor.phone.tg_on", { name: c.name, system: sysName(s) }), [
			...[1, 2, 3].map((n) => ({ label: t("editor.phone.priority_n", { n }), note: n === 1 ? t("editor.phone.first_heard") : "", on: (f & 3) === n, fn: () => set((f & ~3) | n) })),
			{ label: t("editor.phone.no_priority"), on: !(f & 3), fn: () => set(f & ~3) },
			{ label: t("editor.prio.locked_out"), note: t("editor.phone.never_played"), on: !!(f & LOCKOUT), fn: () => set(f ^ LOCKOUT) },
			kin.length ? { label: t("editor.phone.others_too", { n: kin.length }), note: t("editor.phone.others_note"),
				disabled: kin.every((x) => (policyOf(x).get(c.id) ?? 0) === f), fn: () => put(kin, c.id, f) } : null,
		]);
	};
	const badge = (c) => {
		if (!s || !p25(c)) return null;
		const f = pol.get(c.id) ?? 0, text = f & LOCKOUT ? t("editor.phone.off") : f & 3 ? `P${f & 3}` : "\u2013";
		return h("button", { type: "button", class: `row-prio p${f & LOCKOUT ? "x" : f & 3}`, "aria-label": `${c.name}: ${f & LOCKOUT ? t("editor.prio.locked_out") : f & 3 ? t("editor.phone.priority_n", { n: f & 3 }) : t("editor.phone.no_priority")}`, onclick: () => priority(c) }, text);
	};

	// One talk group's form; fresh: not in the codeplug yet
	const open = (c, fresh = false) => {
		const range = (r) => ID_RANGES[r.mode ?? "any"].group, folders = (m.folders ?? []).filter((f) => f.kind === "tg");
		const text = (max) => (r, k, v) => { v = v.trim(); if (!v) return tk("name_needed"); if (v.length > max) return t("editor.err.too_long", { max }); r[k] = v; };
		const f = pol.get(c.id) ?? 0;
		formDialog(fresh ? tk("new_tg") : c.name, [
			{ key: "name", label: tk("name"), type: "text", parse: text(LIMITS.name) },
			{ key: "id", label: tk("talkgroup"), type: "text", show: (r) => r.type !== "all", parse: (r, k, v) => {
				if (r.type === "all") return null;
				const n = Number(v), [min, max] = range(r);
				if (!v.trim() || !Number.isInteger(n) || n < min || n > max) return tk("id_bad", { min, max, mode: (r.mode ?? "any") === "any" ? tk("mode_any") : r.mode.toUpperCase() });
				r[k] = n;
			} },
			{ key: "mode", label: tk("mode"), type: "select", options: () => MODES.map((x) => [x, x === "any" ? tk("mode_any") : x.toUpperCase()]), get: (r) => r.mode ?? "any" },
			{ key: "timeslot", label: tk("timeslot"), type: "select", options: () => [[0, "\u2014"], [1, "TS1"], [2, "TS2"]], get: (r) => r.timeslot ?? 0, show: (r) => r.mode !== "p25" },
			folders.length ? { key: "folder", label: tk("group"), type: "select", options: () => [[null, tk("no_group")], ...folders.map((x) => [x, x.name])], get: (r) => r.folder ?? null } : null,
			s ? { key: "_prio", label: t("editor.phone.priority_on", { system: sysName(s) }), type: "select", options: () => [[0, t("editor.phone.no_priority")], [1, t("editor.prio.highest")], [2, "2"], [3, "3"]], get: (r) => r._prio ?? (f & 3), show: p25 } : null,
			s ? { key: "_lock", label: t("editor.phone.locked_never"), type: "bool", get: (r) => r._lock ?? !!(f & LOCKOUT), show: p25 } : null,
			{ key: "rec", label: t("editor.phone.rec_manual"), type: "bool", show: (r) => r.mode !== "nxdn" },
		].filter(Boolean), c, t, (work) => edit(() => {
			const { _prio, _lock, ...own } = work;
			if (own.folder !== c.folder && own.folder) {	// a group gives its members its mode and timeslot
				if (own.folder.mode && own.folder.mode !== "any") own.mode = own.folder.mode;
				if (own.folder.ts) own.timeslot = own.folder.ts;
			}
			const was = c.id;
			Object.assign(c, own);
			if (c.mode === "any") delete c.mode;
			if (!c.folder) delete c.folder;
			if (!c.rec) delete c.rec;
			if (fresh) m.contacts.push(c);
			if (!s || !p25(c)) return;
			const map = policyOf(s), next = (_prio ?? 0) | (_lock ? LOCKOUT : 0);
			if (next === f && (was === c.id || !f)) return;
			if (was !== c.id && !all.some((x) => x !== c && x.id === was)) map.delete(was);
			if (next) map.set(c.id, next);
			else map.delete(c.id);
			setPolicy(s, map);
		}), { phone: { count: String(fresh ? "" : c.type === "all" ? "" : c.id), remove: fresh ? null : () => ctx.removed(c.name, () => remove(m, "contacts", [c])) } });
	};

	// the list, kept with its place while only what it shows changed
	// (by priority only when those alone are shown: a row would jump away from the finger that sets one)
	const rank = (c) => ((pol.get(c.id) ?? 0) & 3) || 4;
	const rows = [...all].sort((a, b) => (S.show === "prio" ? rank(a) - rank(b) : 0) || byName.compare(a.name, b.name));
	const g = (S.list ??= new RowList({ columns: [{ key: "name", get: (c) => c.name }, { key: "id", get: (c) => String(c.id) }, { key: "group", get: groupOf }], rows: [], t, look: () => ({}) }));
	g.look = (c) => ({ title: c.name, sub: [c.type === "all" ? tk("all_call") : c.id, groupOf(c), c.mode && c.mode !== "any" && c.mode !== "p25" ? c.mode.toUpperCase() : "", isFollowed(c) ? t("editor.phone.followed") : "", c.rec ? t("editor.phone.recorded") : ""].filter((x) => x !== "").join(" \u00b7 "), end: badge(c) });
	g.empty = t("editor.empty.contacts");
	g.onOpen = (c) => open(c);
	g.filter = S.filter;
	const tests = { prio: (c) => p25(c) && !!((pol.get(c.id) ?? 0) & 3), followed: isFollowed, rec: (c) => !!c.rec, locked: (c) => p25(c) && !!((pol.get(c.id) ?? 0) & LOCKOUT) };
	g.only = (c) => (!S.group || groupOf(c) === S.group) && (!S.show || tests[S.show](c));
	const picks = h("div", { class: "rows-picks" });
	const chosen = () => {
		const sel = g.selection(), some = sel.some(p25) && s;
		picks.hidden = !g.picking;
		if (!g.picking) return setBar({ ...bar, title: t("editor.tab.talkgroups"), actions });
		setBar({ ...bar, title: t("editor.phone.chosen", { n: sel.length }), back: () => g.pick(null), actions: [["on", t("editor.calls.choose_all"), () => g.all()], ["close", t("editor.phone.done_choosing"), () => g.pick(null)]] });
		const acts = (title, items) => button(title, () => sheet(t("editor.phone.talk_groups", { n: sel.length }), items), { disabled: !sel.length });
		picks.replaceChildren(
			some ? acts(t("editor.prio.priority"), [1, 2, 3, 0].map((n) => ({ label: n ? t("editor.phone.priority_n", { n }) : t("editor.phone.no_priority"), note: t("editor.phone.on_system", { system: sysName(s) }), fn: () => edit(() => {
				const map = policyOf(s);
				for (const c of sel.filter(p25)) { const f = ((map.get(c.id) ?? 0) & ~3) | n; f ? map.set(c.id, f) : map.delete(c.id); }
				setPolicy(s, map);
			}) }))) : "",
			acts(t("editor.phone.record"), [true, false].map((on) => ({ label: t(on ? "editor.phone.rec_on" : "editor.phone.rec_off"), fn: () => edit(() => { for (const c of sel) if (on && c.mode !== "nxdn") c.rec = true; else delete c.rec; }) }))),
			button(t("editor.delete"), () => { const n = sel.length; g.pick(null); ctx.removed(t("editor.phone.talk_groups", { n }), () => remove(m, "contacts", sel)); }, { danger: true, disabled: !sel.length }));
	};
	g.onSelect = chosen;
	const redraw = () => { g.el.scrollTop = 0; refresh(); };
	const actions = [
		["add", tk("new_tg"), () => (m.contacts.length >= LIMITS.contacts ? ctx.api.say(tk("contacts_full", { max: LIMITS.contacts }), "warn") : open(newContact({ name: t("editor.phone.new_tg_name"), id: 1, type: "group", timeslot: 0 }), true))],
		["more", t("app.nav.more"), () => sheet(t("editor.tab.talkgroups"), [
			{ label: t("editor.phone.several"), note: t("editor.phone.hold"), fn: () => g.pick(true) },
			{ label: t("editor.phone.folders"), note: t("editor.phone.folders_note"), fn: () => { S.tree = true; refresh(); } }, ...undoItems()])],
	];
	const showing = (k, label) => chip(label, S.show === k, () => { S.show = S.show === k ? null : k; redraw(); });
	const chips = h("div", { class: "app-chips" },
		chip(S.group ? `${S.group} (${groups.get(S.group)})` : `${t("editor.phone.all", { n: all.length })} \u203a`, true, () => pickOne(t("editor.phone.show_tgs"), [[null, t("editor.phone.all_of"), t("editor.phone.talk_groups", { n: all.length })], ...[...groups].sort((a, b) => byName.compare(a[0], b[0])).map(([k, n]) => [k, k, t("editor.phone.talk_groups", { n })])],
			S.group, (k) => { S.group = k; redraw(); })),
		s ? showing("prio", t("editor.prio.priority")) : null, s ? showing("followed", t("editor.phone.followed")) : null, showing("rec", t("editor.phone.recorded")), s ? showing("locked", t("editor.prio.locked_out")) : null);
	g.setRows(rows);
	chosen();
	const old = g.el.scrollTop;
	requestAnimationFrame(() => { if (g.el.scrollTop !== old) g.el.scrollTop = old; });	// (its place is lost while it is moved into the new page)
	return h("div", { class: "rows-page" }, searchBox(S.filter, (v) => { S.filter = v; g.setFilter(v); }, t("editor.phone.name_or_id")), chips,
		systems.length > 1 ? h("button", { type: "button", class: "app-line", onclick: () => pickOne(t("editor.phone.prios_of"), systems.map((x) => [x, sysName(x), t("editor.phone.with_prio", { n: [...policyOf(x).values()].filter((f) => f & 3).length })]), s, (x) => { S.sys = x; refresh(); }) },
			`${t("editor.phone.prios_of")} `, h("strong", {}, sysName(s)), " \u203a") : null, g.el, picks);
}

export function leaveTalkgroups() {
	S.tree = false;
	if (S.list?.picking) S.list.pick(null);
}
