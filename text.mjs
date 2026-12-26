// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// The texts in a page and their translations. A text is what stands between two block tags, with its own <b>, <a> and
// <span class="nb">; also an alt text and the words of {{get:…}} and {{tool:…}}. Its English is its key in texts/<language>.json, so a
// changed English text has no translation until someone makes one.
const inline = (tag) => /^<(b|a)( href="[^"]*")?>$|^<span class="nb">$/.test(tag);
export function each(src, f) {	// src with every text replaced by f(text)
	let out = "", run = "";
	const stack = [], flush = () => { const t = run.trim(); out += /\p{L}/u.test(t.replace(/<[^>]*>/g, "")) ? run.replace(t, () => f(t)) : run; run = ""; };
	for (const [token] of src.matchAll(/<!--[\s\S]*?-->|<[^>]*>|\{\{(?:get|tool):[^}]*\}\}|\{\{\w+\}\}|[^<{]+|\{/g)) {
		if (token.startsWith("<!--")) { flush(); out += token; continue; }
		if (token.startsWith("{{")) { flush(); out += token.replace(/^\{\{(get|tool):(.*)\}\}$/, (_, k, t) => `{{${k}:${f(t)}}}`); continue; }
		if (token[0] !== "<") { run += token; continue; }
		const close = token[1] === "/", single = /^<(img|input|br|image|path|rect|circle)\b/.test(token), mine = close ? stack.pop() : inline(token);
		if (!close && !single) stack.push(mine);
		if (mine && !single) { run += token; continue; }
		flush(); out += token.replace(/ alt="([^"]+)"/, (_, t) => ` alt="${f(t)}"`);
	}
	flush(); return out;
}
// what a translation must keep: the same tags with the same links
export const marks = (t) => (t.match(/<[^>]*>/g) || []).sort().join("");
