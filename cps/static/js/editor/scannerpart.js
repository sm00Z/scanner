// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// Scanner fork: the Scanner tab of the Codeplug Editor. The listen-only scanner's settings in one place, each stored
// natively (docs/spec/p25-codeplug.md 3.4 and 4, codeplug-settings.md key 0x8100):
// - the VFO in auto-detect from power up, and the clock's time zone (blank: from the GPS position);
// - per P25 trunked system: hold time, roaming threshold, and the talk group policy (priority 1-3, locked out);
// - per P25 trunked channel: the talk groups it follows, any number (the editor keeps them in RX group lists
//   that the channel names in its tag);
// - a conversion of codeplugs made with the older naming ("<list>+" continuations, "Priority 1/2/3" lists).
// ctx: { model, t, h, button, change, refresh }
import { LIMITS } from "../codeplug/records.js?v=21e5851706";
import { needsStore, remove, assignNumbers } from "../codeplug/model.js?v=587b83c884";
import { listMax, recordsUsed, FOLLOW_MAX } from "../codeplug/longlists.js?v=5138b7fcf1";
import { LISTS_MAX as SCAN_LISTS } from "../codeplug/scanlists.js?v=d7fbc3d13d";
import { MODE_LIMITS } from "../codeplug/channelmodes.js?v=777c19727a";
import { P25T_MORE_MAX, P25_POLICY_CLASS, P25_POLICY_PER, P25_POLICY_LOCKOUT } from "../codeplug/mode_p25.js?v=5e84355141";

const KIND_P25T = 3, SYSTYPE_P25T = 3;
const SHOWN = 200;			// lines a page draws at once; its filter finds the others
const byName = new Intl.Collator();
const PRIO_MAX = 256;			// RADIO_P25_PRIO_MAX
const LOCKOUT_MAX = 128;			// RADIO_P25_LOCKOUT_MAX
const PRIO_NEVER = 0xFFFF;		// key 0x8102: never look back (P25_FOLLOW_PRIO_NEVER)
const PRIO_DEF = { windowMs: 150, checkMs: 5000, lookMs: 250 };	// the firmware's defaults (p25_follow.h, sm00Z RC8: the least intrusive)
const NAME = LIMITS.name;
const ui = { chanFilter: "", system: null, channel: null, filter: "", pick: null, pickFilter: "" };

const groupTg = (c) => c.type === "group" && c.id >= 1 && c.id <= 0xFFFF;
export const trunkSystems = (m) => (m.systems ?? []).filter((s) => s.type === SYSTYPE_P25T);
export const trunkChannels = (m) => m.channels.filter((c) => c.kind === KIND_P25T);

// ── The talk group policy (3.4): class 128 entries of the system, packed ──
export function policyOf(s) {
	const out = new Map();
	for (const e of s.entries ?? []) {
		if (e.cls !== P25_POLICY_CLASS || !e.raw) continue;
		const b = e.raw.subarray(4);
		for (let o = 0; o + 3 <= b.length; o += 3) {
			const tg = b[o] | (b[o + 1] << 8), f = b[o + 2];
			if (tg && f) out.set(tg, f);
		}
	}
	return out;
}

export function policyEntries(s, map) {
	const items = [...map].filter(([tg, f]) => tg >= 1 && tg <= 0xFFFF && f).sort((a, b) => a[0] - b[0]);
	const out = [];
	for (let i = 0; i < items.length; i += P25_POLICY_PER) {
		const part = items.slice(i, i + P25_POLICY_PER);
		const raw = new Uint8Array(4 + 3 * part.length);
		raw[0] = ((s.number ?? 1) - 1) & 0xFF;
		raw[1] = P25_POLICY_CLASS;
		raw[2] = 0xFF;
		raw[3] = 0;
		part.forEach(([tg, f], j) => {
			raw[4 + 3 * j] = tg & 0xFF;
			raw[5 + 3 * j] = tg >> 8;
			raw[6 + 3 * j] = f;
		});
		out.push({ cls: P25_POLICY_CLASS, group: 0xFF, control: false, flags: 0, raw });
	}
	return out;
}

