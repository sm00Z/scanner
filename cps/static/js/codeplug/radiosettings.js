// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// Scanner fork (codeplug-settings.md, key 0x8101): the radio's own settings, set from the editor. Each is an item of a
// code and a 16-bit signed value in the units the radio's Settings menu shows. The radio takes the record when it
// changes from the one it last saw, so a setting changed on the radio stays until a codeplug with another value is
// written. In the model: general.radioSettings, { code: value } for the ones set (absent: the radio keeps its own).

export const RADIO_SETTINGS_KEY = 0x8101;

const onOff = [[1, "On"], [0, "Off"]];
// The sounds of the alerts (alertsounds.js)
const alertSounds = [[0, "Standard"], [1, "Off"], [2, "Chime"], [3, "Warble"], [4, "Double ring"], [5, "Three beeps"], [6, "Long tone"], [7, "Urgent"],
	[8, "My sound 1"], [9, "My sound 2"], [10, "My sound 3"]];
const accents = [[0, "Default"], [1, "Red"], [2, "Orange"], [3, "Yellow"], [4, "Teal"], [5, "Light blue"], [6, "Purple"], [7, "Pink"]];
// An alert's screen on the radio: how long, and its color
const alertShow = [[0, "Until closed"], [2, "15 s"], [3, "30 s"], [4, "1 min"], [5, "2 min"], [6, "5 min"], [7, "10 min"], [1, "Off"]];
const alertColors = ["Default", "Red", "Orange", "Yellow", "Green", "Teal", "Blue", "Purple", "Pink", "White", "Black"].map((x, i) => [i, x]);
// group, code, label, options ([value, label, the feature this choice needs]) or a number range { min, max, step, unit }, help; tx: matters only
// on a radio that transmits; feature: the firmware feature it needs (its build's feature list); wide: a value of 32 bits,
// in this code (its high half) and the next (its low half), typed in as "mhz" or "degrees". The list is checked against
// the firmware's own menus by tools/check_radio_settings.mjs
export const RADIO_SETTINGS = [
	{ group: "Sound", code: 1, label: "Key tones", options: onOff },
	{ group: "Sound", code: 18, label: "Key sound", options: [[1, "Click"], [0, "Soft beep"], [2, "Beep"]], feature: "KEY_SOUND",
		help: "What a key press sounds like. Key tones turns it off." },
	{ group: "Sound", code: 19, label: "Key pitch", options: [[1, "Low"], [0, "Medium"], [2, "High"]], feature: "KEY_SOUND" },
	{ group: "Sound", code: 35, label: "Key volume", range: { min: 0, max: 10, step: 1 }, feature: "KEY_SOUND",
		help: "How loud key presses are, apart from the other tones. The volume knob changes it too." },
	{ group: "Sound", code: 36, label: "Keys in calls", options: onOff, feature: "KEY_QUIET",
		help: "Off: key presses are silent while you hear a call or a recording." },
	{ group: "Sound", code: 10, label: "Tone volume", range: { min: 0, max: 10, step: 1 } },
	{ group: "Sound", code: 3, label: "Scan stop tone", options: onOff },
	{ group: "Sound", code: 6, label: "Message / alert tones", options: onOff },
	{ group: "Sound", code: 9, label: "Digital RX level", feature: "DIGITAL_RX_TRIM", options: [[0, "Normal"],
		[127, "Auto up", "DIGITAL_RX_AUTO"], [126, "Auto level", "DIGITAL_RX_AUTO"], [12, "+12 dB", "DIGITAL_RX_AUTO|TOLD"], [6, "+6 dB", "DIGITAL_RX_AUTO|TOLD"],
		[-6, "-6 dB"], [-12, "-12 dB"], [-18, "-18 dB"]],
		help: "How loud decoded digital voice (DMR, P25, NXDN, M17, D-STAR, System Fusion) is. Auto up raises quiet talkers. Auto level also lowers loud ones." },
	{ group: "Sound", code: 11, label: "Quiet until paged", options: onOff, feature: "FIRE_TONES",
		help: "On: channels set to it stay silent until one of their departments is paged. Off: every channel is heard." },
	{ group: "Sound", code: 38, label: "Learn pager tones", options: onOff, feature: "TONE_LEARN",
		help: "On: pager tones heard on FM and P25 channels, and touch tones in DMR and NXDN calls, are kept, for you to name in Tools > Learned tones on the radio or on the Fire Tones tab here. Off at first." },
	{ group: "Sound", code: 2, label: "Talk permit tone", options: onOff, tx: true },
	{ group: "Sound", code: 8, label: "Talk permit sound", options: [[0, "Default"], [1, "Chirp"], [2, "Three beeps"]], tx: true },

	{ group: "Display", code: 20, label: "Brightness", range: { min: 10, max: 100, step: 10, unit: "%" } },
	{ group: "Display", code: 21, label: "Backlight Dim/Off", options: [[5, "5 s / 20 s"], [10, "10 s / 40 s"], [30, "30 s / 2 min"],
		[60, "1 min / 4 min"], [120, "2 min / 8 min"], [-10, "10 s / dim only"], [-30, "30 s / dim only"], [-60, "1 min / dim only"],
		[-120, "2 min / dim only"], [0, "Never"]] },
	{ group: "Display", code: 22, label: "Theme", options: [[0, "Dark"], [1, "Light"], [2, "High contrast"], [3, "Red on black", "THEME_RED"]], help: "Mode, when it is set too, decides between dark and light." },
	{ group: "Display", code: 23, label: "Highlight color", options: accents },
	{ group: "Display", code: 24, label: "Filled status bar", options: onOff },
	{ group: "Display", code: 30, label: "Home text color", options: accents },
	{ group: "Display", code: 25, label: "Large text", options: onOff },
	{ group: "Display", code: 26, label: "Hint row", options: onOff },
	{ group: "Display", code: 27, label: "Talkgroup name first", feature: "DMR", options: onOff, help: "Home's talk line shows the talkgroup's name before its number." },
	{ group: "Display", code: 29, label: "Zone name on Home", options: onOff },
	{ group: "Display", code: 32, label: "Scan channel number", feature: "SCAN", options: onOff },
	{ group: "Display", code: 31, label: "Hide second watch pane", options: onOff, feature: "DUAL_WATCH" },
	{ group: "Display", code: 34, label: "Units", options: [[0, "Metric"], [1, "Imperial"]], feature: "UNITS", help: "How distances, speeds and altitudes show." },
	{ group: "Display", code: 28, label: "Status LEDs", options: [[0, "Default"], [1, "Amber while scanning", "SCAN"], [2, "Off"]] },

	{ group: "Display", code: 33, label: "Language", options: [[0x656E, "English"], [0x6573, "Espa\u00F1ol"]] },

	// in the order of the radio's Settings > Alerts
	{ group: "Alerts", code: 39, label: "Show pages", options: alertShow, feature: "ALERT_SCREENS+FIRE_TONES",
		help: "How long a department\u2019s page fills the screen: until you press OK or Back, or for a time. Off: it only sounds and is listed." },
	{ group: "Alerts", code: 12, label: "Page sound", options: alertSounds, feature: "ALERTS+FIRE_TONES", help: "What the page of a department on a channel\u2019s list sounds like." },
	{ group: "Alerts", code: 59, label: "Page color", options: alertColors, feature: "ALERT_SCREENS+FIRE_TONES",
		help: "The color of that screen. Default: red." },
	{ group: "Alerts", code: 63, label: "Show emergencies", options: alertShow, feature: "ALERT_SCREENS+DMR_EMERGENCY",
		help: "How long an emergency fills the screen: until you press OK or Back, or for a time. Off: it only sounds and is listed." },
	{ group: "Alerts", code: 4, label: "Emergency tone", options: onOff },
	{ group: "Alerts", code: 13, label: "Emergency sound", options: alertSounds, feature: "ALERTS", help: "Heard when Emergency tone is on." },
	{ group: "Alerts", code: 64, label: "Emergency color", options: alertColors, feature: "ALERT_SCREENS+DMR_EMERGENCY",
		help: "The color of that screen. Default: the display style\u2019s own." },
	{ group: "Alerts", code: 15, label: "List all emergencies", options: onOff, feature: "ALERTS",
		help: "On: P25 emergencies on talkgroups you don\u2019t follow are listed in Alerts too, without a sound." },
	{ group: "Alerts", code: 16, label: "Weather alerts", options: [[0, "Watches and warnings"], [1, "All"], [2, "Warnings only"], [3, "Off"]], feature: "WEATHER",
		help: "Which alerts sound and show while the radio is on a NOAA weather channel. The others are listed in Alerts." },
	{ group: "Alerts", code: 17, label: "Quiet weather channel", options: onOff, feature: "WEATHER",
		help: "On: a NOAA weather channel stays silent until an alert for your places, then you hear it to its end. Monitor opens the speaker at any time." },
	{ group: "Alerts", code: 65, label: "Show weather", options: alertShow, feature: "ALERT_SCREENS+WEATHER",
		help: "How long a weather alert fills the screen: until you press OK or Back, or for a time. Off: it only sounds and is listed." },
	{ group: "Alerts", code: 14, label: "Weather sound", options: alertSounds, feature: "WEATHER", help: "What a weather alert sounds like." },
	{ group: "Alerts", code: 66, label: "Weather color", options: alertColors, feature: "ALERT_SCREENS+WEATHER",
		help: "The color of that screen. Default: orange." },
	{ group: "Alerts", code: 67, label: "Show my pagers", options: alertShow, feature: "ALERT_SCREENS+PAGERS",
		help: "How long a message for one of your pagers fills the screen while Tools > Pagers is open on the radio. Off: it only sounds, and shows in the list there." },
	{ group: "Alerts", code: 37, label: "Pager sound", options: alertSounds, feature: "PAGER_SOUND",
		help: "Heard when a message for one of your pagers comes in while Tools > Pagers is open on the radio." },
	{ group: "Alerts", code: 68, label: "Pager color", options: alertColors, feature: "ALERT_SCREENS+PAGERS",
		help: "The color of that screen. Default: blue." },
	{ group: "Alerts", code: 69, label: "Repeat sound", options: [[0, "Off"], [1, "30 s"], [2, "1 min"], [3, "5 min"]], feature: "ALERT_SCREENS",
		help: "An alert still on the screen sounds again this often, until you close it. Not during a call you hear." },
	{ group: "Alerts", code: 100, label: "Pass reminder", options: onOff, feature: "SATELLITES",
		help: "Tells you before a satellite of the Satellites page comes over. The radio stays on its channel. Off at first." },
	{ group: "Alerts", code: 101, label: "Before the pass", options: [1, 2, 3, 5, 10, 15, 20, 30].map((n) => [n, `${n} min`]), feature: "SATELLITES", help: "How early the reminder comes. 5 minutes at first." },
	{ group: "Alerts", code: 102, label: "Passes above", options: [[0, "All"], ...[10, 20, 30, 40, 50, 60, 70].map((n) => [n, `${n}\u00b0`])], feature: "SATELLITES",
		help: "How high over the horizon a pass has to come to be told. Higher passes are heard better. 20\u00b0 at first." },
	{ group: "Alerts", code: 103, label: "Show passes", options: alertShow, feature: "SATELLITES", help: "How long the reminder stays on the screen." },
	{ group: "Alerts", code: 105, label: "Pass sound", options: alertSounds, feature: "ALERTS+SATELLITES", help: "What the reminder sounds like. It waits for a call to end." },
	{ group: "Alerts", code: 104, label: "Pass color", options: alertColors, feature: "SATELLITES", help: "The color of that screen. Default: blue." },

	{ group: "Listening", code: 40, label: "Default squelch", range: { min: 0, max: 9, step: 1 } },
	{ group: "Listening", code: 43, label: "Monitor by default", options: onOff, help: "Digital channels play every talkgroup, NAC and color code heard, not only their own." },
	// (a radio without recordings keeps the last DMR voice instead: the same code, another meaning)
	{ group: "Listening", code: 48, text: "48_replay", label: "Keep the last DMR call", options: onOff, feature: "DMR_REPLAY", help: "Keeps the last DMR call until the radio is off, to hear it again." },
	{ group: "Listening", code: 48, label: "Record calls", options: [[0, "All"], [1, "Priority only"], [3, "Manual"], [2, "Off"]], feature: "CALL_RECORD",
		help: "Manual records the talkgroups chosen on the What to record page, and emergencies." },
	{ group: "Listening", code: 49, label: "Space for FM/AM", range: { min: 0, max: 100, step: 5, unit: "%" }, feature: "FM_RECORD",
		help: "Experimental. The part of the recordings\u2019 space for the FM and AM channels chosen on the What to record page. 0% records none." },
	{ group: "Listening", code: 70, label: "Wait for reply", options: [[0, "Off"], [1, "1 s"], [3, "2.5 s"]], feature: "REPLY_WAIT",
		help: "For P25 trunked channels with their own talk groups: how long the radio stays on a call\u2019s channel for the reply. Off: back at once, so other new calls are missed least. A reply that comes later is still heard, but may lose its start. Channels that follow every talk group don\u2019t use it." },
	{ group: "Listening", code: 44, label: "Show talker alias", options: onOff },
	{ group: "Listening", code: 41, label: "VFO step", options: [[0, "Auto"], [250, "2.5 kHz"], [500, "5 kHz"], [625, "6.25 kHz"], [833, "8.33 kHz"],
		[1000, "10 kHz"], [1250, "12.5 kHz"], [2000, "20 kHz"], [2500, "25 kHz"], [5000, "50 kHz"], [10000, "100 kHz"]] },
	{ group: "Listening", code: 42, label: "FM broadcast step", feature: "BCAST_FM", options: [[200, "200 kHz"], [100, "100 kHz"]] },
	{ group: "Listening", code: 45, label: "Dual watch delay", options: [[500, "0.5 s"], [1000, "1 s"], [1500, "1.5 s"], [2000, "2 s"], [3000, "3 s"], [5000, "5 s"]], feature: "DUAL_WATCH" },
	{ group: "Listening", code: 90, label: "RX past bands", feature: "RX_EXT", options: onOff, help: "Also tunes 16 to 65, 174 to 400, 480 to 628, 761 to 824 and 849 to 869 MHz. The radio isn't made for these bands, so reception may be weak. Off at first. Experimental." },
	{ group: "Listening", code: 95, label: "Weak UHF boost", options: onOff, feature: "WEAK_UHF",
		help: "More gain for weak signals from 600 to 900 MHz. Only radios with the newer receiver use it; the others always have it from 761 MHz up. Experimental." },
	{ group: "Listening", code: 94, label: "APRS region", options: [[0, "North America (144.39)"], [1, "Europe (144.80)"], [2, "Australia (145.175)"], [3, "New Zealand (144.575)"], [4, "Japan (144.66)"], [5, "China (144.64)"], [7, "Brazil (145.57)"]],
		help: "The frequency APRS is heard on." },
	{ group: "Listening", code: 96, label: "APRS frequency of your own", feature: "APRS_OWN", wide: "mhz", help: "MHz, in place of the region\u2019s: 145.825. 0: the region\u2019s." },
	{ group: "Listening", code: 98, label: "Mute APRS sound", feature: "APRS_OWN", options: onOff, help: "The speaker stays silent on the APRS frequency; packets are still read. The Monitor key plays it." },
	{ group: "Listening", code: 91, label: "DMR roaming: look for sites", feature: "DMR_ROAMING", options: [[1, "Synced"], [2, "Per site"], [0, "Off"]],
		help: "For DMR repeaters in a roaming zone. P25 systems find their sites by themselves." },
	{ group: "Listening", code: 92, label: "DMR roaming: beacon every", feature: "DMR_ROAMING", options: [[0, "None"], [10, "10 s"], [15, "15 s"], [20, "20 s"], [30, "30 s"], [60, "60 s"], [120, "2 min"], [300, "5 min"], [600, "10 min"]],
		help: "Must match the repeaters." },
	{ group: "Listening", code: 93, label: "DMR roaming: beacon length", feature: "DMR_ROAMING", options: [1, 2, 3, 4, 5, 6, 8, 10].map((n) => [n, `${n} s`]), help: "Must match the repeaters." },
	{ group: "Listening", code: 99, label: "Debugging log", options: onOff, feature: "TRACE_LOG",
		help: "Keeps what a P25 trunked system announces and what the radio does with it, to look into a call missed or late. No sound is in it. Get it on the Recordings tab." },
	{ group: "Listening", code: 46, label: "Reply window", range: { min: 0, max: 30, step: 1, unit: " s" }, feature: "DMR",
		help: "After a DMR call on a talkgroup other than the channel's own, the radio stays with that group this long. Dual watch and DMR roaming wait meanwhile. 0: not at all. Normally 10 s." },
	{ group: "Listening", code: 47, label: "TX timeout", options: [[0, "Off"], [30, "30 s"], [60, "1 min"], [120, "2 min"], [180, "3 min"], [300, "5 min"], [600, "10 min"]], tx: true },

	{ group: "Scanning", code: 50, label: "Empty-channel dwell", options: [[25, "25 ms"], [50, "50 ms"], [75, "75 ms"], [100, "100 ms"], [150, "150 ms"], [250, "250 ms"], [500, "500 ms"]],
		help: "How long a zone scan stays on a quiet channel." },
	{ group: "Scanning", code: 51, label: "Resume after call", options: [[0, "0 s"], [500, "0.5 s"], [1000, "1 s"], [2000, "2 s"], [3000, "3 s"], [5000, "5 s"], [10000, "10 s"]] },
	{ group: "Scanning", code: 56, label: "P25 trunked in scan", options: onOff, feature: "SCAN_P25T",
		help: "A zone scan also visits P25 trunked channels, about 1.5 s each on their control channel. The round takes longer." },
	{ group: "Scanning", code: 57, label: "Frequency scan", options: [[0, "Fast"], [1, "Thorough"]], feature: "SCAN_THOROUGH",
		help: "For a scan over frequencies. Thorough is slower and misses fewer weak signals." },
	{ group: "Scanning", code: 58, label: "Monitor finds DMR systems", options: onOff, feature: "MONITOR_DMR",
		help: "Monitor Scan also stops on the control channel of a DMR system." },

	{ group: "Scanning", code: 52, label: "VFO scan from", wide: "mhz", help: "MHz. A VFO scan stays between these two frequencies when both are in the VFO\u2019s band. 0: the whole band." },
	{ group: "Scanning", code: 54, label: "VFO scan to", wide: "mhz", help: "MHz. 0: the whole band." },

	{ group: "Power", code: 60, label: "Battery saver", options: onOff },
	{ group: "Power", code: 61, label: "Auto power off", options: [[0, "Off"], [30, "30 min"], [60, "1 h"], [120, "2 h"]] },
	{ group: "Power", code: 62, label: "Low battery warning", range: { min: 5, max: 30, step: 5, unit: "%" } },

	{ group: "Keys", code: 72, label: "Long press time", range: { min: 400, max: 1200, step: 100, unit: " ms" }, help: "How long a key is held for its Hold function." },
	{ group: "Keys", code: 73, label: "Key repeat", range: { min: 60, max: 300, step: 20, unit: " ms" }, help: "How fast Up and Down step while held." },

	{ group: "Location", code: 80, label: "GPS", options: onOff },
	{ group: "Location", code: 82, label: "Position source", feature: "GPS|APRS|DMR_GPS", options: [[0, "Auto"], [1, "GPS"], [2, "Computer", "APRS"], [3, "Fixed"]],
		help: "Fixed uses the latitude and longitude below." },
	{ group: "Location", code: 83, label: "Fixed latitude", wide: "degrees", max: 90, help: "Degrees, north positive: 39.7392" },
	{ group: "Location", code: 85, label: "Fixed longitude", wide: "degrees", max: 180, help: "Degrees, west negative: -104.9903" },
	{ group: "Location", code: 81, label: "Position format", options: [[0, "Degrees"], [1, "Deg min sec"], [2, "Grid"], [3, "UTM", "GPS_UTM"], [4, "MGRS", "GPS_MGRS"]] },
];

