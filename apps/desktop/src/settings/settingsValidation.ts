import {
  AppSettings,
  CustomBusConfig,
  GainStageConfigState,
  SilenceConfigState,
  SystemSettings,
} from "../types";
import { WRITABLE_DAW_ID_SET } from "./dawCapabilities";

const HEX_6_RE = /^#[0-9A-Fa-f]{6}$/;
const HOST_REGEX =
  /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$|^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

export function parseSafeNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "-" || trimmed === "." || trimmed === "-.") {
    return null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function isValidHexColor(hex: string): boolean {
  return HEX_6_RE.test((hex || "").trim());
}

export function normalizeHexColor(hex: string, fallback = "#60CDFF"): string {
  const trimmed = (hex || "").trim();
  if (HEX_6_RE.test(trimmed)) return trimmed.toUpperCase();
  return fallback;
}

export function validateBpmOverride(raw: string): { valid: boolean; value: number | null; error: string | null } {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { valid: true, value: null, error: null };
  }
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 20 || n > 300) {
    return { valid: false, value: null, error: "BPM must be between 20 and 300." };
  }
  return { valid: true, value: n, error: null };
}

export function validateSilenceConfig(s: SilenceConfigState): Record<string, string> {
  const errs: Record<string, string> = {};
  const bpmCheck = validateBpmOverride(s.bpm_override);
  if (!bpmCheck.valid && bpmCheck.error) errs.bpm_override = bpmCheck.error;

  if (!Number.isFinite(s.threshold_db) || s.threshold_db < -96 || s.threshold_db > -10) {
    errs.threshold_db = "Threshold must be between -96 and -10 dB.";
  }
  if (!Number.isFinite(s.min_silence_sec) || s.min_silence_sec < 0.2 || s.min_silence_sec > 60) {
    errs.min_silence_sec = "Minimum silence must be between 0.2 and 60 s.";
  }
  if (!Number.isFinite(s.align_window_sec) || s.align_window_sec < 0 || s.align_window_sec > 30) {
    errs.align_window_sec = "Align window must be between 0 and 30 s.";
  }
  if (!Number.isFinite(s.fade_in_ms) || s.fade_in_ms < 0 || s.fade_in_ms > 2000) {
    errs.fade_in_ms = "Fade-in must be between 0 and 2000 ms.";
  }
  if (!Number.isFinite(s.fade_out_ms) || s.fade_out_ms < 0 || s.fade_out_ms > 2000) {
    errs.fade_out_ms = "Fade-out must be between 0 and 2000 ms.";
  }
  if (!Number.isFinite(s.pad_pre_sec) || s.pad_pre_sec < 0 || s.pad_pre_sec > 1.0) {
    errs.pad_pre_sec = "Pre-padding must be between 0 and 1.0 s.";
  }
  if (!Number.isFinite(s.pad_post_sec) || s.pad_post_sec < 0 || s.pad_post_sec > 2.0) {
    errs.pad_post_sec = "Post-padding must be between 0 and 2.0 s.";
  }
  return errs;
}

export function validateGainStageConfig(g: GainStageConfigState): Record<string, string> {
  const errs: Record<string, string> = {};
  if (!Number.isFinite(g.target_lufs) || g.target_lufs < -36 || g.target_lufs > -6) {
    errs.target_lufs = "Target LUFS must be between -36 and -6 LUFS.";
  }
  if (!Number.isFinite(g.target_peak_db) || g.target_peak_db < -24 || g.target_peak_db > 0) {
    errs.target_peak_db = "Transient peak target must be between -24 and 0 dBFS.";
  }
  if (!Number.isFinite(g.peak_ceiling_db) || g.peak_ceiling_db < -12 || g.peak_ceiling_db > 0) {
    errs.peak_ceiling_db = "Peak ceiling must be between -12 and 0 dBFS.";
  }
  if (
    Number.isFinite(g.target_peak_db) &&
    Number.isFinite(g.peak_ceiling_db) &&
    g.target_peak_db > g.peak_ceiling_db
  ) {
    errs.peak_ceiling_relation = `Transient peak target (${g.target_peak_db} dBFS) exceeds peak ceiling (${g.peak_ceiling_db} dBFS).`;
  }
  if (![0, 4, 8].includes(g.window_bars)) {
    errs.window_bars = "Measurement window must be 8, 4, or 0 (Full Section).";
  }
  if (!Number.isFinite(g.min_gain_diff_db) || g.min_gain_diff_db < 0 || g.min_gain_diff_db > 12) {
    errs.min_gain_diff_db = "Minimum gain difference must be between 0 and 12 dB.";
  }
  if (
    !Number.isFinite(g.phrase_hold_diff_db) ||
    g.phrase_hold_diff_db < 0 ||
    g.phrase_hold_diff_db > 18
  ) {
    errs.phrase_hold_diff_db = "Phrase hold difference must be between 0 and 18 dB.";
  }
  if (!Number.isFinite(g.fade_ms) || g.fade_ms < 0 || g.fade_ms > 200) {
    errs.fade_ms = "Boundary fade must be between 0 and 200 ms.";
  }
  return errs;
}

