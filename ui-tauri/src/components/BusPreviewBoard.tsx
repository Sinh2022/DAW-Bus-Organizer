import React, { useMemo, useState } from "react";
import { BusDef, TrackItem } from "../types";
import { FolderIcon, ResetIcon, SearchIcon } from "./Icons";

interface BusPreviewBoardProps {
  mode: "existing" | "multitrack";
  title: string;
  subtitle: string;
  dawBadge: string;
  bpm: number | null;
  bpmLoading?: boolean;
  bpmIsDefault?: boolean;
  tracks: TrackItem[];
  buses: BusDef[];
  overrides: Record<string, string | null>;
  groupVocals: boolean;
  onChangeTrackBus: (trackName: string, newBus: string | null) => void;
  onResetOverrides: () => void;
  onReloadSource: () => void;
  // Mode 2 output controls
  mtOutDir?: string;
  mtProjectName?: string;
  mtCreateSubfolder?: boolean;
  mtCopyAudio?: boolean;
  mtTargetDaws?: string[];
  targetDawLabels?: Record<string, [string, string]>;
  onChangeMtOutDir?: (v: string) => void;
  onBrowseMtOutDir?: () => void;
  onResetMtOutDir?: () => void;
  onChangeMtProjectName?: (v: string) => void;
  onToggleMtSubfolder?: (v: boolean) => void;
  onToggleMtCopyAudio?: (v: boolean) => void;
  onToggleTargetDaw?: (key: string) => void;
  onSelectTargetDawPreset?: (keys: string[]) => void;
}

const BUS_ORDER = [
  "DRUM BUS",
  "BASS BUS",
  "GUITAR BUS",
  "KEY BUS",
  "STRINGS BUS",
  "FX BUS",
  "VOCAL BUS",
  "UNGROUPED",
];

