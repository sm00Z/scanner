// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z (firmware: docs/spec/weather-alerts.md, key 0x8106): the places whose weather alerts are wanted, none: all. In the
// model: general.weatherPlaces, a list of { code: PSSCCC as a number, name }, or null
import { COUNTIES } from "./counties.js?v=fd8147df83";

export const WEATHER_PLACES_KEY = 0x8106;
export const WEATHER_PLACES_MAX = 10, WEATHER_NAME_MAX = 16;
const BYTES = 4 + WEATHER_NAME_MAX;

// What the radio's font and field take
export const placeName = (s) => String(s ?? "").normalize("NFD").replace(/[^\x20-\x7E]/g, "").trim().slice(0, WEATHER_NAME_MAX).trim();
export const placeCode = (s) => (/^\d{6}$/.test(String(s).trim()) ? Number(s) : null);
export const codeText = (n) => String(n).padStart(6, "0");

export const states = COUNTIES.map(([letters, number]) => ({ letters, number }));
export const countiesOf = (number) => (COUNTIES.find((s) => s[1] === number)?.[2] ?? "").split("|").filter(Boolean).map((c) => ({ number: c.slice(0, 3), name: c.slice(3) }));

// The name a place gets when it is chosen: the county and its state, the county alone when both are too long
export function suggestedName(state, county) {
	if (county === "000") return state;
	const n = countiesOf(COUNTIES.find((s) => s[0] === state)?.[1]).find((c) => c.number === county)?.name ?? "";
	return placeName(n.length + 4 <= WEATHER_NAME_MAX ? `${n}, ${state}` : n);
}

export function decodeWeatherPlaces(b) {
	const out = [];
	for (let o = 0; b && o + BYTES <= b.length && out.length < WEATHER_PLACES_MAX; o += BYTES) {
		const code = b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24);
		if (code < 0 || code > 999999) continue;
		let name = "";
		for (let i = 4; i < BYTES && b[o + i]; i++) name += String.fromCharCode(b[o + i]);
		out.push({ code, name });
	}
	return out.length ? out : null;
}

export function weatherPlacesBytes(places) {
	const list = (places ?? []).slice(0, WEATHER_PLACES_MAX);
	if (!list.length) return null;
	const out = new Uint8Array(list.length * BYTES);
	list.forEach((p, i) => {
		const o = i * BYTES;
		for (let k = 0; k < 4; k++) out[o + k] = (p.code >> (8 * k)) & 0xFF;
		[...placeName(p.name)].forEach((c, k) => (out[o + 4 + k] = c.charCodeAt(0)));
	});
	return out;
}