export function setPolicy(s, map) {
	s.entries = [...(s.entries ?? []).filter((e) => e.cls !== P25_POLICY_CLASS), ...policyEntries(s, map)];
}

// ── The talk groups a trunked channel follows: its RX group list and the ones its tag adds ──
export function followedLists(c) {
	return [c.rxList, ...(c.params?.more ?? []), ...(c.params?.also ?? [])].filter(Boolean);
}

export function followedContacts(c) {
	return [...new Set(followedLists(c).flatMap((l) => l.contacts))].filter(Boolean);
}

// Who else uses list l, besides channel c
const usedElsewhere = (m, l, c) => [...m.channels, ...m.vfo].some((x) => x && x !== c && (x.rxList === l || x.params?.more?.includes(l)));

// Channel c follows exactly these contacts: one list, as long as the radio allows (longlists.js cuts it into the
// radio's 32s when it writes). A list another channel shares is left as it is and a new one made
export function setFollowed(m, c, contacts) {
	let l = c.rxList && !usedElsewhere(m, c.rxList, c) ? c.rxList : null;
	if (!l) {
		l = { number: null, name: (c.name || "Channel").slice(0, NAME), contacts: [] };
		m.rxLists.push(l);
		assignNumbers(m.rxLists, LIMITS.rxLists);
	}
	c.rxList = l;
	c.params = { ...(c.params ?? {}), more: [] };
	l.contacts = contacts.slice(0, listMax(m, l));
}

// ── The older naming, made native ──
// "<name>+" and "<name>++" continuations become the channel's added lists; "Priority 1/2/3" lists become each trunked
// system's policy (the lists then go). What it found and did, for the note
export function legacyFound(m) {
	const cont = trunkChannels(m).filter((c) => c.rxList && !(c.params?.more?.length) && m.rxLists.some((l) => l.name === c.rxList.name + "+"));
	const prio = m.rxLists.filter((l) => /^Priority [123]$/.test(l.name));
	return { cont, prio };
}

export function convertLegacy(m) {
	const { cont, prio } = legacyFound(m);
	for (const c of cont) {
		let name = c.rxList.name;
		const l = c.rxList;
		for (let i = 0; i < 4; i++) {
			const p = m.rxLists.find((x) => x.name === name + "+");
			if (!p) break;
			for (const k of p.contacts) if (k && !l.contacts.includes(k)) l.contacts.push(k);
			name = p.name;
			remove(m, "rxLists", [p]);
		}
		c.params = { ...(c.params ?? {}), more: [] };
	}
	if (prio.length) {
		for (const s of trunkSystems(m)) {
			const map = policyOf(s);
			for (const l of prio) {
				const rank = Number(l.name.slice(-1));
				for (const k of l.contacts) {
					if (!k || !groupTg(k)) continue;
					const f = map.get(k.id) ?? 0;
					const had = f & 3;
					if (!had || rank < had) map.set(k.id, (f & ~3) | rank);
				}
			}
			setPolicy(s, map);
		}
		remove(m, "rxLists", prio.filter((l) => !m.channels.some((c) => c.rxList === l || c.params?.more?.includes(l))));
		assignNumbers(m.rxLists, LIMITS.rxLists);
	}
	return { channels: cont.length, priorityLists: prio.length };
}

// ── The tab ──
// sm00Z: what the Scanner tab held, each where it belongs: the VFO's auto-detect (Radio > Listening) and the clock's
// time zone (Radio > Location & clock) as rows; the talk groups each trunked channel follows (Trunking > Talk groups
// followed); and the room the codeplug has left (Check > Room). A system's hold and site change are in its dialog
// (Systems)
function kit(ctx) {
	const { model: m, t, h, change } = ctx;
	const edit = (fn) => change(t("editor.undo.edit"), fn);
	const sel = (value, opts, onchange, attrs = {}) => {
		const s = h("select", attrs, ...opts.map(([v, label]) => h("option", { value: String(v) }, label)));
		s.value = String(value);
		s.addEventListener("change", () => onchange(s.value));
		return s;
	};
	const row = (label, control, help, id) => {
		if (id) control.id = id;
		return h("div", { class: "form-row" }, h("label", id ? { for: id } : {}, label), control, help ? h("span", { class: "small muted" }, help) : null);
	};
	return { m, t, h, edit, sel, row, g: m.general ?? {} };
}