function resolvePreviewDest(outDir: string, projName: string, createSubfolder: boolean): string {
  const cleanOut = (outDir || "").trim().replace(/[\\/]+$/, "");
  const cleanProj = (projName || "NewProject").trim().replace(/[<>:"/\\|?*]/g, "_") || "NewProject";
  if (!cleanOut) return cleanProj;
  if (!createSubfolder) return cleanOut;
  const parts = cleanOut.split(/[\\/]/);
  const last = (parts[parts.length - 1] || "").toLowerCase();
  if (last === cleanProj.toLowerCase()) return cleanOut;
  return `${cleanOut}\\${cleanProj}`;
}

export const BusPreviewBoard: React.FC<BusPreviewBoardProps> = ({
  mode,
  title,
  subtitle,
  dawBadge,
  bpm,
  bpmLoading,
  bpmIsDefault,
  tracks,
  buses,
  overrides,
  groupVocals,
  onChangeTrackBus,
  onResetOverrides,
  onReloadSource,
  mtOutDir = "",
  mtProjectName = "",
  mtCreateSubfolder = true,
  mtCopyAudio = false,
  mtTargetDaws = [],
  targetDawLabels = {},
  onChangeMtOutDir,
  onBrowseMtOutDir,
  onResetMtOutDir,
  onChangeMtProjectName,
  onToggleMtSubfolder,
  onToggleMtCopyAudio,
  onToggleTargetDaw,
  onSelectTargetDawPreset,
}) => {
  const [search, setSearch] = useState("");
  const overrideCount = Object.keys(overrides).length;

  const busMap = useMemo(() => {
    const m: Record<string, BusDef> = {};
    for (const b of buses) m[b.name] = b;
    return m;
  }, [buses]);

  const grouped = useMemo(() => {
    const buckets: Record<string, TrackItem[]> = {};
    const q = search.trim().toLowerCase();
    for (const t of tracks) {
      if (q && !t.name.toLowerCase().includes(q)) continue;
      const effectiveBus =
        t.name in overrides
          ? overrides[t.name]
          : groupVocals && t.auto_bus === null
          ? "VOCAL BUS"
          : t.bus;
      const key = effectiveBus ?? "UNGROUPED";
      if (!buckets[key]) buckets[key] = [];
      buckets[key].push({ ...t, bus: effectiveBus });
    }
    return BUS_ORDER.filter((k) => buckets[k] && buckets[k].length > 0).map((k) => ({
      key: k,
      label: k === "UNGROUPED" ? "VOCAL (Top-Level)" : k,
      color: k === "UNGROUPED" ? "#F59E0B" : busMap[k]?.hex_color || "#60CDFF",
      items: buckets[k],
    }));
  }, [tracks, overrides, groupVocals, search, busMap]);

  const destPreview = useMemo(
    () => resolvePreviewDest(mtOutDir, mtProjectName, mtCreateSubfolder),
    [mtOutDir, mtProjectName, mtCreateSubfolder]
  );

  return (
    <div className="preview-board">
      {/* Top Project Summary Header */}
      <div className="win-card preview-header-card">
        <div className="preview-header-main">
          <div className="preview-title-block">
            <div className="preview-title-row">
              <h2 className="preview-title">{title}</h2>
              <span className="win-pill accent">{dawBadge}</span>
              <span className="win-pill">{tracks.length} track</span>
              {bpmLoading ? (
                <span className="win-pill">Đang đo BPM...</span>
              ) : bpm !== null ? (
                <span className={`win-pill ${bpmIsDefault ? "warn" : "success"}`}>
                  {bpm.toFixed(1)} BPM{bpmIsDefault ? " (Mặc định)" : ""}
                </span>
              ) : null}
            </div>
            <div className="preview-subtitle" title={subtitle}>
              {subtitle}
            </div>
          </div>

          <div className="preview-header-actions">
            <button className="win-btn subtle" onClick={onReloadSource}>
              Đổi nguồn...
            </button>
          </div>
        </div>

        {/* Mode 2 Output & Target DAW Bar */}
        {mode === "multitrack" && (
          <div className="mt-config-section">
            <div className="mt-grid-row">
              <div className="mt-field">
                <label className="win-field-label">Tên Project</label>
                <input
                  className="win-input"
                  value={mtProjectName}
                  onChange={(e) => onChangeMtProjectName?.(e.target.value)}
                  placeholder="Tên bài hát..."
                />
              </div>
              <div className="mt-field mt-field-grow">
                <label className="win-field-label">Thư mục lưu Project mới</label>
                <div className="win-input-group">
                  <input
                    className="win-input"
                    value={mtOutDir}
                    onChange={(e) => onChangeMtOutDir?.(e.target.value)}
                    placeholder="Thư mục đích..."
                  />
                  <button className="win-btn" onClick={onBrowseMtOutDir}>
                    <FolderIcon size={14} /> Chọn...
                  </button>
                  <button className="win-btn subtle" onClick={onResetMtOutDir} title="Đặt về thư mục mặc định">
                    Mặc định
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-sub-row">
              <label className="win-inline-check">
                <input
                  type="checkbox"
                  checked={mtCreateSubfolder}
                  onChange={(e) => onToggleMtSubfolder?.(e.target.checked)}
                />
                <span>Tạo thư mục con theo tên Project</span>
              </label>
              <label className="win-inline-check">
                <input
                  type="checkbox"
                  checked={mtCopyAudio}
                  onChange={(e) => onToggleMtCopyAudio?.(e.target.checked)}
                />
                <span>Copy file WAV vào thư mục Audio/ mới</span>
              </label>
              <span className="mt-dest-preview" title={destPreview}>
                → {destPreview}
                {mtCopyAudio ? "\\Audio" : ""}
              </span>
            </div>

            <div className="mt-daw-row">
              <div className="mt-daw-header">
                <span className="win-field-label">DAW đích cần xuất ({mtTargetDaws.length})</span>
                <div className="mt-daw-presets">
                  <button
                    className="win-link-btn"
                    onClick={() => onSelectTargetDawPreset?.(Object.keys(targetDawLabels))}
                  >
                    Chọn tất cả
                  </button>
                  <button
                    className="win-link-btn"
                    onClick={() => onSelectTargetDawPreset?.(["nuendo", "flstudio"])}
                  >
                    Nuendo & FL
                  </button>
                  <button className="win-link-btn" onClick={() => onSelectTargetDawPreset?.([])}>
                    Bỏ chọn
                  </button>
                </div>
              </div>
              <div className="mt-daw-chips">
                {Object.entries(targetDawLabels).map(([key, [lbl]]) => {
                  const selected = mtTargetDaws.includes(key);
                  return (
                    <button
                      key={key}
                      className={`win-chip ${selected ? "selected" : ""}`}
                      onClick={() => onToggleTargetDaw?.(key)}
                    >
                      <span className="win-chip-dot" />
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Filter & Override Toolbar */}
      <div className="bus-toolbar">
        <div className="bus-search-wrap">
          <SearchIcon size={14} className="bus-search-icon" />
          <input
            className="win-input bus-search-input"
            placeholder="Lọc nhanh tên track trong Bus Preview..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="bus-toolbar-right">
          {overrideCount > 0 && (
            <button className="win-btn subtle" onClick={onResetOverrides}>
              <ResetIcon size={13} /> Đặt lại {overrideCount} track đã chỉnh
            </button>
          )}
          <span className="bus-hint">Bấm menu bên phải mỗi track để đổi Bus</span>
        </div>
      </div>

      {/* Interactive 2-Column Bus Cards */}
      <div className="bus-grid">
        {grouped.map((group) => (
          <div key={group.key} className="win-card bus-card">
            <div className="bus-card-stripe" style={{ backgroundColor: group.color }} />
            <div className="bus-card-body">
              <div className="bus-card-header">
                <div className="bus-card-title-wrap">
                  <span className="bus-dot" style={{ backgroundColor: group.color }} />
                  <span className="bus-card-title">{group.label}</span>
                </div>
                <span className="win-pill">{group.items.length}</span>
              </div>

              <div className="bus-track-list">
                {group.items.map((trk) => {
                  const isEdited = trk.name in overrides;
                  const currentVal = trk.bus === null ? "UNGROUPED" : trk.bus;
                  return (
                    <div key={trk.id} className={`bus-track-row ${isEdited ? "edited" : ""}`}>
                      <span className="bus-track-name" title={trk.name}>
                        {trk.name}
                      </span>
                      {isEdited && <span className="bus-edited-tag">Đã chỉnh</span>}
                      <select
                        className="win-select-mini"
                        value={currentVal}
                        onChange={(e) => {
                          const v = e.target.value;
                          onChangeTrackBus(trk.name, v === "UNGROUPED" ? null : v);
                        }}
                      >
                        {buses.map((b) => (
                          <option key={b.name} value={b.name}>
                            {b.name}
                          </option>
                        ))}
                        <option value="UNGROUPED">VOCAL (Top-Level)</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
