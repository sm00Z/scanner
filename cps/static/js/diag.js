// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// What the web tools remember of a session, for bug reports: the steps they took, a summary of each frame on the
// wire (never its data), and every error with its stack and causes. Errors also go to the browser console. Kept in
// memory only: nothing leaves the page unless the user downloads a report, or error reporting is on (report.js).
// No DOM here, so the Node tests and the transports can use it.

const EVENTS_MAX = 1500;
const ERRORS_MAX = 50;

const events = [];
const errors = [];
const recs = new WeakMap();	// each error object's record
let current = null;		// the record of the error handled last (recorded now, or again)
const started = Date.now();
let info = { tool: "", version: "" };
let contextFn = () => ({});
let sink = null;

// tool: "editor" or "flasher"; version: the site's build; context: () => what the tool knows now (radio, task)
export function configure({ tool, version, context } = {}) {
	if (tool !== undefined) info.tool = tool;
	if (version !== undefined) info.version = version;
	if (context) contextFn = context;
}

// sink(record, error): called for every error recorded (report.js sends it on when reporting is on)
export function setSink(fn) {
	sink = fn;
}

const since = () => Date.now() - started;

function push(e) {
	events.push(e);
	if (events.length > EVENTS_MAX) events.splice(0, events.length - EVENTS_MAX);
}

// A step worth seeing in a report
export function note(text, data) {
	push({ t: since(), kind: "note", text: String(text).slice(0, 300), ...(data !== undefined ? { data: plain(data) } : {}) });
	if (globalThis.console?.debug) console.debug("[sm00Z]", text, ...(data !== undefined ? [data] : []));
}

// One frame on the wire, as text (command, address, length, result): reports only, not the console
export function wire(text) {
	push({ t: since(), kind: "wire", text });
}

// Errors the user caused or chose: kept in the log, never sent
export function expected(e) {
	return e?.name === "NotFoundError" || e?.name === "AbortError" || e?.code === "stopped" || e?.message === "stopped";
}

// Record an error once (the same object reaching two handlers is one error), print it and pass it to the sink.
// stage: what was being done ("write codeplug", "flash/write"). Returns the record, the first one for an error seen
// before.
export function error(stage, e, extra) {
	if (e && typeof e === "object" && recs.has(e)) {
		current = recs.get(e);
		return current;
	}
	const rec = { t: since(), stage, ...describe(e), ...(extra !== undefined ? { extra: plain(extra) } : {}), expected: expected(e) };
	if (e && typeof e === "object") recs.set(e, rec);
	current = rec;
	errors.push(rec);
	if (errors.length > ERRORS_MAX) errors.shift();
	push({ t: rec.t, kind: "error", text: `${stage}: ${rec.message}` });
	if (globalThis.console?.error) console.error(`[sm00Z] ${stage} failed:`, e, ...(extra !== undefined ? [extra] : []));
	try {
		sink?.(rec, e);
	} catch {
		// a reporting failure never becomes the user's problem
	}
	return rec;
}

// An error as plain data: name, message, code and params (TransportError), stack and its causes
export function describe(e, depth = 0) {
	if (!e || typeof e !== "object") return { name: typeof e, message: String(e) };
	const out = { name: e.name || e.constructor?.name || "Error", message: String(e.message ?? e) };
	if (e.code !== undefined) out.code = e.code;
	if (e.params && Object.keys(e.params).length) out.params = plain(e.params);
	if (e.stack) out.stack = String(e.stack).split("\n").slice(0, 30).join("\n");
	if (e.cause !== undefined && depth < 4) out.cause = describe(e.cause, depth + 1);
	return out;
}

// Something JSON can hold: byte arrays become their length, deep objects stop
export function plain(v, depth = 0) {
	if (v === null || v === undefined || typeof v === "boolean" || typeof v === "string") return v;
	if (typeof v === "number") return Number.isFinite(v) ? v : String(v);
	if (typeof v === "bigint") return v.toString();
	if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) return `<${v.byteLength} bytes>`;
	if (v instanceof Error) return describe(v);
	if (depth > 4) return "…";
	if (Array.isArray(v)) return v.slice(0, 50).map((x) => plain(x, depth + 1));
	if (typeof v === "object") {
		const o = {};
		for (const [k, x] of Object.entries(v).slice(0, 60)) if (typeof x !== "function") o[k] = plain(x, depth + 1);
		return o;
	}
	return String(v);
}