export function vfoAutoRow(ctx) {
	const { m, t, edit, sel, row, g } = kit(ctx);
	return row(t("editor.rset.vfo_auto"), sel(g.vfoAutoBoot == null ? "" : g.vfoAutoBoot, [["", t("editor.rset.not_set_off")], [1, t("editor.rset.opt.on")], [0, t("editor.rset.opt.off")]],
		(v) => edit(() => (m.general = { ...m.general, vfoAutoBoot: v === "" ? null : Number(v) }))),
		t("editor.rset.vfo_auto_help"), "g-vfoAutoBoot");
}

// How long the zone waits, in steps of 30 s: the radio's choices, and the one stored
const waits = (now) => [...new Set([1, 2, 4, 6, 10, 20, now || 6])].sort((a, b) => a - b);
// sm00Z: P25 site memory and zone following (the radio has both on its Systems screen too)
export function sitesRows(ctx) {
	const { m, t, edit, sel, row, g } = kit(ctx);
	const now = g.p25Sites;
	const put = (k, v) => edit(() => (m.general = { ...m.general, p25Sites: { remember: 1, follow: 2, wait: 0, ...now, [k]: Number(v) } }));
	return [
		row(t("editor.rset.zone_follow"), sel(now?.follow ?? 2, [[0, t("editor.rset.opt.off")], [1, t("editor.rset.follow_once")], [2, t("editor.rset.follow_always")]], (v) => put("follow", v)),
			t("editor.rset.zone_follow_help"), "g-zoneFollow"),
		...((now?.follow ?? 2) === 2 ? [row(t("editor.rset.follow_after"), sel(now?.wait || 6, waits(now?.wait).map((n) => [n, n % 2 ? `${n * 30} s` : `${n / 2} min`]), (v) => put("wait", v)),
			t("editor.rset.follow_after_help"), "g-followAfter")] : []),
		row(t("editor.rset.sites"), sel(now?.remember ?? 1, [[1, t("editor.rset.opt.on")], [0, t("editor.rset.opt.off")]], (v) => put("remember", v)),
			t("editor.rset.sites_help"), "g-p25Sites"),
	];
}

export function clockRow(ctx) {
	const { m, t, edit, sel, row, g } = kit(ctx);
	return row(t("editor.rset.clock_zone"), sel(g.utcOffset == null ? "" : g.utcOffset,
		[["", t("editor.rset.clock_auto")], ...Array.from({ length: 27 }, (_, i) => [i - 12, "UTC" + (i - 12 >= 0 ? "+" : "") + (i - 12)])],
		(v) => edit(() => (m.general = { ...m.general, utcOffset: v === "" ? null : Number(v) }))),
		t("editor.rset.clock_help"), "g-utcAuto");
}