// The page's key for an option's label (sm00z/texts/en.json holds the English; tools/check_radio_settings.mjs compares);
// null for a number with its unit, a language's own name and a grid's, which stay as they are
export const optionKey = (label) => (/^[-+]?[\d.]+ (s|min|h|ms|dB|kHz)( \/ \d+ (s|min))?$|^(GPS|UTM|MGRS|English|Espa\u00F1ol|Italiano|Fran\u00E7ais)$/.test(label) ? null
	: `editor.rset.opt.${label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "")}`);

const byCode = new Map(RADIO_SETTINGS.map((s) => [s.code, s]));

// A 32-bit setting's halves in the model's map, each signed as every item is; null when it isn't set
export const wideOf = (map, code) => (map?.[code] == null || map[code + 1] == null ? null : (map[code] << 16) | (map[code + 1] & 0xFFFF));
export const wideParts = (code, v) => ({ [code]: v >> 16, [code + 1]: (v << 16) >> 16 });
const WIDE_SCALE = { mhz: 1e6, degrees: 1e7 };
export const wideText = (s, v) => (v == null ? "" : String(v / WIDE_SCALE[s.wide]));
// What was typed: { value } (null when empty) or { error }
export function wideParse(s, text) {
	const typed = text.trim().replace(",", ".");
	if (typed === "") return { value: null };
	const n = /^[-+]?\d+(\.\d*)?$/.test(typed) ? Number(typed) : NaN;
	if (Number.isNaN(n)) return { error: "number" };
	if (s.wide === "mhz") return n === 0 || (n >= 18 && n <= 1000) ? { value: Math.round(n * 1e6) } : { error: "mhz" };
	return Math.abs(n) <= s.max ? { value: Math.round(n * 1e7) } : { error: "range" };
}

