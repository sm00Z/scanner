// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The sm00Z Authors
// The sm00Z Android app's Radio page: the codeplug, the firmware, and apart from them recovery and the full backup.
import { inApp } from "../flasher/phoneapp.js?v=fe2058ac57";
import { lastBackup, firmware } from "./jobs.js?v=5ecbe8ef87";
import { shell } from "./shell.js?v=93d54ecfee";

shell("radio", "app.nav.radio");
if (inApp) {
	firmware(document.getElementById("firmware"));
	lastBackup(document.getElementById("last"));
}