export function followedTab(ctx) {
	const { m, t, h, edit, row } = kit(ctx);
	const { button } = ctx;
	const out = [h("h2", {}, t("editor.tab.followed")),
		h("p", { class: "small muted" }, t("editor.follow.intro"))];
	const legacy = legacyFound(m);
	if (legacy.cont.length || legacy.prio.length) {
		out.push(h("div", { class: "notice" },
			h("p", {}, t("editor.follow.old_naming", { channels: legacy.cont.length, lists: legacy.prio.length })),
			button(t("editor.follow.convert"), () => edit(() => void convertLegacy(m)), { primary: true })));
	}
	const systems = trunkSystems(m);
	if (!systems.length) {
		out.push(h("p", { class: "muted" }, t("editor.prio.no_system")));
		return h("div", { class: "ed-scanner" }, ...out);
	}
	out.push(h("p", { class: "small muted" }, t("editor.follow.any_number", { max: FOLLOW_MAX })));
	const own = new Set(trunkChannels(m).map((c) => c.rxList));
	const others = m.rxLists.filter((l) => !own.has(l)), counts = new Map();
	// sm00Z: a long codeplug: a filter, and the first channels it finds
	const all = trunkChannels(m), q = ui.chanFilter.trim().toLowerCase();
	const found = all.filter((c) => !q || c.name.toLowerCase().includes(q) || (c.system?.name ?? "").toLowerCase().includes(q));
	const drawn = new Set([...found.slice(0, SHOWN), ...(ui.pick && all.includes(ui.pick) ? [ui.pick] : [])]);
	if (all.length > SHOWN) {
		out.push(h("div", { class: "form-row" }, h("input", { type: "search", class: "ed-filter", placeholder: t("editor.follow.filter_channels"), "aria-label": t("editor.follow.filter_channels"), value: ui.chanFilter,
			onchange: (e) => { ui.chanFilter = e.target.value; ctx.refresh(); } }),
			h("span", { class: "small muted" }, found.length > SHOWN ? t("editor.follow.first_of", { shown: SHOWN, n: found.length }) : t("editor.follow.some_of", { n: found.length, total: all.length }))));
	}
	for (const s of systems) {
		const chans = [...drawn].filter((c) => c.system === s || (!c.system && s === systems[0]));
		if (!chans.length) continue;
		out.push(h("h3", {}, s.name || t("editor.prio.system_n", { number: s.number })));
		for (const c of chans) {
			const lists = followedLists(c);
			if (lists.length !== 1 || !counts.has(lists[0])) counts.set(lists[0], followedContacts(c).length);
			const n = counts.get(lists[0]);
			if (lists.length !== 1) counts.delete(lists[0]);
			out.push(h("div", { class: "form-row" },
				h("label", {}, c.name),
				h("label", {}, h("input", { type: "checkbox", checked: !!c.params?.followAll,
					onchange: (e) => edit(() => (c.params = { ...(c.params ?? {}), followAll: e.target.checked })) }), " " + t("editor.follow.every")),
				h("span", { class: "small" }, c.params?.followAll ? t("editor.follow.all_of") : lists.length > 1 ? t("editor.follow.count_lists", { n, lists: lists.length }) : t("editor.follow.count", { n })),
				button(t("editor.follow.choose"), () => { ui.pick = ui.pick === c ? null : c; ui.pickFilter = ""; ctx.refresh(); }, { quiet: true })));
			if (others.length) {
				const also = c.params?.also ?? [];
				out.push(h("div", { class: "form-row small" }, h("span", { class: "muted" }, t("editor.follow.also")),
					...others.map((l) => h("label", {}, h("input", { type: "checkbox", checked: also.includes(l),
						onchange: (e) => edit(() => { const next = e.target.checked ? [...also, l] : also.filter((x) => x !== l); c.params = { ...(c.params ?? {}), also: next }; }) }),
						` ${l.name} (${l.contacts.length})`))));
			}
			if (ui.pick === c) out.push(pickPanel(ctx, c, m.contacts.filter(groupTg)));
		}
	}
	void row;
	return h("div", { class: "ed-scanner" }, ...out);
}