export function validateTargetDaws(daws: string[]): string | null {
  if (!Array.isArray(daws) || daws.length === 0) {
    return "Select at least one target DAW for multitrack project creation.";
  }
  const invalid = daws.filter((d) => !WRITABLE_DAW_ID_SET.has(d));
  if (invalid.length > 0) {
    return `Unsupported target DAW(s): ${invalid.join(", ")}`;
  }
  return null;
}

export function validateBusConfigs(buses: CustomBusConfig[]): Record<string, string> {
  const errs: Record<string, string> = {};
  const seenNames = new Set<string>();
  for (const b of buses) {
    const clean = (b.name || "").trim();
    if (!clean) {
      errs[`bus_${b.id}`] = "Bus name cannot be empty.";
      continue;
    }
    const low = clean.toLowerCase();
    if (seenNames.has(low)) {
      errs[`bus_${b.id}`] = `Duplicate Bus name "${clean}".`;
    } else {
      seenNames.add(low);
    }
    if (!isValidHexColor(b.hex_color)) {
      errs[`bus_hex_${b.id}`] = `Invalid HEX color "${b.hex_color}" (expected #RRGGBB).`;
    }
  }
  const fx = buses.find((b) => b.id === "FX BUS");
  if (fx && fx.enabled === false) {
    errs["bus_FX BUS"] = "FX BUS is the fallback destination and must stay enabled.";
  }
  return errs;
}

export function validateProxy(net: SystemSettings["network"]): string | null {
  if (net.proxyMode !== "custom") return null;
  const host = (net.customProxy.host || "").trim();
  const port = Number(net.customProxy.port);
  if (!host || !HOST_REGEX.test(host)) {
    return "Invalid proxy Host / IP address (e.g. 127.0.0.1 or proxy.domain.com).";
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return "Proxy port must be between 1 and 65535.";
  }
  if (net.customProxy.auth && !net.customProxy.username.trim()) {
    return "Username is required when proxy authentication is enabled.";
  }
  return null;
}

export interface SettingsValidationReport {
  valid: boolean;
  byCategory: Partial<Record<string, Record<string, string>>>;
  allErrors: string[];
}

export function validateAppSettings(settings: AppSettings): SettingsValidationReport {
  const byCategory: Partial<Record<string, Record<string, string>>> = {};
  const allErrors: string[] = [];

  const dawErr = validateTargetDaws(settings.mtTargetDaws);
  if (dawErr) {
    byCategory.dawExport = { mtTargetDaws: dawErr };
    allErrors.push(dawErr);
  }

  const busErrs = validateBusConfigs(settings.busConfigs || []);
  if (Object.keys(busErrs).length > 0) {
    byCategory.buses = busErrs;
    allErrors.push(...Object.values(busErrs));
  }

  const silErrs = validateSilenceConfig(settings.silence);
  if (silErrs.bpm_override) {
    byCategory.tempo = { bpm_override: silErrs.bpm_override };
    allErrors.push(silErrs.bpm_override);
    delete silErrs.bpm_override;
  }
  if (Object.keys(silErrs).length > 0) {
    byCategory.silence = silErrs;
    allErrors.push(...Object.values(silErrs));
  }

  const gsErrs = validateGainStageConfig(settings.gainstage);
  if (Object.keys(gsErrs).length > 0) {
    byCategory.gainstage = gsErrs;
    allErrors.push(...Object.values(gsErrs));
  }

  const proxyErr = validateProxy(settings.system.network);
  if (proxyErr) {
    byCategory.networkUpdates = { proxy: proxyErr };
    allErrors.push(proxyErr);
  }

  return {
    valid: allErrors.length === 0,
    byCategory,
    allErrors,
  };
}
