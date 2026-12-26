// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// Builds the public sites: node build.mjs
//   dist/front, dist/scanner   what each address serves (site.json, projects.json, pages/), each other language in a folder (texts/)
import { readFileSync as read, writeFileSync as write, mkdirSync, cpSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { each, marks } from "./text.mjs";
const site = JSON.parse(read("site.json")), projects = JSON.parse(read("projects.json")).projects.filter((p) => p.public), css = read("site.css", "utf8");
const LANGS = JSON.parse(read("languages.json")).languages, tag = (l) => l.tag || l.code;
// t(English) in a language: from texts/<code>.json. Every missing or wrong one is named at the end, and then nothing counts as built
const wrong = [], used = new Set();
const words = Object.fromEntries(LANGS.map(({ code }) => [code, code === "en" ? null : JSON.parse(read(`texts/${code}.json`))]));
const say = (code) => (en) => {
	used.add(en);
	if (!words[code]) return en;
	const x = words[code][en];
	if (!x) wrong.push(`${code}: no translation: ${en}`); else if (marks(x) !== marks(en)) wrong.push(`${code}: other tags or links: ${en}`);
	return x || en;
};
const SCANNER = [["home", "Home"], ["start", "New here"], ["update", "Have it already"], ["recovery", "Recovery"], ["downloads", "Downloads"], ["about", "About"]];
const MARK = '<svg viewBox="0 0 120 120" aria-hidden="true"><g fill="none" stroke-linecap="round"><path d="M20 64V56a40 40 0 0 1 80 0v8" stroke="var(--m1)" stroke-width="8"/><path d="M80 34V17" transform="rotate(14 80 34)" stroke="#ffb347" stroke-width="8"/></g><rect x="27" y="30" width="66" height="84" rx="16" fill="var(--m2)"/><rect x="35" y="38" width="50" height="34" rx="9" fill="var(--m3)"/><g fill="var(--m1)"><circle cx="50" cy="51" r="5"/><circle cx="70" cy="51" r="5"/><rect x="11" y="54" width="18" height="30" rx="9"/><rect x="91" y="54" width="18" height="30" rx="9"/></g><path d="M51 60q9 8 18 0" fill="none" stroke="var(--m1)" stroke-width="4" stroke-linecap="round"/><path d="M44 79H76M47 84.5H73" stroke="#ffb347" stroke-width="3" stroke-linecap="round"/><path d="M38 90h12v6H38zM54 90h12v6H54zM70 90h12v6H70zM38 99h12v6H38zM54 99h12v6H54z" fill="var(--m3)"/><path d="M70 99h12v6H70z" fill="#ffb347"/></svg>';
const keys = [0, 1, 2, 3].flatMap((r) => [0, 1, 2].map((c) => `<rect x="${96 + c * 38}" y="${352 + r * 24}" width="32" height="17" rx="6" fill="${r === 3 && c === 2 ? "#ffb347" : "#e8f4fd"}"/>`)).join("");
const RADIO = `<svg class="radio" viewBox="0 0 300 480" role="img" aria-label="{{alt}}"><path d="M30 230V150a120 120 0 0 1 240 0v80" fill="none" stroke="var(--m1)" stroke-width="20" stroke-linecap="round"/><path d="M212 90V20" stroke="#ffb347" stroke-width="18" stroke-linecap="round" transform="rotate(10 212 90)"/><rect x="58" y="72" width="184" height="394" rx="38" fill="var(--m2)"/><rect x="73" y="90" width="154" height="203" rx="15" fill="#0c151d"/><image href="img/radio-home-call.webp" x="78" y="95" width="144" height="193"/><path d="M106 312H194M116 328H184" stroke="#ffb347" stroke-width="7" stroke-linecap="round"/>${keys}<rect x="10" y="196" width="46" height="88" rx="23" fill="var(--m1)"/><rect x="244" y="196" width="46" height="88" rx="23" fill="var(--m1)"/></svg>`;
// Where the buttons lead, by their English text. A file of the release (site.json "files"), or a page of the CPS, which is on the site too
const GET = { "Download for Windows": "windows", "sm00Z CPS for Windows": "windows", "Download Rescue": "rescue", "Download sm00Z Rescue for Windows": "rescue",
	"Download for Android": "android", "sm00Z for Android": "android", "Download the manual": "manual", "Download the complete folder": "folder" };
const TOOL = { "Open the flasher": "flash/index.html", "Open the editor": "codeplug/index.html", "Open the fixer": "flash/index.html#fix", "Open the step-by-step fixer": "flash/index.html#fix" };
const tool = (page, code) => `https://${site.scanner}/cps/${code === "en" ? "" : `${code}/`}${page}`;
function address(kind, en, code) {
	const x = (kind === "get" ? GET : TOOL)[en], file = kind === "get" && site.files[x];
	if (!x || (kind === "get" && !file)) throw new Error(`no address for the button "${en}"`);
	return file ? `${site.code}/firmware/releases/download/${site.version}/${encodeURIComponent(file)}` : tool(x, code);
}
function button(t, _, to) {
	const wait = _("Available once {version} is out").replace("{version}", site.version);
	return site.released ? `<a class="btn main" href="${to}">${t}</a>` : `<button class="btn main" disabled title="${wait}">${t}</button>`;
}
// link(site, page, language), lang: the page's own; root: where img/ is from here
function page(name, to, lang = "en", root = "") {
	const _ = say(lang), link = (s, p) => to(s, p, lang), raw = read(`pages/${name}.html`, "utf8"), title = _(raw.match(/<!-- title: (.*?) -->/)[1]), src = each(raw, _), buttons = [...raw.matchAll(/\{\{(get|tool):(.*?)\}\}/g)].map((m) => address(m[1], m[2], lang));
	const cards = projects.map((p) => `<a class="project" href="${link(p.id, "home")}"><img src="img/${p.picture}" alt=""><span><h2>${p.name}</h2><p>${_(p.line)}</p><span class="btn main">${_(`Open ${p.name}`)}</span></span></a>`).join("");
	const body = src.replace(/<!--.*?-->\n/, "").replaceAll("{{radio}}", RADIO.replace("{{alt}}", _("A radio wearing headphones. Its screen shows a call on a P25 system"))).replaceAll("{{projects}}", cards).replace(/\{\{(?:get|tool):(.*?)\}\}/g, (m, t) => button(t, _, buttons.shift())).replace("data-tool", `data-to="${tool("flash/index.html", lang)}"`).replace(/\{\{(\w+):(\w+)\}\}/g, (m, s, p) => link(s, p)).replace(/(src|href)="img\//g, `$1="${root}img/`);
	if (body.includes("{{")) throw new Error(`${name}: ${body.match(/\{\{.*?\}\}/)[0]} isn't known`);
	const scanner = name !== "front", nav = scanner ? `<nav aria-label="${_("Main")}">${SCANNER.map(([id, t]) => `<a href="${link("scanner", id)}"${id === name ? ' aria-current="page"' : ""}>${_(t)}</a>`).join("")}</nav>` : "";
	const here = scanner ? "scanner" : "front", list = LANGS.map((l) => `<a href="${to(here, name, l.code)}" lang="${tag(l)}" hreflang="${tag(l)}"${l.code === lang ? ' aria-current="true"' : ""}>${l.name}</a>`).join("");
	const menu = `<details class="lang"><summary><span class="sr">${_("Language")}: </span>${LANGS.find((l) => l.code === lang).name}</summary><div>${list}</div></details>`;
	const note = lang === "en" ? "" : `<p class="note"><span class="wrap">${_("No native speaker has checked this translation yet. When in doubt, the English text counts:")} <a href="${to(here, name, "en")}" lang="en" hreflang="en">English</a></span></p>`;
	return { title, html: `<header><div class="wrap"><a class="brand" href="${scanner ? link("scanner", "home") : link("front", "front")}">${MARK}sm00Z</a>${nav}${menu}</div></header>${note}<main>${body}</main><footer><div class="wrap"><p><a href="${link("scanner", "recovery")}">${_("Rescue a radio")}</a> · ${scanner ? `<a href="${link("front", "front")}">${_("All sm00Z versions")}</a> · ` : ""}<a href="${link("scanner", "about")}">${_("Credits and licenses")}</a></p><p>${_("Made by the sm00Z Project. Free under the GPL. Not affiliated with Baofeng.")}</p></div></footer>` };
}
const agree = (_) => 'const b=[...document.querySelectorAll(".agree input")],i=document.getElementById("install"),w=document.getElementById("why"),R=' + JSON.stringify(site.released) + ',V=' + JSON.stringify(site.version) + ';const set=()=>{const ok=b.every(x=>x.checked);i.disabled=!(ok&&R);w.textContent=ok?(R?"":' + JSON.stringify(_("The flasher opens here once {version} is out.")) + '.replace("{version}",V)):' + JSON.stringify(_("Tick the three boxes first.")) + '};b.forEach(x=>x.addEventListener("change",set));if(i){i.onclick=()=>{location.href=i.dataset.to};set()}';
const head = (title, style, extra = "", lang = "en") => `<!DOCTYPE html>\n<html lang="${tag(LANGS.find((l) => l.code === lang))}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>${extra}${style}</head><body>`;
const face = (n, u) => `@font-face{font-family:Figtree;font-weight:400 800;font-display:swap;src:url(${u}) format("woff2");unicode-range:${n}}`;
const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD", EXT = "U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF";
const file = (p, lang, index = "index.html") => (lang === "en" ? "" : `${lang}/`) + (p === "home" || p === "front" ? index : `${p}.html`);
for (const s of ["front", "scanner"]) {
	const out = `dist/${s}`;
	mkdirSync(out, { recursive: true }); cpSync("img", `${out}/img`, { recursive: true }); cpSync("fonts", `${out}/fonts`, { recursive: true });
	write(`${out}/site.css`, face(LATIN, "fonts/figtree-latin.woff2") + face(EXT, "fonts/figtree-latin-ext.woff2") + "\n" + css); write(`${out}/CNAME`, `${site[s]}\n`);
	for (const { code } of LANGS) for (const name of s === "front" ? ["front"] : SCANNER.map((x) => x[0])) {
		const root = code === "en" ? "" : "../", link = (to, p, l) => (to === s ? root + file(p, l) : `https://${site[to]}/${file(p, l, "")}`);
		const { title, html } = page(name, link, code, root);
		const same = LANGS.map((l) => `<link rel="alternate" hreflang="${tag(l)}" href="https://${site[s]}/${file(name, l.code, "")}">`).join("") + `<link rel="alternate" hreflang="x-default" href="https://${site[s]}/${file(name, "en", "")}">`;
		if (root) mkdirSync(`${out}/${code}`, { recursive: true });
		write(`${out}/${file(name, code)}`, `${head(title, `<link rel="stylesheet" href="${root}site.css">`, `<link rel="icon" href="${root}img/icon.svg">${same}`, code)}${html}${name === "start" ? `<script>{${agree(say(code))}}</script>` : ""}</body></html>\n`);
	}
}
for (const [code, w] of Object.entries(words)) for (const en of Object.keys(w || {})) if (!used.has(en)) wrong.push(`${code}: no longer on the site: ${en}`);
if (wrong.length) { console.error(wrong.join("\n")); throw new Error(`${wrong.length} texts to translate or remove (texts/)`); }
// updates.json: what sm00Z CPS and the app read to learn of a newer version (sm00z/cps electron/updates.js, sm00z/android
// UpdateFile.kt). Only with a released site, and never a half filled one. A harmful version goes into "withdrawn"
if (site.released) {
	// sm00Z CPS itself, on scanner.sm00z.org/cps/: its pages as they are in sm00z/cps, which lies beside this repository (or CPS=folder)
	const from = process.env.CPS || "../cps", out = "dist/scanner/cps", version = JSON.parse(read(`${from}/data/build.json`)).version;
	if (`v${version}` !== site.version) throw new Error(`the CPS in ${from} is ${version}, the website ${site.version}`);
	const parts = execFileSync("git", ["-C", from, "ls-files", "-z"], { encoding: "utf8" }).split("\0").filter((f) => f && !/^(\.|electron\/|rescue\/|tools\/|server\/|sm00z\/|phone\/|[a-z]+\/phone\/|AGENTS\.md|README|robots\.txt|start-loader)/.test(f));
	if (existsSync(out)) throw new Error("delete dist first: an old CPS is in it");
	for (const f of parts) cpSync(`${from}/${f}`, `${out}/${f}`);
	for (const s of ["front", "scanner"]) write(`dist/${s}/.nojekyll`, "");
	const u = JSON.parse(read("updates.json")), n = /^\d{1,4}(\.\d{1,4}){1,3}$/, own = (x) => /^https:\/\/(([\w-]+\.)*sm00z\.org|github\.com\/sm00z)\//.test(x);
	const a = u.android, ok = u.format === "sm00z-updates/1" && n.test(u.cps.version) && own(u.cps.page) && n.test(a.version) && own(a.url) && a.size > 1e6 && /^[0-9a-f]{64}$/.test(a.sha256)
		&& [...u.cps.withdrawn, ...a.withdrawn].every((v) => n.test(v)) && !u.cps.withdrawn.includes(u.cps.version) && !a.withdrawn.includes(a.version);
	if (!ok) throw new Error("updates.json isn't complete: version, page, url, size, sha256, withdrawn");
	write("dist/scanner/updates.json", JSON.stringify(u) + "\n");
}
console.log(`built: dist/front, dist/scanner; ${LANGS.length} languages, ${used.size} texts`);
