// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// The SSTV pictures page (sstvpics.js): what the radio received, shown here, saved as PNG files, deleted. Nothing here is part
// of the codeplug
import { Pics, PicsError, PIC_WIDTH, percent, picId, picName, pixels } from "../codeplug/sstvpics.js?v=0cc6ad2380";
import { when } from "../codeplug/calls.js?v=ae74ebdaa4";
import { mhz } from "../codeplug/fields.js?v=33f6aa5be1";
import { zip } from "../flasher/zip.js?v=1a8b14e683";
import { inApp } from "../flasher/phoneapp.js?v=fe2058ac57";

// Kept while the editor is open: the list of one radio, and every picture that was read (raw: its rows as on the radio)
const S = { pics: null, room: 10, raw: new Map(), png: new Map() };

const canvasOf = (p, h) => {
	const c = h("canvas", { width: PIC_WIDTH, height: p.height });
	c.getContext("2d").putImageData(new ImageData(pixels(p, S.raw.get(picId(p))), PIC_WIDTH, p.height), 0, 0);
	return c;
};

export function sstvTab(api) {
	const { h, t, button, say, download, confirmDialog } = api;
	const title = (p) => (p.time ? when(p) : t("editor.pics.number", { n: p.number }));
	const what = (p) => [p.format, `${mhz(p.hz)} MHz`, p.from, percent(p) < 100 ? t("editor.pics.part", { n: percent(p) }) : ""].filter(Boolean).join(", ");
	const run = (text, fn) => api.withPics(text, async (pics, bar, signal) => {
		try {
			return await fn(pics, bar, signal);
		} catch (e) {
			if (e?.name === "AbortError") return undefined;
			if (!(e instanceof PicsError)) throw e;
			say(t(`editor.pics.err_${e.key}`), "warn");
			return undefined;
		}
	});
	const get = () => run(t("editor.pics.getting"), async (pics, bar, signal) => {
		const got = await pics.list();
		if (!got) return say(t("editor.pics.none_here"), "warn");
		S.pics = got.pics;
		S.room = got.room;
		const ids = new Set(got.pics.map(picId)), want = got.pics.filter((p) => !S.raw.has(picId(p))), all = want.reduce((n, p) => n + p.rows, 0);
		for (const id of [...S.raw.keys()]) if (!ids.has(id)) S.raw.delete(id), S.png.delete(id);
		let before = 0;
		try {
			for (const p of want) {
				try {
					S.raw.set(picId(p), await pics.read(p, { signal, progress: (n, of) => bar.set(before + p.rows * n / of, all) }));
				} catch (e) {
					if (e?.key !== "gone") throw e;	// a newer one took its place meanwhile
					S.pics = S.pics.filter((x) => x !== p);
				}
				before += p.rows;
			}
		} finally {
			api.refresh();	// stopped half way: what came is shown
		}
	});
	const png = async (p) => {
		const id = picId(p);
		if (!S.png.has(id)) S.png.set(id, new Uint8Array(await (await new Promise((r) => canvasOf(p, h).toBlob(r, "image/png"))).arrayBuffer()));
		return S.png.get(id);
	};
	const here = (S.pics ?? []).filter((p) => S.raw.has(picId(p)));
	const save = async (list) => {
		if (list.length === 1) return download(picName(list[0]), await png(list[0]));
		const files = [], used = new Set();
		for (const p of list) {
			let name = picName(p);
			for (let k = 2; used.has(name); k++) name = picName(p).replace(/\.png$/, ` (${k}).png`);
			used.add(name);
			files.push({ name, data: await png(p) });
		}
		return download(`SSTV ${files.length} pictures.zip`, await zip(files));
	};
	const remove = (p) => confirmDialog(t("editor.pics.delete_ask", { name: title(p) }), t("editor.pics.delete"), () => run(t("editor.pics.deleting"), async (pics) => {
		await pics.remove(p);
		S.pics = S.pics.filter((x) => x !== p);
		S.raw.delete(picId(p));
		S.png.delete(picId(p));
		api.refresh();
	}));
	const card = (p) => {
		const c = canvasOf(p, h);
		c.setAttribute("role", "img");
		c.setAttribute("aria-label", `${title(p)}, ${what(p)}`);
		return h("figure", { class: "pic" }, c, h("figcaption", {}, h("strong", {}, title(p)), h("span", { class: "small muted" }, what(p))),
			h("div", { class: "w2-btns" }, button(t("editor.pics.save"), () => save([p]), { quiet: true }), button(t("editor.pics.delete"), () => remove(p), { quiet: true })));
	};
	const missed = (S.pics?.length ?? 0) - here.length;
	return h("div", { class: "ed-scanner pics" },
		h("h2", {}, t("editor.tab.sstv")), h("p", { class: "small muted" }, `${t("editor.pics.intro", { n: S.room })} ${t("editor.pics.experimental")}`),
		h("div", { class: "w2-btns" }, button(S.pics ? t("editor.pics.get_again") : t("editor.pics.get"), get, { primary: !S.pics }),
			here.length > 1 ? button(t("editor.pics.save_all"), () => save(here), { quiet: true }) : null),
		missed ? h("p", { class: "small" }, t("editor.pics.missed", { n: missed })) : null,
		S.pics && !S.pics.length ? h("p", {}, t("editor.pics.empty")) : null,
		here.length ? h("div", { class: "pics-grid" }, ...here.map(card)) : null);
}