// The browser and what it supports
export function environment() {
	const n = globalThis.navigator || {};
	const env = {
		userAgent: n.userAgent || "",
		platform: n.userAgentData?.platform || n.platform || "",
		brands: n.userAgentData?.brands?.map((b) => `${b.brand} ${b.version}`) || [],
		mobile: n.userAgentData?.mobile ?? null,
		languages: n.languages ? [...n.languages] : [],
		webSerial: "serial" in n,
		webUsb: "usb" in n,
		online: n.onLine ?? null,
	};
	if (globalThis.screen) env.screen = `${screen.width}x${screen.height}@${globalThis.devicePixelRatio || 1}`;
	if (globalThis.location) env.page = location.pathname + location.hash;
	return env;
}

export function context() {
	try {
		return plain(contextFn());
	} catch (e) {
		return { failed: String(e?.message || e) };
	}
}

// The whole report: what the user wrote, the browser, the tool's state, the errors and the log
export function report(description = "") {
	return {
		format: "rfoundry-bug-report/1",
		tool: info.tool,
		version: info.version,
		created: new Date().toISOString(),
		sessionSeconds: Math.round(since() / 1000),
		description,
		environment: environment(),
		context: context(),
		errors: errors.slice(),
		log: events.slice(),
	};
}

export const lastError = () => errors.at(-1) || null;
// The record of the error handled last, for the message that shows it (report.js reportedLine)
export const currentError = () => current;