export function roomTab(ctx) {
	const { m, t, h } = kit(ctx);
	const entries = (m.systems ?? []).reduce((a, x) => a + (x.entries?.length ?? 0), 0);
	const bar = (label, used, max) => h("div", { class: "form-row" }, h("label", {}, label),
		h("progress", { max: String(max), value: String(Math.min(used, max)) }), h("span", { class: "small" }, t("editor.room.used", { used, max })));
	return h("div", { class: "ed-scanner" }, h("h2", {}, t("editor.tab.room")),
		h("p", { class: "small muted" }, t("editor.room.intro")),
		bar(t("editor.tab.channels"), m.channels.length, LIMITS.channels),
		bar(t("editor.tab.zones"), m.zones.length, LIMITS.zones),
		bar(t("editor.tab.contacts"), m.contacts.length, LIMITS.contacts),
		bar(t("editor.room.rx_lists"), recordsUsed(m), LIMITS.rxLists),
		bar(t("editor.room.systems"), (m.systems ?? []).length, MODE_LIMITS.systems),
		bar(t("editor.room.entries"), entries, MODE_LIMITS.entries),
		bar(t("editor.tab.w2scan"), (m.scanLists ?? []).length, SCAN_LISTS),
		h("p", { class: "small muted" }, needsStore(m)
			? t("editor.room.needs_v2")
			: t("editor.room.fits_v12")));
}

