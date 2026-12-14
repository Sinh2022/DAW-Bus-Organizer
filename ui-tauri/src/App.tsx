import React, { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { BusPreviewBoard } from "./components/BusPreviewBoard";
import { ExternalIcon, FolderIcon, LayersIcon, MusicNoteIcon, PlayIcon, TerminalIcon } from "./components/Icons";
import { InspectorPanel } from "./components/InspectorPanel";
import { LogDrawer } from "./components/LogDrawer";
import { Sidebar } from "./components/Sidebar";
import { TitleBar } from "./components/TitleBar";
import {
  AppSettings,
  AppView,
  CreateResult,
  EngineProgress,
  InspectedMultitrack,
  InspectedProject,
  LogEntry,
  OrganizeResult,
  SilenceConfigState,
} from "./types";

const DEFAULT_SETTINGS: AppSettings = {
  quickRunOnDrop: false,
  colorChildren: true,
  groupVocals: false,
  overwriteExisting: false,
  mtOutDir: "",
  mtCreateSubfolder: true,
  mtCopyAudio: false,
  mtTargetDaws: ["nuendo", "flstudio"],
  silence: {
    enabled: true,
    preset: "standard",
    threshold_db: -60,
    min_silence_sec: 4.0,
    fade_in_ms: 15,
    fade_out_ms: 30,
    align_window_sec: 4.0,
    grid_snap: "bar",
    auto_tempo: true,
    bpm_override: "",
  },
  recent: [],
};

const DAW_FILTERS = [
  {
    name: "Supported DAW Projects",
    extensions: ["npr", "cpr", "dawproject", "als", "rpp", "flp", "tracktionedit", "ardour", "song", "ptx", "txt"],
  },
];

function nowTimeStr(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

export const App: React.FC = () => {
  const [activeView, setActiveView] = useState<AppView>("existing");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [defaultOutDir, setDefaultOutDir] = useState<string>("");
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const [inspectedProject, setInspectedProject] = useState<InspectedProject | null>(null);
  const [inspectedMt, setInspectedMt] = useState<InspectedMultitrack | null>(null);
  const [mtInputs, setMtInputs] = useState<string[]>([]);
  const [mtProjectName, setMtProjectName] = useState("");
  const [mtDetectedBpm, setMtDetectedBpm] = useState<number | null>(null);
  const [bpmLoading, setBpmLoading] = useState(false);

  const [busOverrides, setBusOverrides] = useState<Record<string, string | null>>({});
  const [isBusy, setIsBusy] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusKind, setStatusKind] = useState<"ready" | "busy" | "error">("ready");
  const [statusText, setStatusText] = useState("Sẵn sàng • Kéo thả file Project hoặc thư mục Multitrack WAV");
  const [lastOutputPath, setLastOutputPath] = useState<string | null>(null);

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logOpen, setLogOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [ptslGuidance, setPtslGuidance] = useState<string>("");

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const isBusyRef = useRef(isBusy);
  isBusyRef.current = isBusy;

  const pushLog = useCallback((text: string, level: LogEntry["level"] = "info", color?: string) => {
    setLogs((prev) => [
      ...prev.slice(-250),
      { id: `${Date.now()}_${Math.random()}`, time: nowTimeStr(), level, text, color },
    ]);
  }, []);

  const persistSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    invoke("save_settings", { settings: next }).catch(() => {});
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      persistSettings({ ...settingsRef.current, ...patch });
    },
    [persistSettings]
  );

  const updateSilence = useCallback(
    (patch: Partial<SilenceConfigState>) => {
      persistSettings({
        ...settingsRef.current,
        silence: { ...settingsRef.current.silence, ...patch },
      });
    },
    [persistSettings]
  );

  const addRecent = useCallback(
    (item: AppSettings["recent"][number]) => {
      const filtered = settingsRef.current.recent.filter((r) => r.output_path !== item.output_path);
      persistSettings({ ...settingsRef.current, recent: [item, ...filtered].slice(0, 12) });
    },
    [persistSettings]
  );

  const buildSilencePayload = useCallback(() => {
    const s = settingsRef.current.silence;
    const parsedBpm = parseFloat(s.bpm_override);
    return {
      enabled: s.enabled,
      threshold_db: s.threshold_db,
      min_silence_sec: s.min_silence_sec,
      fade_in_ms: s.fade_in_ms,
      fade_out_ms: s.fade_out_ms,
      align_window_sec: s.align_window_sec,
      grid_snap: s.grid_snap,
      auto_tempo: s.auto_tempo,
      bpm_override: !Number.isNaN(parsedBpm) && parsedBpm >= 20 && parsedBpm <= 300 ? parsedBpm : null,
    };
  }, []);

  const executeOrganize = useCallback(
    async (projectPath: string, overridesSnap: Record<string, string | null>) => {
      setIsBusy(true);
      setProgressPct(10);
      setStatusKind("busy");
      setStatusText(`Đang sắp xếp: ${projectPath}`);
      pushLog(`Bắt đầu xử lý Project: ${projectPath}`, "info");
      try {
        const res = await invoke<OrganizeResult>("run_organize", {
          payload: {
            path: projectPath,
            color_children: settingsRef.current.colorChildren,
            group_vocals: settingsRef.current.groupVocals,
            overwrite: settingsRef.current.overwriteExisting,
            bus_overrides: overridesSnap,
            silence_cfg: buildSilencePayload(),
          },
        });
        setLastOutputPath(res.output_path);
        setStatusKind("ready");
        setProgressPct(100);
        const tempoMsg = res.silence_stats?.tempo_updated
          ? ` • Tempo ${res.silence_stats.bpm_old} -> ${res.silence_stats.bpm} BPM`
          : res.silence_stats?.bpm
          ? ` • ${res.silence_stats.bpm} BPM`
          : "";
        setStatusText(`Hoàn tất (${res.daw})${tempoMsg} -> ${res.output_path}`);
        pushLog(`[THÀNH CÔNG] ${res.daw} -> ${res.output_path}`, "success");
        if (res.silence_stats && (res.silence_stats.tracks_split || 0) > 0) {
          pushLog(
            `Cắt im lặng: ${res.silence_stats.tracks_split} track -> ${res.silence_stats.total_segments} đoạn (loại bỏ ${res.silence_stats.silence_removed_sec}s, Fade In/Out)`,
            "info"
          );
        }
        addRecent({
          kind: "existing",
          title: projectPath.split(/[\\/]/).pop() || projectPath,
          subtitle: res.daw,
          path: projectPath,
          output_path: res.output_path,
          bpm: res.silence_stats?.bpm ?? null,
          timestamp: nowTimeStr(),
        });
      } catch (err) {
        const msg = String(err);
        setStatusKind("error");
        setStatusText(`Lỗi: ${msg}`);
        pushLog(`[LỖI] ${msg}`, "error");
        setLogOpen(true);
      } finally {
        setIsBusy(false);
        setTimeout(() => setProgressPct(0), 1200);
      }
    },
    [addRecent, buildSilencePayload, pushLog]
  );

  const executeCreateMultitrack = useCallback(
    async (
      inputsSnap: string[],
      projNameSnap: string,
      overridesSnap: Record<string, string | null>
    ) => {
      const targets = settingsRef.current.mtTargetDaws;
      if (!targets.length) {
        setStatusKind("error");
        setStatusText("Hãy chọn ít nhất 1 DAW đích trước khi xuất.");
        return;
      }
      setIsBusy(true);
      setProgressPct(10);
      setStatusKind("busy");
      setStatusText(`Đang tạo ${targets.length} Project DAW từ Multitrack...`);
      pushLog(`Tạo Project mới '${projNameSnap}' cho: ${targets.join(", ")}`, "info");
      try {
        const res = await invoke<CreateResult>("run_create_multitrack", {
          payload: {
            inputs: inputsSnap,
            target_daws: targets,
            out_dir: settingsRef.current.mtOutDir || defaultOutDir,
            project_name: projNameSnap || undefined,
            create_subfolder: settingsRef.current.mtCreateSubfolder,
            copy_audio: settingsRef.current.mtCopyAudio,
            color_children: settingsRef.current.colorChildren,
            group_vocals: settingsRef.current.groupVocals,
            bus_overrides: overridesSnap,
            silence_cfg: buildSilencePayload(),
          },
        });
        if (res.outputs.length > 0) {
          setLastOutputPath(res.outputs[res.outputs.length - 1].output_path);
        }
        setStatusKind("ready");
        setProgressPct(100);
        setStatusText(
          `Đã tạo ${res.outputs.length} Project (${res.wav_count} WAV • ${res.bpm} BPM) -> ${res.out_dir}`
        );
        pushLog(`[THÀNH CÔNG] ${res.wav_count} WAV @ ${res.bpm} BPM -> ${res.out_dir}`, "success");
        for (const o of res.outputs) {
          pushLog(`  • ${o.daw} -> ${o.output_path}`, "info");
        }
        if (res.outputs.length > 0) {
          addRecent({
            kind: "multitrack",
            title: res.project_name,
            subtitle: `${res.outputs.length} DAW • ${res.wav_count} WAV`,
            path: inputsSnap[0],
            output_path: res.outputs[res.outputs.length - 1].output_path,
            bpm: res.bpm,
            timestamp: nowTimeStr(),
          });
        }
      } catch (err) {
        const msg = String(err);
        setStatusKind("error");
        setStatusText(`Lỗi: ${msg}`);
        pushLog(`[LỖI] ${msg}`, "error");
        setLogOpen(true);
      } finally {
        setIsBusy(false);
        setTimeout(() => setProgressPct(0), 1200);
      }
    },
    [addRecent, buildSilencePayload, defaultOutDir, pushLog]
  );

  const loadExistingProject = useCallback(
    async (path: string, autoRunIfQuick = false) => {
      setActiveView("existing");
      setBusOverrides({});
      setStatusKind("busy");
      setStatusText(`Đang đọc Project: ${path}`);
      try {
        const data = await invoke<InspectedProject>("inspect_project", {
          path,
          groupVocals: settingsRef.current.groupVocals,
        });
        setInspectedProject(data);
        setStatusKind("ready");
        setStatusText(`Đã nạp ${data.tracks.length} track (${data.daw}) — Kiểm tra Bus rồi bấm Xuất`);
        pushLog(`Đã nạp ${data.project_name} (${data.daw}, ${data.tracks.length} track)`, "info");

        if (autoRunIfQuick && settingsRef.current.quickRunOnDrop) {
          await executeOrganize(path, {});
          return;
        }

        if (data.bpm_is_default && data.wav_paths.length > 0 && settingsRef.current.silence.auto_tempo) {
          setBpmLoading(true);
          invoke<{ bpm: number; score: number }>("detect_bpm", { wavPaths: data.wav_paths })
            .then((res) => {
              setInspectedProject((prev) =>
                prev && prev.path === path ? { ...prev, bpm: res.bpm, bpm_is_default: false } : prev
              );
            })
            .catch(() => {})
            .finally(() => setBpmLoading(false));
        }
      } catch (err) {
        const msg = String(err);
        setStatusKind("error");
        setStatusText(`Không đọc được file: ${msg}`);
        pushLog(`[LỖI] ${msg}`, "error");
        setLogOpen(true);
      }
    },
    [executeOrganize, pushLog]
  );

  const loadMultitrack = useCallback(
    async (inputs: string[], autoRunIfQuick = false) => {
      setActiveView("multitrack");
      setBusOverrides({});
      setMtInputs(inputs);
      setStatusKind("busy");
      setStatusText("Đang quét danh sách file WAV multitrack...");
      try {
        const data = await invoke<InspectedMultitrack>("inspect_multitrack", {
          inputs,
          groupVocals: settingsRef.current.groupVocals,
        });
        setInspectedMt(data);
        setMtProjectName(data.default_project_name);
        setMtDetectedBpm(null);
        if (!settingsRef.current.mtOutDir) {
          updateSettings({ mtOutDir: data.default_out_dir });
        }
        setStatusKind("ready");
        setStatusText(`Đã nạp ${data.wav_count} file WAV — Kiểm tra Bus & thư mục lưu rồi bấm Tạo Project`);
        pushLog(`Đã nạp ${data.wav_count} file WAV từ ${data.source_dir}`, "info");

        if (autoRunIfQuick && settingsRef.current.quickRunOnDrop) {
          await executeCreateMultitrack(inputs, data.default_project_name, {});
          return;
        }

        setBpmLoading(true);
        invoke<{ bpm: number; score: number }>("detect_bpm", { wavPaths: data.wav_paths })
          .then((res) => setMtDetectedBpm(res.bpm))
          .catch(() => {})
          .finally(() => setBpmLoading(false));
      } catch (err) {
        const msg = String(err);
        setStatusKind("error");
        setStatusText(`Lỗi nguồn WAV: ${msg}`);
        pushLog(`[LỖI] ${msg}`, "error");
        setLogOpen(true);
      }
    },
    [executeCreateMultitrack, pushLog, updateSettings]
  );

  const handleIncomingPaths = useCallback(
    (paths: string[], fromDrop: boolean) => {
      if (!paths.length || isBusyRef.current) return;
      const allWavOrDir = paths.every((p) => !/\.[a-z0-9]+$/i.test(p) || /\.wav$/i.test(p));
      if (allWavOrDir) {
        loadMultitrack(paths, fromDrop);
      } else {
        loadExistingProject(paths[0], fromDrop);
      }
    },
    [loadExistingProject, loadMultitrack]
  );

  // Startup initialization
  useEffect(() => {
    Promise.all([
      invoke<{ default_projects_dir: string }>("get_default_paths").catch(() => null),
      invoke<Partial<AppSettings> | null>("load_settings").catch(() => null),
      invoke<string | null>("get_initial_arg").catch(() => null),
      invoke<{ guidance: string }>("get_ptsl_status").catch(() => null),
    ]).then(([pathsData, saved, initialArg, ptsl]) => {
      const defDir = pathsData?.default_projects_dir || "";
      setDefaultOutDir(defDir);
      if (ptsl?.guidance) setPtslGuidance(ptsl.guidance);
      if (saved) {
        setSettings({
          ...DEFAULT_SETTINGS,
          ...saved,
          mtOutDir: saved.mtOutDir || defDir,
          silence: { ...DEFAULT_SETTINGS.silence, ...(saved.silence || {}) },
          recent: Array.isArray(saved.recent) ? saved.recent : [],
        });
      } else if (defDir) {
        setSettings((prev) => ({ ...prev, mtOutDir: defDir }));
      }
      setSettingsLoaded(true);
      if (initialArg) {
        handleIncomingPaths([initialArg], false);
      }
    });
  }, [handleIncomingPaths]);

  // Listen to progress + drag-and-drop events
  useEffect(() => {
    const unlistenProg = listen<EngineProgress>("engine-progress", (e) => {
      setProgressPct(e.payload.pct);
      setStatusText(e.payload.msg);
    });
    const unlistenDrop = getCurrentWebview().onDragDropEvent((event) => {
      if (event.payload.type === "enter" || event.payload.type === "over") {
        setIsDragging(true);
      } else if (event.payload.type === "leave") {
        setIsDragging(false);
      } else if (event.payload.type === "drop") {
        setIsDragging(false);
        handleIncomingPaths(event.payload.paths, true);
      }
    });
    return () => {
      unlistenProg.then((fn) => fn());
      unlistenDrop.then((fn) => fn());
    };
  }, [handleIncomingPaths]);

  const browseProjectFile = async () => {
    const sel = await openDialog({ multiple: false, filters: DAW_FILTERS });
    if (typeof sel === "string") {
      loadExistingProject(sel, false);
    }
  };

  const browseMultitrackFolder = async () => {
    const sel = await openDialog({ directory: true, multiple: false });
    if (typeof sel === "string") {
      loadMultitrack([sel], false);
    }
  };

  const browseMultitrackWavs = async () => {
    const sel = await openDialog({
      multiple: true,
      filters: [{ name: "WAV Audio", extensions: ["wav"] }],
    });
    if (Array.isArray(sel) && sel.length > 0) {
      loadMultitrack(sel, false);
    }
  };

  const browseOutDir = async () => {
    const sel = await openDialog({
      directory: true,
      multiple: false,
      defaultPath: settings.mtOutDir || defaultOutDir || undefined,
    });
    if (typeof sel === "string") {
      updateSettings({ mtOutDir: sel });
    }
  };

  const toggleTargetDaw = (key: string) => {
    const cur = settings.mtTargetDaws;
    const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key];
    updateSettings({ mtTargetDaws: next });
  };

  const canRun =
    !isBusy &&
    ((activeView === "existing" && inspectedProject !== null) ||
      (activeView === "multitrack" && inspectedMt !== null));

  const handlePrimaryRun = () => {
    if (activeView === "existing" && inspectedProject) {
      executeOrganize(inspectedProject.path, busOverrides);
    } else if (activeView === "multitrack" && inspectedMt) {
      executeCreateMultitrack(mtInputs, mtProjectName, busOverrides);
    }
  };

  return (
    <div className="app-shell">
      <TitleBar />

      <div className="app-body">
        <Sidebar
          activeView={activeView}
          onSelectView={setActiveView}
          recentCount={settings.recent.length}
        />

        <main className="app-workspace">
          {activeView === "existing" && !inspectedProject && (
            <div className="empty-state">
              <div className="win-card hero-drop-card">
                <div className="hero-icon-badge">
                  <LayersIcon size={26} />
                </div>
                <h1 className="hero-title">Kéo thả Project DAW vào đây</h1>
                <p className="hero-desc">
                  App sẽ đọc toàn bộ track để bạn xem trước và chỉnh sửa phân loại Bus ngay trên
                  giao diện trước khi xuất (hoặc bật <strong>Chạy nhanh 1-click</strong> ở cột phải).
                </p>
                <div className="hero-actions">
                  <button className="win-btn accent lg" onClick={browseProjectFile}>
                    <FolderIcon size={15} /> Chọn file Project...
                  </button>
                  <button className="win-btn lg" onClick={browseMultitrackFolder}>
                    <MusicNoteIcon size={15} /> Hoặc mở thư mục WAV...
                  </button>
                </div>
                <div className="hero-formats">
                  Hỗ trợ: Nuendo (.npr) • Cubase (.cpr) • FL Studio (.flp) • Studio One (.dawproject) •
                  Ableton (.als) • REAPER (.rpp) • Waveform • Ardour
                </div>
              </div>

              {settings.recent.length > 0 && (
                <div>
                  <div className="section-heading">Mở gần đây</div>
                  <div className="recent-grid">
                    {settings.recent.slice(0, 4).map((r) => (
                      <button
                        key={r.output_path + r.timestamp}
                        className="win-card recent-card"
                        onClick={() =>
                          r.kind === "existing"
                            ? loadExistingProject(r.path, false)
                            : loadMultitrack([r.path], false)
                        }
                      >
                        <div style={{ minWidth: 0 }}>
                          <div className="recent-title">{r.title}</div>
                          <div className="recent-sub">
                            {r.subtitle}
                            {r.bpm ? ` • ${r.bpm} BPM` : ""}
                          </div>
                        </div>
                        <span className="win-pill">{r.timestamp}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeView === "existing" && inspectedProject && (
            <BusPreviewBoard
              mode="existing"
              title={inspectedProject.project_name}
              subtitle={inspectedProject.path}
              dawBadge={inspectedProject.daw}
              bpm={inspectedProject.bpm}
              bpmLoading={bpmLoading}
              bpmIsDefault={inspectedProject.bpm_is_default}
              tracks={inspectedProject.tracks}
              buses={inspectedProject.buses}
              overrides={busOverrides}
              groupVocals={settings.groupVocals}
              onChangeTrackBus={(name, bus) => setBusOverrides((p) => ({ ...p, [name]: bus }))}
              onResetOverrides={() => setBusOverrides({})}
              onReloadSource={browseProjectFile}
            />
          )}

          {activeView === "multitrack" && !inspectedMt && (
            <div className="empty-state">
              <div className="win-card hero-drop-card">
                <div className="hero-icon-badge">
                  <MusicNoteIcon size={26} />
                </div>
                <h1 className="hero-title">Tạo Project mới từ Multitrack WAV</h1>
                <p className="hero-desc">
                  Kéo thả thư mục chứa stem WAV hoặc chọn các file WAV. App tự phân loại 6 Bus, đo
                  BPM, cắt im lặng bám Grid và xuất ra thư mục Project bạn chọn.
                </p>
                <div className="hero-actions">
                  <button className="win-btn accent lg" onClick={browseMultitrackFolder}>
                    <FolderIcon size={15} /> Chọn thư mục WAV...
                  </button>
                  <button className="win-btn lg" onClick={browseMultitrackWavs}>
                    Chọn từng file WAV...
                  </button>
                </div>
                <div className="hero-formats">
                  Thư mục lưu mặc định: {settings.mtOutDir || defaultOutDir}
                </div>
              </div>
            </div>
          )}

          {activeView === "multitrack" && inspectedMt && (
            <BusPreviewBoard
              mode="multitrack"
              title={mtProjectName || inspectedMt.default_project_name}
              subtitle={`Nguồn: ${inspectedMt.source_dir}`}
              dawBadge={`${inspectedMt.wav_count} WAV`}
              bpm={mtDetectedBpm}
              bpmLoading={bpmLoading}
              tracks={inspectedMt.tracks}
              buses={inspectedMt.buses}
              overrides={busOverrides}
              groupVocals={settings.groupVocals}
              onChangeTrackBus={(name, bus) => setBusOverrides((p) => ({ ...p, [name]: bus }))}
              onResetOverrides={() => setBusOverrides({})}
              onReloadSource={browseMultitrackFolder}
              mtOutDir={settings.mtOutDir || defaultOutDir}
              mtProjectName={mtProjectName}
              mtCreateSubfolder={settings.mtCreateSubfolder}
              mtCopyAudio={settings.mtCopyAudio}
              mtTargetDaws={settings.mtTargetDaws}
              targetDawLabels={inspectedMt.target_daws}
              onChangeMtOutDir={(v) => updateSettings({ mtOutDir: v })}
              onBrowseMtOutDir={browseOutDir}
              onResetMtOutDir={() => updateSettings({ mtOutDir: defaultOutDir })}
              onChangeMtProjectName={setMtProjectName}
              onToggleMtSubfolder={(v) => updateSettings({ mtCreateSubfolder: v })}
              onToggleMtCopyAudio={(v) => updateSettings({ mtCopyAudio: v })}
              onToggleTargetDaw={toggleTargetDaw}
              onSelectTargetDawPreset={(keys) => updateSettings({ mtTargetDaws: keys })}
            />
          )}

          {activeView === "recent" && (
            <div className="settings-view">
              <div className="bus-toolbar">
                <h2 className="preview-title">Project &amp; Multitrack gần đây</h2>
                {settings.recent.length > 0 && (
                  <button className="win-btn subtle" onClick={() => updateSettings({ recent: [] })}>
                    Xóa lịch sử
                  </button>
                )}
              </div>
              {settings.recent.length === 0 ? (
                <div className="win-card settings-card">
                  <span style={{ color: "var(--win-text-muted)" }}>
                    Chưa có project nào được xử lý gần đây.
                  </span>
                </div>
              ) : (
                <div className="recent-grid">
                  {settings.recent.map((r) => (
                    <div key={r.output_path + r.timestamp} className="win-card recent-card">
                      <div
                        style={{ minWidth: 0, flex: 1, cursor: "pointer" }}
                        onClick={() =>
                          r.kind === "existing"
                            ? loadExistingProject(r.path, false)
                            : loadMultitrack([r.path], false)
                        }
                      >
                        <div className="recent-title">{r.title}</div>
                        <div className="recent-sub">{r.output_path}</div>
                      </div>
                      <button
                        className="win-btn"
                        onClick={() => invoke("reveal_in_explorer", { path: r.output_path })}
                      >
                        Mở
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeView === "settings" && (
            <div className="settings-view">
              <div className="win-card settings-card">
                <h2 className="preview-title">Thư mục lưu mặc định cho Project mới</h2>
                <div className="win-input-group">
                  <input
                    className="win-input"
                    value={settings.mtOutDir}
                    onChange={(e) => updateSettings({ mtOutDir: e.target.value })}
                  />
                  <button className="win-btn" onClick={browseOutDir}>
                    Chọn thư mục...
                  </button>
                  <button className="win-btn subtle" onClick={() => updateSettings({ mtOutDir: defaultOutDir })}>
                    Mặc định
                  </button>
                </div>
              </div>

              <div className="win-card settings-card">
                <h2 className="preview-title">Pro Tools (PTSL) &amp; Studio One (.song)</h2>
                <pre className="ptsl-pre">{ptslGuidance || "Đang tải hướng dẫn PTSL..."}</pre>
              </div>
            </div>
          )}
        </main>

        {(activeView === "existing" || activeView === "multitrack") && settingsLoaded && (
          <InspectorPanel
            mode={activeView}
            settings={settings}
            onUpdateSettings={updateSettings}
            onUpdateSilence={updateSilence}
          />
        )}
      </div>

      <LogDrawer
        open={logOpen}
        entries={logs}
        onClear={() => setLogs([])}
        onClose={() => setLogOpen(false)}
      />

      <footer className="win-commandbar">
        <div className="cmd-progress-track">
          <div className="cmd-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="cmd-status-group">
          <span className={`cmd-dot ${statusKind}`} />
          <span className="cmd-status-text" title={statusText}>
            {statusText}
          </span>
        </div>

        <div className="cmd-actions">
          <button className="win-btn subtle" onClick={() => setLogOpen(!logOpen)}>
            <TerminalIcon size={14} /> Nhật ký ({logs.length})
          </button>
          <button
            className="win-btn"
            disabled={!lastOutputPath}
            onClick={() => lastOutputPath && invoke("reveal_in_explorer", { path: lastOutputPath })}
          >
            <FolderIcon size={14} /> Mở thư mục
          </button>
          <button
            className="win-btn"
            disabled={!lastOutputPath}
            onClick={() => lastOutputPath && invoke("open_path_default", { path: lastOutputPath })}
          >
            <ExternalIcon size={14} /> Mở bằng DAW
          </button>
          <button className="win-btn accent" disabled={!canRun} onClick={handlePrimaryRun}>
            <PlayIcon size={13} />
            {activeView === "multitrack" ? "Tạo Project & Sắp xếp" : "Xuất Project đã sắp xếp"}
          </button>
        </div>
      </footer>

      {isDragging && (
        <div className="drop-overlay">
          <div className="drop-overlay-box">
            <LayersIcon size={34} />
            <h3>Thả vào đây để nạp Project hoặc Multitrack WAV</h3>
            <p>Hỗ trợ file Project DAW (.npr, .cpr, .flp, .als, .rpp...) hoặc thư mục WAV</p>
          </div>
        </div>
      )}
    </div>
  );
};
