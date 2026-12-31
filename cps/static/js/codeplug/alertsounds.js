// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 The sm00Z Authors
// sm00Z (firmware: docs/spec/alerts.md 3, key 0x8105): the sounds of the alerts. The built-in ones, as the radio plays them
// (core/radio/alert_sound.c), and three of the owner's own. In the model: general.alertSounds, three lists of steps
// [hz, ms] (hz 0: a pause), or null when none is made

export const ALERT_SOUNDS_KEY = 0x8105;
export const OWN_SOUNDS = 3, OWN_STEPS = 10, OWN_HZ_MIN = 200, OWN_HZ_MAX = 3400, OWN_MS_MIN = 10, OWN_MS_MAX = 2550, OWN_TOTAL_MS = 5000;
const OWN_BYTES = 1 + 3 * OWN_STEPS;

// The sounds' numbers, as the settings 12 to 14 and 37 keep them
export const SOUND = { standard: 0, off: 1, chime: 2, warble: 3, ring: 4, beeps: 5, long: 6, urgent: 7, own: 8 };
export const BUILT_IN = {
	2: [[880, 120], [0, 40], [1175, 120], [0, 40], [1568, 120]],
	3: [[1500, 160], [900, 160], [1500, 160], [900, 160], [1500, 160], [900, 160]],
	4: [[1600, 130], [0, 80], [1600, 130], [0, 350], [1600, 130], [0, 80], [1600, 130]],
	5: [[1000, 100], [0, 100], [1000, 100], [0, 100], [1000, 100]],
	6: [[1050, 1500]],
	7: [[2000, 80], [0, 40], [2000, 80], [0, 40], [2000, 80], [0, 160], [2000, 80], [0, 40], [2000, 80]],
};
const STANDARD = { 12: SOUND.chime, 13: SOUND.warble, 14: SOUND.long, 37: SOUND.beeps };	// each kind's (by its setting)

export const hasTone = (steps) => (steps ?? []).some(([hz, ms]) => hz && ms);
export const totalMs = (steps) => (steps ?? []).reduce((n, [, ms]) => n + ms, 0);

// What the radio plays for a setting's value: an own sound not made is the standard one
export function soundSteps(code, value, own) {
	if (value === SOUND.off) return [];
	const mine = value >= SOUND.own ? own?.[value - SOUND.own] : null;
	return hasTone(mine) ? mine : BUILT_IN[value] ?? BUILT_IN[STANDARD[code]] ?? BUILT_IN[SOUND.chime];
}

export function decodeAlertSounds(b) {
	if (!b || !b.length) return null;
	const out = [];
	for (let s = 0; s < OWN_SOUNDS; s++) {
		const at = s * OWN_BYTES, steps = [];
		const n = b.length >= at + OWN_BYTES && b[at] <= OWN_STEPS ? b[at] : 0;
		for (let i = 0; i < n; i++) {
			const o = at + 1 + 3 * i;
			steps.push([b[o] | (b[o + 1] << 8), 10 * b[o + 2]]);
		}
		out.push(steps);
	}
	return out.some((x) => x.length) ? out : null;
}

export function alertSoundsBytes(sounds) {
	if (!(sounds ?? []).some((x) => hasTone(x))) return null;
	const out = new Uint8Array(OWN_SOUNDS * OWN_BYTES);
	sounds.slice(0, OWN_SOUNDS).forEach((steps, s) => {
		if (!hasTone(steps)) return;
		const at = s * OWN_BYTES;
		out[at] = Math.min(steps.length, OWN_STEPS);
		steps.slice(0, OWN_STEPS).forEach(([hz, ms], i) => out.set([hz & 0xFF, hz >> 8, Math.round(ms / 10)], at + 1 + 3 * i));
	});
	return out;
}

let ctx = null, playing = null;
export function playSteps(steps) {
	playing?.stop();
	playing = null;
	if (!hasTone(steps)) return;
	ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
	ctx.resume?.();
	const osc = ctx.createOscillator(), gain = ctx.createGain();
	let at = ctx.currentTime + 0.05;
	gain.gain.value = 0;
	for (const [hz, ms] of steps) {
		if (hz) osc.frequency.setValueAtTime(hz, at);
		gain.gain.setValueAtTime(hz ? 0.25 : 0, at);
		at += ms / 1000;
	}
	gain.gain.setValueAtTime(0, at);
	osc.connect(gain).connect(ctx.destination);
	osc.start();
	osc.stop(at + 0.05);
	playing = osc;
}