// The talk groups a channel follows: every group contact with a box, the ones followed first
// Scanner fork: the Priorities tab. The radio-wide priority timings (codeplug key 0x8102) and, per trunked system, the
// talk group priority and lockout table (moved here from the Scanner tab)
export function prioritiesTab(ctx) {
	const { model: m, t, h, change } = ctx;
	const edit = (fn) => change(t("editor.undo.edit"), fn);
	const sel = (value, opts, onchange, attrs = {}) => {
		const s = h("select", attrs, ...opts.map(([v, label]) => h("option", { value: String(v) }, label)));
		s.value = String(value);
		s.addEventListener("change", () => onchange(s.value));
		return s;
	};
	const row = (label, control, help) => h("div", { class: "form-row" }, h("label", {}, label), control, help ? h("span", { class: "small muted" }, help) : null);
	const out = [h("h2", {}, t("editor.tab.priorities")),
		h("p", { class: "small muted" }, t("editor.prio.intro"))];

	// Timings (radio-wide)
	const tm = m.general?.prioTiming ?? null;
	const cur = { windowMs: tm?.windowMs || 0, checkMs: tm?.checkMs || 0, lookMs: tm?.lookMs || 0 };
	const setT = (k, v) => edit(() => {
		const next = { ...cur, [k]: v };
		m.general = { ...m.general, prioTiming: next.windowMs || next.checkMs || next.lookMs ? next : null };
	});
	const never = cur.checkMs === PRIO_NEVER;
	const ms = (k, def, min, max, help, disabled = false) => {
		const el = h("input", { type: "number", min, max, step: 50, placeholder: String(def), value: cur[k] && cur[k] !== PRIO_NEVER ? String(cur[k]) : "", disabled,
			onchange: (e) => { const raw = e.target.value.trim(); const v = raw === "" ? 0 : Math.max(min, Math.min(max, Math.round(Number(raw) || 0))); setT(k, v); } });
		return row(help[0], h("span", { class: "ed-unit" }, el, " ms"), help[1]);
	};
	out.push(h("h3", {}, t("editor.prio.timing")),
		h("p", { class: "small muted" }, t("editor.prio.timing_help")),
		// 50 at least: the radio reads 0 as "use the default" (p25_follow.c), so 0 would quietly be 150 ms
		ms("windowMs", PRIO_DEF.windowMs, 50, 5000, [t("editor.prio.wait"), t("editor.prio.wait_help")]),
		row(t("editor.prio.check"), sel(never ? "never" : "on", [["on", t("editor.prio.check_on")], ["never", t("editor.prio.check_never")]],
			(v) => setT("checkMs", v === "never" ? PRIO_NEVER : 0)),
			t("editor.prio.check_help")),
		ms("checkMs", PRIO_DEF.checkMs, 500, 60000, [t("editor.prio.every"), t("editor.prio.every_help")], never),
		ms("lookMs", PRIO_DEF.lookMs, 50, 2000, [t("editor.prio.look"), t("editor.prio.look_help")], never));

	// Systems
	const systems = trunkSystems(m);
	if (!systems.length) {
		out.push(h("p", { class: "muted" }, t("editor.prio.no_system")));
		return h("div", { class: "ed-scanner" }, ...out);
	}
	if (!systems.includes(ui.system)) ui.system = systems[0];
	const s = ui.system;
	const pol = policyOf(s);
	const nPrio = [...pol.values()].filter((f) => f & 3).length, nLock = [...pol.values()].filter((f) => f & P25_POLICY_LOCKOUT).length;
	out.push(h("h3", {}, t("editor.tab.talkgroups")),
		systems.length > 1 ? row(t("editor.prio.system"), sel(systems.indexOf(s), systems.map((x, i) => [i, x.name || t("editor.prio.system_n", { number: x.number })]), (v) => { ui.system = systems[Number(v)]; ctx.refresh(); }),
			t("editor.prio.system_help")) : null);

	// Talk group policy
	const tgs = m.contacts.filter(groupTg);
	// the filter changes the rows in place, so typing in it never rebuilds the tab (a
	// rebuild replaced the box being typed in and took the cursor out of it after one character)
	const rank = (k) => { const f = pol.get(k.id) ?? 0; return (f & 3) || (f & P25_POLICY_LOCKOUT ? 4 : 5); };	// Priority 1 first
	const matches = (k, q) => !q || k.name.toLowerCase().includes(q.toLowerCase()) || String(k.id).includes(q);
	const shown = [...tgs]
		.sort((a, b) => rank(a) - rank(b) || byName.compare(a.name, b.name));
	const put = (tg, f) => edit(() => {
		const map = policyOf(s);
		if (f) map.set(tg, f);
		else map.delete(tg);
		setPolicy(s, map);
	});
	// sm00Z: a statewide talk group is on every county's list: the same choice for all systems of this network that have
	// priorities (one without any, such as a statewide roaming system, stays without)
	const kin = systems.filter((x) => x !== s && x.fields?.wacn === s.fields?.wacn && x.fields?.sysid === s.fields?.sysid && policyOf(x).size);
	const toAll = (k, f) => edit(() => {
		for (const x of kin) {
			const map = policyOf(x);
			if (f) map.set(k.id, f);
			else map.delete(k.id);
			setPolicy(x, map);
		}
	});
	const line = (k) => {
		const f = pol.get(k.id) ?? 0;
		const all = kin.length && pol.size ? h("button", { type: "button", class: "quiet", disabled: kin.every((x) => (policyOf(x).get(k.id) ?? 0) === f), title: t("editor.prio.same_title", { name: k.name, n: kin.length }),
			"aria-label": t("editor.prio.same_label", { name: k.name }), onclick: () => toAll(k, f) }, kin.every((x) => (policyOf(x).get(k.id) ?? 0) === f) ? t("editor.prio.same") : t("editor.prio.apply_all")) : null;
		const tr = h("tr", {},
			h("td", {}, k.name), h("td", { class: "num" }, String(k.id)),
			h("td", {}, sel(f & 3, [[0, "—"], [1, t("editor.prio.highest")], [2, "2"], [3, "3"]], (v) => put(k.id, (f & ~3) | Number(v)), { "aria-label": t("editor.prio.rank_label", { name: k.name }) })),
			h("td", {}, h("input", { type: "checkbox", checked: !!(f & P25_POLICY_LOCKOUT), "aria-label": t("editor.prio.lock_label", { name: k.name }),
				onchange: (e) => put(k.id, e.target.checked ? f | P25_POLICY_LOCKOUT : f & ~P25_POLICY_LOCKOUT) })),
			kin.length ? h("td", {}, all) : null);
		return tr;
	};
	// (the first ones the filter finds: a line for each of thousands takes seconds)
	const rows = h("tbody", {}), none = h("p", { class: "small muted" });
	const draw = () => {
		const found = shown.filter((k) => matches(k, ui.filter));
		rows.replaceChildren(...found.slice(0, SHOWN).map(line));
		none.textContent = found.length > SHOWN ? t("editor.prio.first_of", { shown: SHOWN, n: found.length }) : t("editor.prio.none");
		none.hidden = found.length ? found.length <= SHOWN : !tgs.length;
	};
	draw();
	const filter = h("input", { type: "search", class: "ed-filter", placeholder: t("editor.prio.filter"), value: ui.filter,
		oninput: (e) => {
			ui.filter = e.target.value;
			draw();
		} });
	out.push(
		h("p", { class: "small muted" }, t("editor.prio.policy_help", { prio: nPrio, prio_max: PRIO_MAX, locked: nLock, locked_max: LOCKOUT_MAX })),
		nPrio > PRIO_MAX || nLock > LOCKOUT_MAX ? h("p", { class: "notice" }, t("editor.prio.too_many")) : null,
		filter,
		h("div", { class: "ed-scanner-table" }, h("table", { class: "grid" },
			h("thead", {}, h("tr", {}, h("th", {}, t("editor.prio.talk_group")), h("th", {}, "ID"), h("th", {}, t("editor.prio.priority")), h("th", {}, t("editor.prio.locked_out")), kin.length ? h("th", {}, t("editor.prio.other_systems")) : null)),
			rows)), none);

	return h("div", { class: "ed-scanner" }, ...out);
}

