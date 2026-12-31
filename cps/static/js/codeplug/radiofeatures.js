// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z: what a radio's firmware has. VERSION's features= names most switches; lacks= is a number with a bit for each of the
// others that its owner left out (firmware core/hostlink/build_info.c, in this order: append only, never renumber). A radio
// without lacks= is a firmware as published, which has them. tools/check_left_out.mjs compares the order.
export const LACKS = [
	"DIGITAL_RX_TRIM", "W2_AUDIO", "P25_ALIAS", "P25_GPS", "P25_SITES", "P25_ZONE_FOLLOW", "P25_PHASE2",
	"DMR_TMS", "DMR_EMERGENCY", "TONE_SCAN", "VFO_AUTO", "RSSI_GRAPH", "DMR_REPLAY", "MDC1200",
	"RX_EXT", "GPS_SKY", "GPS_UTM", "LANG_ES", "FONT_AA", "FONT_BIG", "FONT_XL",
	"W2_STYLES", "STARTUP_PIN", "KEY_ASSIGN", "CHANNEL_EDIT", "ZONE_EDIT", "CONTACT_EDIT",
];
const list = (f) => (Array.isArray(f) ? f : String(f ?? "").split(/[,\s]+/)).filter(Boolean);

// features= and lacks= as one list, comma separated; "" stays "" (a radio that tells nothing). TOLD: this radio says what it lacks
export function fullFeatures(features, lacks) {
	const have = list(features);
	if (!have.length) return "";
	const bits = /^[0-9a-f]{1,8}$/i.test(lacks ?? "") ? parseInt(lacks, 16) : null;
	return [...new Set([...have, ...LACKS.filter((f, i) => !((bits ?? 0) >>> i & 1)), ...(bits == null ? [] : ["TOLD"])])]
		.filter((f) => bits == null || !(LACKS.includes(f) && bits >>> LACKS.indexOf(f) & 1)).join(",");
}

// Whether features (null: no radio, everything) meet a condition: "A", "A+B" both, "A|B" either ("A|B+C": A or B, and C)
export const runs = (features, needs) => {
	if (!needs || features == null) return true;
	const have = list(features);
	return needs.split("+").every((p) => p.split("|").some((f) => have.includes(f)));
};
