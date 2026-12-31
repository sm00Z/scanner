// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z: Pages > Heard by the radio (learnedtones.js): the pager tones it learned, named, put into the table, or removed
import { FIRE_MAX, FIRE_NAME, playFire } from "../codeplug/firetones.js?v=b7bf0bf196";
import { LEARNED_MAX, learnedToTable, nearestStandard } from "../codeplug/learnedtones.js?v=f792031869";

const hz = (a, b) => (b ? `${a.toFixed(1)} / ${b.toFixed(1)} Hz` : `${a.toFixed(1)} Hz`);

export function learnedPart({ S, h, t, change, button, say }) {
	const list = S.model.learnedTones ?? [], edit = (fn) => change(t("editor.undo.edit"), fn);
	const one = (x, i) => {
		const name = h("input", { type: "text", class: "learned-name", maxlength: FIRE_NAME, value: x.name, placeholder: t("editor.learned.name"), "aria-label": t("editor.learned.name") });
		name.addEventListener("change", () => edit(() => { x.name = name.value.replace(/[^\x20-\xFE]/g, "").trim().slice(0, FIRE_NAME); }));
		const what = x.dtmf ? t("editor.learned.digits", { digits: x.dtmf }) : hz(x.a, x.b);
		const long = x.dtmf ? "" : `, ${x.aS.toFixed(1)} s${x.b ? ` + ${x.bS.toFixed(1)} s` : ""}`;
		const near = nearestStandard(x), other = near && (near.a !== x.a || near.b !== x.b) ? near : null;
		const where = (S.model.channels.includes(x.channel) ? x.channel.name : t("editor.learned.no_channel")) + (x.group ? `, TG ${x.group}` : "");
		return h("li", { class: "learned", "data-n": String(i) },
			h("div", {}, h("strong", {}, what), long, " ", h("span", { class: "small muted" }, `${where}. ${t("editor.learned.times", { n: x.count })}`)),
			x.voice ? h("p", { class: "small muted" }, t("editor.learned.voice")) : null,
			other ? h("p", { class: "small" }, `${t("editor.learned.near", { tones: hz(other.a, other.b) })} `,
				button(t("editor.learned.use"), () => edit(() => Object.assign(x, other)), { quiet: true })) : null,
			h("div", { class: "learned-do" }, name,
				button(t("editor.fire.play"), () => playFire(x), { quiet: true }),
				button(t("editor.learned.add"), () => {
					let why = null;
					edit(() => ((why = learnedToTable(S.model, x, FIRE_MAX)) ? false : undefined));
					say(why ? t(`editor.learned.err_${why}`) : t("editor.learned.added", { name: x.name.toUpperCase() }), why ? "warn" : undefined);
				}, { disabled: !x.name }),
				button(t("editor.learned.remove"), () => edit(() => { S.model.learnedTones = S.model.learnedTones.filter((y) => y !== x); }), { quiet: true })));
	};
	return h("section", { id: "g-learned" },
		h("h3", {}, t("editor.learned.title")),
		h("p", { class: "small muted" }, t("editor.learned.intro")),
		list.length ? h("ul", { class: "learned-list" }, ...list.map(one)) : h("p", { class: "muted" }, t("editor.learned.none")),
		list.length ? h("p", { class: "small muted" }, t("editor.learned.count", { n: list.length, max: LEARNED_MAX })) : null);
}