function pickPanel(ctx, c, tgs) {
	const { model: m, h, button, change, t } = ctx;
	const chosen = new Set((c.rxList?.contacts ?? []).filter(Boolean));
	const box = h("div", { class: "ed-scanner-pick" });
	const count = h("span", { class: "small" });
	const draw = () => {
		const f = ui.pickFilter.toLowerCase();
		const list = tgs.filter((k) => !f || k.name.toLowerCase().includes(f) || String(k.id).includes(f))
			.sort((a, b) => (chosen.has(b) ? 1 : 0) - (chosen.has(a) ? 1 : 0) || byName.compare(a.name, b.name));
		box.replaceChildren(...list.slice(0, Math.max(SHOWN, chosen.size + 100)).map((k) => h("label", { class: "ed-scanner-item" },
			h("input", { type: "checkbox", checked: chosen.has(k), onchange: (e) => { e.target.checked ? chosen.add(k) : chosen.delete(k); upd(); } }),
			` ${k.name} (${k.id})`)), ...(list.length > Math.max(SHOWN, chosen.size + 100) ? [h("span", { class: "small muted" }, t("editor.follow.in_all", { n: list.length }))] : []));
		upd();
	};
	const upd = () => count.textContent = chosen.size > FOLLOW_MAX ? t("editor.follow.chosen_max", { n: chosen.size, max: FOLLOW_MAX }) : t("editor.follow.chosen", { n: chosen.size });
	const filter = h("input", { type: "search", class: "ed-filter", placeholder: t("editor.prio.filter"), value: ui.pickFilter, oninput: (e) => { ui.pickFilter = e.target.value; draw(); } });
	draw();
	const keep = () => tgs.filter((k) => chosen.has(k));
	return h("div", { class: "notice" },
		h("div", { class: "w2-btns" }, filter, count,
			button(t("editor.follow.all_shown"), () => { for (const el of box.querySelectorAll("input")) el.checked = true; tgs.filter((k) => !ui.pickFilter || k.name.toLowerCase().includes(ui.pickFilter.toLowerCase()) || String(k.id).includes(ui.pickFilter)).forEach((k) => chosen.add(k)); upd(); }, { quiet: true }),
			button(t("editor.follow.none"), () => { chosen.clear(); draw(); }, { quiet: true })),
		box,
		h("div", { class: "w2-btns" },
			button(t("editor.save"), () => { ui.pick = null; const own = (c.rxList?.contacts ?? []).filter(Boolean); change(t("editor.undo.edit"), () => setFollowed(m, c, [...own.filter((k) => chosen.has(k)), ...keep().filter((k) => !own.includes(k))])); }, { primary: true }),
			button(t("editor.cancel"), () => { ui.pick = null; ctx.refresh(); }, { quiet: true })));
}