export function decodeRadioSettings(v) {
	const out = {};
	if (!v) return out;
	for (let o = 0; o + 3 <= v.length; o += 3) {
		const code = v[o];
		let value = v[o + 1] | (v[o + 2] << 8);
		if (value & 0x8000) value -= 0x10000;
		if (code === 70 && value === 2) value = 0;	// an older test build's Off (radio_p25.h RADIO_P25_REPLY_OLD_OFF)
		out[code] = value;
	}
	return out;
}

// The record's bytes, null when nothing is set. Codes the editor doesn't know (a newer one's) are kept
export function radioSettingsBytes(map) {
	const items = Object.entries(map ?? {}).filter(([, v]) => v != null && Number.isInteger(v)).map(([c, v]) => [Number(c), v]).sort((a, b) => a[0] - b[0]);
	if (!items.length) return null;
	const out = new Uint8Array(3 * items.length);
	items.forEach(([c, v], i) => {
		out[3 * i] = c & 0xFF;
		out[3 * i + 1] = v & 0xFF;
		out[3 * i + 2] = (v >> 8) & 0xFF;
	});
	return out;
}

export const radioSettingOf = (code) => byCode.get(code) ?? null;

// Scanner fork (codeplug-settings.md, key 0x8102): the P25 trunking priority timings, 3 x u16 little endian ms: the
// hold window, the look-back interval (0xFFFF: never), the look length; 0 a default. In the model:
// general.prioTiming, { windowMs, checkMs, lookMs } or null (absent: the radio's defaults)
export const PRIO_TIMING_KEY = 0x8102;
export function decodePrioTiming(b) {
	if (!b || b.length < 6) return null;
	const u = (o) => b[o] | (b[o + 1] << 8);
	return { windowMs: u(0), checkMs: u(2), lookMs: u(4) };
}
export function prioTimingBytes(t) {
	if (!t || !(t.windowMs || t.checkMs || t.lookMs)) return null;
	const out = new Uint8Array(6);
	[t.windowMs, t.checkMs, t.lookMs].forEach((v, i) => { const x = Math.max(0, Math.min(0xFFFF, v | 0)); out[2 * i] = x & 0xFF; out[2 * i + 1] = x >> 8; });
	return out;
}

// sm00Z (codeplug-settings.md, key 0x8103): the P25 sites: byte 0 whether the radio remembers the ones it heard, byte 1
// zone following (0 off, 1 once after power-on, 2 always), byte 2 how long without a site of its area before the zone
// changes, in steps of 30 s (0: 3 minutes). In the model: general.p25Sites, { remember, follow, wait } or null
// (absent: the radio's defaults, 1 and 2). Bytes past these are kept
export const P25_SITES_KEY = 0x8103;
export function decodeP25Sites(b) {
	if (!b || !b.length) return null;
	return { remember: b[0] ? 1 : 0, follow: b.length > 1 && b[1] <= 2 ? b[1] : 2, wait: b.length > 2 && b[2] <= 120 ? b[2] : 0 };
}
export function p25SitesBytes(v, prev = null) {
	if (!v) return null;
	const out = new Uint8Array(Math.max(v.wait ? 3 : 2, prev?.length ?? 0));
	if (prev) out.set(prev);
	if (out.length > 2) out[2] = v.wait ?? 0;
	out[0] = v.remember ? 1 : 0;
	out[1] = v.follow;
	return out;
}
