import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { AppSettings, SaveStatus, SettingsCategoryId } from "../types";
import {
  createDefaultSettings,
  resetAllPreferences,
  resetCategorySettings,
} from "./settingsDefaults";
import { migrateSettings, validateImportedSettings } from "./settingsMigration";
import { validateAppSettings } from "./settingsValidation";

export interface UseSettingsStoreResult {
  settings: AppSettings;
  settingsRef: React.MutableRefObject<AppSettings>;
  settingsLoaded: boolean;
  saveStatus: SaveStatus;
  saveError: string | null;
  lastSavedAt: string | null;
  hasPrevSettings: boolean;
  loadFromDisk: (defaultOutDir: string) => Promise<AppSettings>;
  updateSettings: (
    updater: Partial<AppSettings> | ((prev: AppSettings) => AppSettings),
    opts?: { immediate?: boolean }
  ) => void;
  retrySave: () => Promise<boolean>;
  flushPendingSave: () => Promise<boolean>;
  resetCategory: (categoryId: SettingsCategoryId) => void;
  resetAll: (preserveRecent?: boolean) => void;
  importSettingsJson: (
    raw: unknown
  ) => { ok: true; warnings: string[] } | { ok: false; error: string };
  restorePreviousSettings: () => Promise<{ ok: boolean; error?: string }>;
}

export function useSettingsStore(defaultOutDir: string): UseSettingsStoreResult {
  const [settings, setSettings] = useState<AppSettings>(() => createDefaultSettings(defaultOutDir));
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [hasPrevSettings, setHasPrevSettings] = useState(false);

  const settingsRef = useRef<AppSettings>(settings);
  settingsRef.current = settings;
  const defaultOutDirRef = useRef<string>(defaultOutDir);
  defaultOutDirRef.current = defaultOutDir;

  const revisionRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);
  const writeQueueRef = useRef<Promise<boolean>>(Promise.resolve(true));

  const performSave = useCallback((snapshot: AppSettings, rev: number): Promise<boolean> => {
    const run = async (): Promise<boolean> => {
      setSaveStatus("saving");
      setSaveError(null);
      try {
        await invoke("save_settings", { settings: snapshot });
        if (rev === revisionRef.current) {
          setSaveStatus("saved");
          setSaveError(null);
          setLastSavedAt(new Date().toTimeString().slice(0, 8));
          invoke<boolean>("has_previous_settings")
            .then(setHasPrevSettings)
            .catch(() => {});
        }
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (rev === revisionRef.current) {
          setSaveStatus("error");
          setSaveError(msg);
        }
        return false;
      }
    };
    const nextPromise = writeQueueRef.current.then(run, run);
    writeQueueRef.current = nextPromise;
    return nextPromise;
  }, []);

  const scheduleSave = useCallback(
    (next: AppSettings, immediate: boolean) => {
      const rev = ++revisionRef.current;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const report = validateAppSettings(next);
      if (!report.valid) {
        setSaveStatus("dirty");
      }
      if (immediate) {
        void performSave(next, rev);
      } else {
        setSaveStatus("dirty");
        debounceTimerRef.current = window.setTimeout(() => {
          debounceTimerRef.current = null;
          void performSave(settingsRef.current, revisionRef.current);
        }, 280);
      }
    },
    [performSave]
  );

  const loadFromDisk = useCallback(
    async (defDir: string): Promise<AppSettings> => {
      const saved = await invoke<unknown>("load_settings").catch(() => null);
      const migrated = migrateSettings(saved, defDir);
      settingsRef.current = migrated.settings;
      setSettings(migrated.settings);
      setSettingsLoaded(true);

      invoke<boolean>("has_previous_settings")
        .then(setHasPrevSettings)
        .catch(() => {});

      invoke("set_runtime_prefs", {
        minimizeToTray: migrated.settings.system.general.minimizeToTray,
        rememberBounds: migrated.settings.system.general.rememberWindowBounds,
      }).catch(() => {});

      if (migrated.needsPersist || (!saved && defDir)) {
        const rev = ++revisionRef.current;
        void performSave(migrated.settings, rev);
      } else {
        setSaveStatus("saved");
      }
      return migrated.settings;
    },
    [performSave]
  );

  const updateSettings = useCallback(
    (
      updater: Partial<AppSettings> | ((prev: AppSettings) => AppSettings),
      opts?: { immediate?: boolean }
    ) => {
      const cur = settingsRef.current;
      const nextRaw = typeof updater === "function" ? updater(cur) : { ...cur, ...updater };
      let nextBusConfigs = nextRaw.busConfigs;
      if (
        typeof updater !== "function" &&
        updater.groupVocals !== undefined &&
        nextBusConfigs
      ) {
        nextBusConfigs = nextBusConfigs.map((b) =>
          b.id === "VOCAL BUS" ? { ...b, enabled: updater.groupVocals } : b
        );
      }
      const next: AppSettings = { ...nextRaw, busConfigs: nextBusConfigs };
      settingsRef.current = next;
      setSettings(next);
      scheduleSave(next, opts?.immediate ?? true);
    },
    [scheduleSave]
  );

  const retrySave = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const rev = ++revisionRef.current;
    return performSave(settingsRef.current, rev);
  }, [performSave]);

  const flushPendingSave = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
      const rev = ++revisionRef.current;
      return performSave(settingsRef.current, rev);
    }
    return writeQueueRef.current;
  }, [performSave]);

  useEffect(() => {
    const onBeforeUnload = () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
        void invoke("save_settings", { settings: settingsRef.current }).catch(() => {});
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  const resetCategory = useCallback(
    (categoryId: SettingsCategoryId) => {
      updateSettings(
        (prev) => resetCategorySettings(prev, categoryId, defaultOutDirRef.current),
        { immediate: true }
      );
    },
    [updateSettings]
  );

  const resetAll = useCallback(
    (preserveRecent = true) => {
      updateSettings(
        (prev) => resetAllPreferences(prev, defaultOutDirRef.current, preserveRecent),
        { immediate: true }
      );
    },
    [updateSettings]
  );

  const importSettingsJson = useCallback(
    (raw: unknown): { ok: true; warnings: string[] } | { ok: false; error: string } => {
      const checked = validateImportedSettings(raw, defaultOutDirRef.current);
      if (!checked.ok) {
        return checked;
      }
      settingsRef.current = checked.settings;
      setSettings(checked.settings);
      scheduleSave(checked.settings, true);
      return { ok: true, warnings: checked.warnings };
    },
    [scheduleSave]
  );

  const restorePreviousSettings = useCallback(async () => {
    try {
      const rawPrev = await invoke<unknown>("restore_previous_settings");
      const migrated = migrateSettings(rawPrev, defaultOutDirRef.current);
      settingsRef.current = migrated.settings;
      setSettings(migrated.settings);
      setSaveStatus("saved");
      setSaveError(null);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, error: msg };
    }
  }, []);

  return {
    settings,
    settingsRef,
    settingsLoaded,
    saveStatus,
    saveError,
    lastSavedAt,
    hasPrevSettings,
    loadFromDisk,
    updateSettings,
    retrySave,
    flushPendingSave,
    resetCategory,
    resetAll,
    importSettingsJson,
    restorePreviousSettings,
  };
}