// The last n steps and errors, for an automatic error report: what led up to the error (the port chosen, what the
// radio said), one line each, cut to 300 characters. Not the wire log, not the messages shown (they name the user's
// files), no USB serial numbers
export function trail(n = 20) {
	return events.filter((e) => e.kind !== "wire" && !String(e.text).startsWith("shown:")).slice(-n).map((e) => {
		const line = `${(e.t / 1000).toFixed(1)}s ${e.text}${e.data === undefined ? "" : ` ${JSON.stringify(e.data)}`}`
			.replace(/(serial["\s:=]+)(?=[0-9a-z]*\d)[0-9a-z]{6,}/gi, "$1[serial]");
		return line.length > 300 ? `${line.slice(0, 299)}…` : line;	// 300 at most, as the flash log takes them
	});
}

// For the tests
export function reset() {
	events.length = 0;
	errors.length = 0;
	current = null;
	contextFn = () => ({});
	sink = null;
	info = { tool: "", version: "" };
}

// Fields whose numbers are lengths and counts, never a DMR ID: a file's size (a stock file is 6 or 7 digits long) stays
// in a scrubbed report, both as a value (SIZE_KEYS) and in a trail line's JSON ("size":1048576)
export const SIZE_KEYS = new Set(["size", "len", "length", "bytes", "total", "received"]);
const SIZE_FIELD = new RegExp(`"(?:${[...SIZE_KEYS].join("|")})":$`);

// Personal data out of text that leaves the browser without the user reading it first: callsigns, DMR IDs, email
// addresses. Downloaded reports keep it (the user sees and sends them); automatic reports go through this.
export function scrub(text) {
	return String(text)
		.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
		.replace(/\b(?:[A-Z]{1,2}|\d[A-Z]|[A-Z]\d)\d[A-Z]{1,4}\b/g, "[call]")
		.replace(/(?<![\w.x])\d{6,8}(?![\w.])/g, (id, at, all) => (SIZE_FIELD.test(all.slice(Math.max(0, at - 12), at)) ? id : "[id]"));
}

// ── sm00Z: a report the person saves ──
// It tells what went wrong, never whose radio it is or what it listens to: channels, names, IDs, positions, serial
// numbers and file paths are taken out, and the page shows the text before it is saved (report.js).

const secrets = new Set();
// A name that must never stand in a report, such as a picked file's. The editor adds its codeplug's names (names())
export function hide(name) {
	if (name && String(name).trim().length > 2) secrets.add(String(name).trim());
}

const KEEP_NUMBER = new Set([...SIZE_KEYS, "t", "sessionSeconds", "seconds", "sectors", "requests", "total", "same"]);
const SERIAL_KEY = /^(uid|serial\w*|was|mac)$/i, FILE_KEY = /^(name|file|picked|path|vendor_file_name)$/i;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const EXT = "bin|zip|json|csv|txt|img|hex|data|dat|wav|png|sm00z|cps|rdt|apk|exe";
const OWN_FILE = /^(DM32[\w.]*|dm32[\w.-]*|sm00z[\w.-]*|releases|manifest|radios|site|features|flash-boards|c7000-stub)\.\w+$/;

function cleanText(text, words) {
	let s = String(text);
	if (words) s = s.replace(words, "[name]");
	return s
		.replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
		// a page's address: its own part only (js/flasher/app.js:12:3), never the folder or the computer it lies on
		.replace(/\b(?:https?|file|blob|app|sm00z[\w-]*):\/\/[^\s)"']+/gi, (u) => { const p = u.replace(/[?#][^\s:)]*/g, "").split("/"); return p.slice(-2).join("/"); })
		.replace(/\b[A-Za-z]:[\\/][^\n"”)]*/g, "[path]")
		.replace(/(?<![\w.])\/(?:home|Users|storage|sdcard|data|mnt|media|root|tmp|var|private)\/[^\n"”)]*/g, "[path]")
		.replace(new RegExp(`[^\\s"“”/\\\\(,:]+\\.(?:${EXT})\\b`, "gi"), (f) => (OWN_FILE.test(f) ? f : `[file].${f.split(".").pop()}`))
		.replace(/\b(?:[0-9a-f]{2}:){5}[0-9a-f]{2}\b/gi, "[serial]")
		.replace(/\b(?=[0-9a-f]*\d)[0-9a-f]{14,36}\b/gi, "[serial]")
		.replace(/(serial["\s:=]+)(?=[0-9a-z]*\d)[0-9a-z]{6,}/gi, "$1[serial]")
		.replace(/(?<![\w.])-?\d{1,3}\.\d{4,}(?![\w.])/g, "[position]")
		.replace(/\b(?:[A-Z]{1,2}|\d[A-Z]|[A-Z]\d)\d[A-Z]{1,4}\b/g, "[call]")
		.replace(/(?<![\w.])\d{6,8}(?![\w.])/g, "[id]");
}

// A value without personal data. key: the field it stands in
function clean(v, words, key = "") {
	if (typeof v === "string") {
		if (SERIAL_KEY.test(key) && v) return "[serial]";
		if (FILE_KEY.test(key) && new RegExp(`\\.(?:${EXT})$`, "i").test(v) && !OWN_FILE.test(v)) return `[file].${v.split(".").pop()}`;
		return cleanText(v, words);
	}
	if (typeof v === "number") return (Math.abs(v) >= 100000 && Math.abs(v) < 1e8 && !KEEP_NUMBER.has(key)) ? "[id]" : !Number.isInteger(v) && /^(lat|lon|lng|latitude|longitude|alt)/i.test(key) ? "[position]" : v;
	if (Array.isArray(v)) return v.map((x) => clean(x, words, key));
	if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x, words, k)]));
	return v;
}

// The report as the text file that is saved. names: the codeplug's names, taken out wherever they stand
export function reportText(description = "", names = []) {
	const all = [...new Set([...secrets, ...names.map((x) => String(x ?? "").trim())])].filter((x) => x.length > 2).sort((a, b) => b.length - a.length);
	const words = all.length ? new RegExp(all.slice(0, 20000).map((x) => `(?<![\\p{L}\\p{N}])${esc(x)}(?![\\p{L}\\p{N}])`).join("|"), "gu") : null;
	const rep = report();
	const tidy = (v) => clean(v, words), at = (ms) => `${(ms / 1000).toFixed(1)}s`;
	const env = rep.environment;
	const lines = ["sm00Z problem report", "", "WHAT HAPPENED", String(description).trim(), "",
		"PROGRAM", `${rep.tool || "page"}, version ${rep.version || "unknown"}, made ${rep.created.slice(0, 10)}, open for ${rep.sessionSeconds} s`, "",
		"DEVICE", tidy(env.userAgent), `${env.platform}, screen ${env.screen || "unknown"}, page ${tidy(String(env.page || "").split("/").slice(-2).join("/"))}`, "",
		"STATE", JSON.stringify(tidy(rep.context), null, 1), "", `ERRORS (${rep.errors.length})`];
	for (const e of rep.errors) {
		lines.push(`${at(e.t)} ${tidy(e.stage)}: ${tidy(e.name)}: ${tidy(e.message)}${e.code !== undefined ? ` [${tidy(String(e.code))}]` : ""}`);
		if (e.stack) lines.push(...tidy(e.stack).split("\n").slice(1, 9).map((l) => `   ${l.trim()}`));
		for (let c = e.cause; c; c = c.cause) lines.push(`   because of ${tidy(String(c.name))}: ${tidy(String(c.message))}`);
	}
	lines.push("", `STEPS (${rep.log.length})`);
	// a message the page showed often names a channel or a file in the middle of a sentence: only that it was shown
	for (const e of rep.log) lines.push(`${at(e.t)} ${String(e.text).startsWith("shown:") ? "a message was shown" : tidy(e.text)}${e.data === undefined ? "" : ` ${JSON.stringify(tidy(e.data))}`}`);
	return `${lines.join("\n")}\n`;
}
