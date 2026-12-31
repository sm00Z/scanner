// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The app's What's new page. It opens once by itself after an installation (on everything sm00Z
// can do) or an update (on what changed) (home.js), and from More. A button leads to the other list.
import { el, words, view, sections } from "../news.js?v=9e9f4c8833";
import { shell, inLanguage } from "./shell.js?v=93d54ecfee";
import { releases, seen, newcomer } from "./news.js?v=98138ef44e";

const first = location.hash === "#first", home = "phone/index.html";
shell(first ? "home" : "more", "app.more.new", first ? home : "phone/more.html");
const all = await releases(), news = document.getElementById("news");
function show(welcome) {
	const txt = view(all, welcome), swap = txt.swap ? el("button", { type: "button", class: "btn", id: "swap" }, txt.swap) : "";
	if (swap) swap.addEventListener("click", () => { show(!welcome); scrollTo(0, 0); });
	news.replaceChildren(el("h2", {}, txt.title), txt.lead ? el("p", {}, txt.lead) : "", swap, ...sections(txt));
}
show(first && newcomer());
const ok = document.getElementById("ok");
ok.textContent = words.close;
ok.href = inLanguage(first ? home : "phone/more.html");
seen(all[0]);
