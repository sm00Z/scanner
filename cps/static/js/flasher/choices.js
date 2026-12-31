// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// The firmware builder's choices, without a page (ownbuild.js draws it): what comes on or goes off with a choice, the
// room it takes, and the build code. The table is the firmware project's (data/picker.json, from its sm00z/make-kit.py):
// groups of choices, each with its main switches and its parts. A part is on when its choice is, everything it needs is,
// and it wasn't turned off by itself. What every build has, and what comes with a choice (core, follows), isn't shown.

export class Choices {
	constructor(table) {
		this.table = table;
		this.items = table.groups.flatMap((g) => g.items);
		this.byId = new Map(this.items.map((i) => [i.id, i]));
		this.owner = new Map(this.items.flatMap((i) => [...i.main, ...i.parts].map((s) => [s, i])));
		this.main = new Set(this.items.flatMap((i) => i.main));
		this.always = new Set(Object.keys(table.core).filter((s) => !(s in table.follows)));	// in every build
		this.on = new Set();	// choices
		this.off = new Set();	// parts turned off by themselves
	}
	copy() { return Object.assign(new Choices(this.table), { on: new Set(this.on), off: new Set(this.off) }); }
	take(other) { this.on = new Set(other.on); this.off = new Set(other.off); }

	unmet(s, sw) { return (this.table.needs[s] ?? []).filter((n) => ![n].flat().some((x) => sw.has(x) || this.always.has(x))); }
	// Every switch of a build: the choices', the ones always there, and the small ones that come with a choice
	whole(sw = this.switches()) { return [...sw, ...this.always, ...Object.keys(this.table.follows).filter((s) => this.table.follows[s].every((n) => sw.has(n)))]; }
	// The switches the choices come to
	switches() {
		const sw = new Set([...this.on].flatMap((id) => { const i = this.byId.get(id); return [...i.main, ...i.parts.filter((p) => !this.off.has(p))]; }));
		for (let more = true; more;) {
			more = false;
			for (const s of sw) if (this.unmet(s, sw).length || sw.has(this.table.instead[s])) { sw.delete(s); more = true; }
		}
		return sw;
	}
	// Turns on what a switch needs: the choices it belongs to, and parts turned off before
	#bring(s) {
		const i = this.owner.get(s);
		if (!i) return;	// always there
		if (this.off.delete(s) || !this.on.has(i.id)) {
			this.on.add(i.id);
			for (const m of new Set([...i.main, s])) for (const n of this.table.needs[m] ?? []) {
				const sw = this.switches();
				if (Array.isArray(n)) { if (!n.some((x) => sw.has(x))) this.#bring(n[0]); } else if (!sw.has(n)) this.#bring(n);
			}
		}
	}
	// Choices whose main switches can't be there any more go off, until all is well
	#settle() {
		for (let more = true; more;) {
			more = false;
			const sw = this.switches();
			for (const id of this.on) if (this.byId.get(id).main.some((s) => !sw.has(s))) { this.on.delete(id); more = true; }
		}
	}
	#told(before) {
		const off = [...before.on].filter((x) => !this.on.has(x)), on = [...this.on].filter((x) => !before.on.has(x));
		return { on, off };
	}
	// A choice on or off. Gives the choices that came on and went off with it: { on, off }, itself among them
	set(id, want) {
		const before = this.copy(), item = this.byId.get(id);
		if (want) {
			// one that stands in for another: the other goes
			for (const s of item.main) {
				if (this.table.instead[s]) this.on.delete(this.owner.get(this.table.instead[s])?.id);
				for (const [x, other] of Object.entries(this.table.instead)) if (other === s) this.on.delete(this.owner.get(x)?.id);
			}
			for (const s of item.main) this.#bring(s);
		} else this.on.delete(id);
		this.#settle();
		return this.#told(before);
	}
	// One switch by itself (Advanced): a part, or a choice's main switch, which is the choice
	setSwitch(s, want) {
		if (this.main.has(s)) return this.set(this.owner.get(s).id, want);
		const before = this.copy(), item = this.owner.get(s);
		if (want) {
			this.off.add(s);	// so bringing it looks at its needs even when the choice is on
			this.#bring(s);
			for (const m of item.main) if (!this.switches().has(m)) this.#bring(m);
		} else this.off.add(s);
		this.#settle();
		return this.#told(before);
	}
	preset(name) {
		this.on = new Set(this.items.filter((i) => i.presets.includes(name)).map((i) => i.id));
		this.off = new Set();
		this.#settle();
	}
	// The preset these choices are, or null
	presetNow() { return this.table.presets.find((p) => { const c = new Choices(this.table); c.preset(p); return c.code() === this.code(); }) ?? null; }

	// --- Room. Sizes are guesses from many real builds; exact ones come with a build ---
	size(sw = this.switches()) {
		const { base, sizes } = this.table.sizes, out = [...base];
		for (const s of sw) for (const k of [0, 1]) out[k] += sizes[s]?.[k] ?? 0;
		return out;
	}
	// The measured size of a ready mix, or null
	exact() { return this.table.sizes.presets?.[this.presetNow()] ?? null; }
	// The most a build may take: [flash, RAM]
	most() { const { room, size } = this.table; return [size.flash - room.flash, size.ram - room.ram]; }
	// Whether a choice surely doesn't fit beside the others: which memory, by how much, or null. Close ones are let
	// through: the compiler has the last word
	tooBig(id) {
		if (this.on.has(id)) return null;
		const c = this.copy();
		c.set(id, true);
		const n = c.size(), most = this.most(), err = this.table.sizes.error;
		const over = [0, 1].map((k) => n[k] - err[k] - most[k]);
		return over[0] <= 0 && over[1] <= 0 ? null : over[1] > 0 ? { memory: "ram", by: over[1] } : { memory: "flash", by: over[0] };
	}
	// Whether a choice, by the guess, goes over a limit that the choices without it keep
	mayNotFit(id) {
		if (this.on.has(id)) return false;
		const c = this.copy(), most = this.most(), was = this.size();
		c.set(id, true);
		const now = c.exact() ?? c.size(), guess = c.size();		// what it adds: a guess against a guess
		return [0, 1].some((k) => now[k] > most[k] && guess[k] > was[k]);
	}
	// Choices to turn off to make room, the ones freeing the most of a memory first
	roomFrom(memory, not = null) {
		const k = memory === "ram" ? 1 : 0, now = this.size()[k];
		const keep = new Set();
		if (not) { const c = this.copy(), had = new Set(c.on); c.set(not, true); for (const id of c.on) if (!had.has(id)) keep.add(id); for (const s of c.switches()) if (c.byId.get(not).main.some((m) => this.#needs(m, s))) keep.add(this.owner.get(s)?.id); }
		return [...this.on].filter((id) => !keep.has(id)).map((id) => { const c = this.copy(); c.set(id, false); return { id, frees: now - c.size()[k] }; })
			.filter((x) => x.frees > 0).sort((a, b) => b.frees - a.frees);
	}
	// What to turn off so that a build that came out too big fits: over = the bytes missing of each memory { flash, ram }.
	// { one: the choices that are enough alone, the smallest loss first } or, when none is, { all: a few that are together }
	enough({ flash = 0, ram = 0 }) {
		const was = this.size(), need = [flash, ram];
		const freed = (ids) => { const c = this.copy(); for (const id of ids) c.set(id, false); const n = c.size(); return [was[0] - n[0], was[1] - n[1]]; };
		const fits = (f) => f[0] >= need[0] && f[1] >= need[1];
		const list = [...this.on].map((id) => ({ id, f: freed([id]) }));
		const one = list.filter((x) => fits(x.f)).sort((a, b) => a.f[0] - b.f[0]).map((x) => x.id);
		if (one.length) return { one, all: [] };
		const all = [];
		const lack = (f) => [0, 1].reduce((n, k) => n + (need[k] ? Math.max(0, need[k] - f[k]) / need[k] : 0), 0);
		while (!fits(freed(all))) {
			const next = [...this.on].filter((id) => !all.includes(id)).map((id) => ({ id, l: lack(freed([...all, id])) })).sort((a, b) => a.l - b.l)[0];
			if (!next || next.l >= lack(freed(all))) return { one: [], all: [] };	// nothing more to gain
			all.push(next.id);
		}
		return { one: [], all };
	}
	#needs(s, n, seen = new Set()) {
		if (seen.has(s)) return false;
		seen.add(s);
		return (this.table.needs[s] ?? []).flat().some((x) => x === n || this.#needs(x, n, seen));
	}

	// --- The build code: the choices by name, and what was turned off in them. New features never change what one means ---
	code() {
		const sw = this.switches();
		return this.items.filter((i) => this.on.has(i.id)).flatMap((i) => [i.id, ...i.parts.filter((p) => this.off.has(p) && !sw.has(p)).map((p) => `-${p}`)]).join(" ") || "none";
	}
	// Reads one: null when it isn't a build code, else the words this version doesn't know
	read(text) {
		const words = String(text).trim().split(/[\s,]+/).filter(Boolean);
		if (!words.length || words.some((w) => !/^-?[A-Za-z0-9_]{1,24}$/.test(w))) return null;
		const known = words.filter((w) => this.byId.has(w) || (w[0] === "-" && this.owner.has(w.slice(1)) && !this.main.has(w.slice(1))));
		if (!known.length && words.join() !== "none") return null;
		this.on = new Set(known.filter((w) => w[0] !== "-"));
		this.off = new Set(known.filter((w) => w[0] === "-").map((w) => w.slice(1)));
		for (const id of [...this.on]) for (const s of this.byId.get(id).main) for (const n of this.table.needs[s] ?? []) {	// one made by hand may lack a need
			const sw = this.switches();
			if (Array.isArray(n) ? !n.some((x) => sw.has(x)) : !sw.has(n)) this.#bring([n].flat()[0]);
		}
		this.#settle();
		return words.filter((w) => !known.includes(w) && w !== "none");
	}
}

// Two builds with the same switches are the same firmware: what a kept or ready-made one is found by
export const buildKey = async (kitId, switches) => {
	const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${kitId}:${[...switches].sort().join(",")}`));
	return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
};
