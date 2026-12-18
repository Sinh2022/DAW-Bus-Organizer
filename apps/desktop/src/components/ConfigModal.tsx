import React, { useEffect, useRef, useState } from "react";
import { BUS_COLOR_PALETTE } from "../busCatalog";
import { AppSettings, CustomBusConfig, LanguageCode, SilenceConfigState } from "../types";
import { ClearIcon, FolderIcon, PlusIcon, ResetIcon, SlidersIcon, TrashIcon } from "./Icons";

interface ConfigModalProps {
  open: boolean;
  lang?: LanguageCode;
  mode: "existing" | "multitrack";
  settings: AppSettings;
  defaultOutDir: string;
  busConfigs: CustomBusConfig[];
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateSilence: (patch: Partial<SilenceConfigState>) => void;
  onAddCustomBus: (name: string, hexColor: string) => CustomBusConfig | null;
  onUpdateBusConfig: (
    id: string,
    patch: Partial<Pick<CustomBusConfig, "name" | "hex_color" | "enabled">>
  ) => boolean;
  onDeleteCustomBus: (id: string) => void;
  onResetBusConfigs: () => void;
  onBrowseOutDir: () => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

type ConfigTab = "dsp" | "bus" | "output";

const PRESETS: Record<
  "natural" | "standard" | "tight",
  { label: string; desc: string; values: Partial<SilenceConfigState> }
> = {
  natural: {
    label: "Tự nhiên",
    desc: "-65dB • 5s • 20/40ms",
    values: {
      preset: "natural",
      threshold_db: -65,
      min_silence_sec: 5.0,
      fade_in_ms: 20,
      fade_out_ms: 40,
      align_window_sec: 4.5,
      grid_snap: "bar",
    },
  },
  standard: {
    label: "Tiêu chuẩn",
    desc: "-60dB • 4s • 15/30ms",
    values: {
      preset: "standard",
      threshold_db: -60,
      min_silence_sec: 4.0,
      fade_in_ms: 15,
      fade_out_ms: 30,
      align_window_sec: 4.0,
      grid_snap: "bar",
    },
  },
  tight: {
    label: "Gọn gàng",
    desc: "-54dB • 2s • 10/20ms",
    values: {
      preset: "tight",
      threshold_db: -54,
      min_silence_sec: 2.0,
      fade_in_ms: 10,
      fade_out_ms: 20,
      align_window_sec: 2.5,
      grid_snap: "half_bar",
    },
  },
};

const ModalToggleRow: React.FC<{
  label: string;
  hint?: string;
  dangerHint?: boolean;
  checked: boolean;
  onChange: (v: boolean) => void;
}> = ({ label, hint, dangerHint, checked, onChange }) => (
  <label className="win-toggle-row">
    <div className="win-toggle-text">
      <span className="win-toggle-label">{label}</span>
      {hint && (
        <span className={`win-toggle-hint ${dangerHint ? "warn-text" : ""}`}>{hint}</span>
      )}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`win-switch ${checked ? "on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="win-switch-thumb" />
    </button>
  </label>
);

const ConfigBusRow: React.FC<{
  bus: CustomBusConfig;
  isVi: boolean;
  onUpdate: (
    id: string,
    patch: Partial<Pick<CustomBusConfig, "name" | "hex_color" | "enabled">>
  ) => boolean;
  onDelete: (id: string) => void;
}> = ({ bus, isVi, onUpdate, onDelete }) => {
  const [draftName, setDraftName] = useState(bus.name);
  const [nameErr, setNameErr] = useState(false);

  useEffect(() => {
    setDraftName(bus.name);
    setNameErr(false);
  }, [bus.name]);

  const commitName = () => {
    const clean = draftName.trim();
    if (!clean) {
      setDraftName(bus.name);
      return;
    }
    if (clean === bus.name) return;
    const ok = onUpdate(bus.id, { name: clean });
    if (!ok) {
      setNameErr(true);
      setDraftName(bus.name);
    } else {
      setNameErr(false);
    }
  };

  const isCatchAll = bus.id === "FX BUS";
  const isEnabled = bus.enabled !== false;

  return (
    <div className={`cfg-bus-row ${!isEnabled ? "disabled-bus" : ""}`}>
      <label
        className="cfg-color-swatch"
        style={{ backgroundColor: bus.hex_color }}
        title={`Đổi màu ${bus.name} (${bus.hex_color})`}
      >
        <input
          type="color"
          className="cfg-color-native"
          aria-label={`Chọn màu cho ${bus.name}`}
          value={bus.hex_color}
          onChange={(e) => onUpdate(bus.id, { hex_color: e.target.value.toUpperCase() })}
        />
      </label>

      <input
        type="text"
        className={`cfg-bus-name-input ${nameErr ? "invalid" : ""}`}
        aria-label={`Tên Bus ${bus.name}`}
        value={draftName}
        onChange={(e) => {
          setDraftName(e.target.value);
          if (nameErr) setNameErr(false);
        }}
        onBlur={commitName}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            e.stopPropagation();
            setDraftName(bus.name);
            setNameErr(false);
            e.currentTarget.blur();
          }
        }}
      />

      {bus.isCustom ? (
        <span className="cfg-bus-badge custom">{isVi ? "Tùy chỉnh" : "Custom"}</span>
      ) : isCatchAll ? (
        <span className="cfg-bus-badge">{isVi ? "Mặc định" : "Default"}</span>
      ) : null}

      {bus.isCustom ? (
        <button
          type="button"
          className="win-icon-btn cfg-bus-del"
          onClick={() => onDelete(bus.id)}
          title={isVi ? `Xóa Bus "${bus.name}"` : `Delete Bus "${bus.name}"`}
          aria-label={`Delete Bus ${bus.name}`}
        >
          <TrashIcon size={12} />
        </button>
      ) : isCatchAll ? (
        <span
          className="cfg-bus-locked"
          title={isVi ? "Bus mặc định chứa các track FX hoặc chưa phân loại" : "Catch-all bus for FX and unmatched tracks"}
        >
          {isVi ? "Luôn bật" : "Always on"}
        </span>
      ) : (
        <button
          type="button"
          role="switch"
          aria-checked={isEnabled}
          aria-label={`Bật/tắt ${bus.name}`}
          className={`win-switch compact-switch ${isEnabled ? "on" : ""}`}
          onClick={() => onUpdate(bus.id, { enabled: !isEnabled })}
        >
          <span className="win-switch-thumb" />
        </button>
      )}
    </div>
  );
};

export const ConfigModal: React.FC<ConfigModalProps> = ({
  open,
  lang = "en-US",
  settings,
  defaultOutDir,
  busConfigs,
  onUpdateSettings,
  onUpdateSilence,
  onAddCustomBus,
  onUpdateBusConfig,
  onDeleteCustomBus,
  onResetBusConfigs,
  onBrowseOutDir,
  onResetDefaults,
  onClose,
}) => {
  const [tab, setTab] = useState<ConfigTab>("dsp");
  const [newBusName, setNewBusName] = useState("");
  const [newBusColor, setNewBusColor] = useState(BUS_COLOR_PALETTE[8]);
  const [addBusErr, setAddBusErr] = useState("");
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const s = settings.silence;
  const isVi = lang === "vi-VN";

  const trimmedBpm = s.bpm_override.trim();
  const parsedBpm = Number(trimmedBpm);
  const bpmInvalid =
    trimmedBpm !== "" && (Number.isNaN(parsedBpm) || parsedBpm < 20 || parsedBpm > 300);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="cfg-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cfg-modal" role="dialog" aria-modal="true" aria-label={isVi ? "Cấu hình xử lý" : "Processing Settings"}>
        <div className="cfg-header">
          <div className="cfg-title-wrap">
            <SlidersIcon size={15} className="cfg-title-icon" />
            <h3 className="cfg-title">{isVi ? "Cấu hình xử lý" : "Processing Settings"}</h3>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="win-icon-btn"
            onClick={onClose}
            aria-label={isVi ? "Đóng hộp thoại Cấu hình" : "Close Settings"}
            title={isVi ? "Đóng (Esc)" : "Close (Esc)"}
          >
            <ClearIcon size={12} />
          </button>
        </div>

        <div className="cfg-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "dsp"}
            className={`cfg-tab-btn ${tab === "dsp" ? "active" : ""}`}
            onClick={() => setTab("dsp")}
          >
            {isVi ? "Tempo & Cắt im lặng" : "Tempo & Silence"}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "bus"}
            className={`cfg-tab-btn ${tab === "bus" ? "active" : ""}`}
            onClick={() => setTab("bus")}
          >
            {isVi ? "Bus & Luồng chạy" : "Bus & Workflow"}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "output"}
            className={`cfg-tab-btn ${tab === "output" ? "active" : ""}`}
            onClick={() => setTab("output")}
          >
            {isVi ? "Thư mục xuất" : "Output Folder"}
          </button>
        </div>

        <div className="cfg-body">
          {tab === "dsp" && (
            <>
              <div className="cfg-group">
                <div className="insp-section-title">Tempo &amp; Grid</div>
                <div className="cfg-grid-2">
                  <div>
                    <label className="win-field-label" htmlFor="cfg-bpm-input">
                      {isVi ? "BPM thủ công (20–300)" : "Manual BPM (20–300)"}
                    </label>
                    <input
                      id="cfg-bpm-input"
                      className="win-input"
                      placeholder={isVi ? "Tự động đo" : "Auto-detect"}
                      value={s.bpm_override}
                      onChange={(e) => onUpdateSilence({ bpm_override: e.target.value })}
                    />
                    {bpmInvalid && (
                      <div className="cfg-inline-warn">
                        {isVi ? "BPM hợp lệ từ 20 đến 300" : "BPM must be between 20 and 300"}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="win-field-label" htmlFor="cfg-grid-select">
                      {isVi ? "Bám Grid theo nhịp" : "Grid Snap"}
                    </label>
                    <select
                      id="cfg-grid-select"
                      className="win-select"
                      value={s.grid_snap}
                      disabled={!s.enabled}
                      onChange={(e) =>
                        onUpdateSilence({
                          grid_snap: e.target.value as SilenceConfigState["grid_snap"],
                          preset: "custom",
                        })
                      }
                    >
                      <option value="bar">{isVi ? "1 Bar (Ô nhịp)" : "1 Bar"}</option>
                      <option value="half_bar">1/2 Bar</option>
                      <option value="beat">{isVi ? "1 Beat (Phách)" : "1 Beat"}</option>
                      <option value="half_beat">1/2 Beat</option>
                      <option value="off">{isVi ? "Tắt (Tự do)" : "Off (Free)"}</option>
                    </select>
                  </div>
                </div>
                <ModalToggleRow
                  label={
                    isVi
                      ? "Tự động đo BPM nếu project đang ở tempo mặc định (120 / 130 BPM)"
                      : "Auto-detect BPM when project is at factory default tempo (120 / 130 BPM)"
                  }
                  checked={s.auto_tempo}
                  onChange={(v) => onUpdateSilence({ auto_tempo: v })}
                />
              </div>

              <div className="cfg-group">
                <div className="cfg-silence-head">
                  <ModalToggleRow
                    label={
                      isVi
                        ? "Cắt khoảng im lặng, tạo Fade In/Out & gom đầu cắt theo nhóm"
                        : "Cut silence, create Fade In/Out & align Bus boundaries"
                    }
                    checked={s.enabled}
                    onChange={(v) => onUpdateSilence({ enabled: v })}
                  />
                  {s.preset === "custom" && (
                    <span className="win-pill accent cfg-custom-pill">{isVi ? "Tùy chỉnh" : "Custom"}</span>
                  )}
                </div>

                <div className={`cfg-silence-fields ${!s.enabled ? "disabled" : ""}`}>
                  <div className="cfg-preset-grid">
                    {(["natural", "standard", "tight"] as const).map((key) => {
                      const pLabel = isVi
                        ? PRESETS[key].label
                        : key === "natural"
                          ? "Natural"
                          : key === "standard"
                            ? "Standard"
                            : "Tight";
                      return (
                        <button
                          key={key}
                          type="button"
                          disabled={!s.enabled}
                          className={`cfg-preset-card ${s.preset === key ? "active" : ""}`}
                          onClick={() => onUpdateSilence(PRESETS[key].values)}
                        >
                          <span className="cfg-preset-name">{pLabel}</span>
                          <span className="cfg-preset-desc">{PRESETS[key].desc}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="cfg-grid-3">
                    <div>
                      <label className="win-field-label" htmlFor="cfg-thresh">
                        {isVi ? "Ngưỡng (dB)" : "Threshold (dB)"}
                      </label>
                      <input
                        id="cfg-thresh"
                        type="number"
                        disabled={!s.enabled}
                        className="win-input"
                        value={s.threshold_db}
                        onChange={(e) =>
                          onUpdateSilence({
                            threshold_db: Number(e.target.value) || -60,
                            preset: "custom",
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="win-field-label" htmlFor="cfg-minsil">
                        {isVi ? "Im lặng tối thiểu (s)" : "Min Silence (s)"}
                      </label>
                      <input
                        id="cfg-minsil"
                        type="number"
                        step="0.5"
                        disabled={!s.enabled}
                        className="win-input"
                        value={s.min_silence_sec}
                        onChange={(e) =>
                          onUpdateSilence({
                            min_silence_sec: Number(e.target.value) || 4.0,
                            preset: "custom",
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="win-field-label" htmlFor="cfg-align">
                        {isVi ? "Gom đầu nhóm (s)" : "Align Window (s)"}
                      </label>
                      <input
                        id="cfg-align"
                        type="number"
                        step="0.5"
                        disabled={!s.enabled}
                        className="win-input"
                        value={s.align_window_sec}
                        onChange={(e) =>
                          onUpdateSilence({
                            align_window_sec: Number(e.target.value) || 4.0,
                            preset: "custom",
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="cfg-grid-2">
                    <div>
                      <label className="win-field-label" htmlFor="cfg-fi">Fade In (ms)</label>
                      <input
                        id="cfg-fi"
                        type="number"
                        disabled={!s.enabled}
                        className="win-input"
                        value={s.fade_in_ms}
                        onChange={(e) =>
                          onUpdateSilence({
                            fade_in_ms: Number(e.target.value) || 15,
                            preset: "custom",
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="win-field-label" htmlFor="cfg-fo">Fade Out (ms)</label>
                      <input
                        id="cfg-fo"
                        type="number"
                        disabled={!s.enabled}
                        className="win-input"
                        value={s.fade_out_ms}
                        onChange={(e) =>
                          onUpdateSilence({
                            fade_out_ms: Number(e.target.value) || 30,
                            preset: "custom",
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="cfg-dsp-note">
                    {isVi
                      ? "Gom mốc IN/OUT cùng Bus • IN lùi floor, OUT tiến ceil theo Grid • Ghi native DAW fade."
                      : "Aligns IN/OUT per Bus • Snaps IN floor / OUT ceil to Grid • Writes native DAW fades."}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === "bus" && (
            <>
              <div className="cfg-group">
                <ModalToggleRow
                  label={isVi ? "Tô màu track con theo màu Bus" : "Color child tracks to match Bus"}
                  hint={
                    isVi
                      ? "Tự đồng bộ màu sắc cho toàn bộ track nằm trong mỗi Bus"
                      : "Syncs track and clip colors with their parent Bus group"
                  }
                  checked={settings.colorChildren}
                  onChange={(v) => onUpdateSettings({ colorChildren: v })}
                />
                <ModalToggleRow
                  label={isVi ? "Tự động tạo Marker cấu trúc bài nhạc" : "Auto-create Song Structure Markers"}
                  hint={
                    isVi
                      ? "Phân tích đa track tạo Marker INTRO, VERSE, PRE, CHORUS, POST, BRIDGE, FINAL CHORUS, OUTRO bám Bar Grid"
                      : "Detects INTRO, VERSE, PRE, CHORUS, POST, BRIDGE, FINAL CHORUS, OUTRO aligned to Bar Grid"
                  }
                  checked={settings.detectMarkers}
                  onChange={(v) => onUpdateSettings({ detectMarkers: v })}
                />
                <ModalToggleRow
                  label={isVi ? "Gom Vocal vào VOCAL BUS" : "Group Vocals into VOCAL BUS"}
                  hint={
                    isVi
                      ? "Mặc định gom vào VOCAL BUS; tắt nếu dự án chỉ có 1 track Vocal lẻ"
                      : "Enabled by default; disable for projects with a single vocal track"
                  }
                  checked={settings.groupVocals}
                  onChange={(v) => onUpdateSettings({ groupVocals: v })}
                />
                <ModalToggleRow
                  label={isVi ? "Ghi đè trực tiếp file project gốc (.bak)" : "Overwrite original project (.bak)"}
                  hint={
                    isVi
                      ? "Chỉ áp dụng khi Sắp xếp Project — luôn tạo bản sao lưu .bak trước khi ghi đè"
                      : "Applies to Organize Project only — always creates a .bak backup first"
                  }
                  dangerHint={settings.overwriteExisting}
                  checked={settings.overwriteExisting}
                  onChange={(v) => onUpdateSettings({ overwriteExisting: v })}
                />
                <ModalToggleRow
                  label={isVi ? "Chạy nhanh 1-click khi kéo thả" : "Quick 1-click on drag-and-drop"}
                  hint={
                    isVi
                      ? "Tự xử lý ngay khi thả file/thư mục từ Explorer (bỏ qua bước xem trước Bus)"
                      : "Export immediately upon dropping files/folders (skips Bus Preview Board)"
                  }
                  checked={settings.quickRunOnDrop}
                  onChange={(v) => onUpdateSettings({ quickRunOnDrop: v })}
                />
              </div>

              <div className="cfg-group">
                <div className="cfg-bus-head">
                  <div>
                    <div className="insp-section-title">
                      {isVi ? "Danh sách Bus & Màu sắc" : "Bus Groups & Colors"}
                    </div>
                    <div className="cfg-dsp-note">
                      {isVi
                        ? `Đang bật ${busConfigs.filter((b) => b.enabled !== false).length} nhóm • Bus trống sẽ tự ẩn trên bảng kéo thả`
                        : `${busConfigs.filter((b) => b.enabled !== false).length} Buses enabled • Empty Buses auto-hide on the board`}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="win-link-btn"
                    onClick={onResetBusConfigs}
                    title={isVi ? "Khôi phục tên và màu mặc định cho các Bus" : "Reset Bus names and colors to defaults"}
                  >
                    {isVi ? "Đặt lại Bus" : "Reset Buses"}
                  </button>
                </div>

                <div className="cfg-bus-add-row">
                  <label
                    className="cfg-color-swatch"
                    style={{ backgroundColor: newBusColor }}
                    title={`Color (${newBusColor})`}
                  >
                    <input
                      type="color"
                      className="cfg-color-native"
                      aria-label="New Bus Color"
                      value={newBusColor}
                      onChange={(e) => setNewBusColor(e.target.value.toUpperCase())}
                    />
                  </label>
                  <input
                    type="text"
                    className="win-input compact"
                    placeholder={isVi ? "Tên Bus mới (VD: HORN, SUB, FX 2...)" : "New Bus name (e.g. HORN, SUB...)"}
                    value={newBusName}
                    onChange={(e) => {
                      setNewBusName(e.target.value);
                      if (addBusErr) setAddBusErr("");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        const created = onAddCustomBus(newBusName, newBusColor);
                        if (created) {
                          setNewBusName("");
                          setAddBusErr("");
                        } else {
                          setAddBusErr(isVi ? "Tên Bus trống hoặc đã tồn tại." : "Bus name is empty or already exists.");
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="win-btn compact accent-outline"
                    onClick={() => {
                      const created = onAddCustomBus(newBusName, newBusColor);
                      if (created) {
                        setNewBusName("");
                        setAddBusErr("");
                      } else {
                        setAddBusErr(isVi ? "Tên Bus trống hoặc đã tồn tại." : "Bus name is empty or already exists.");
                      }
                    }}
                  >
                    <PlusIcon size={12} /> {isVi ? "Thêm Bus" : "Add Bus"}
                  </button>
                </div>
                {addBusErr && <div className="cfg-inline-warn">{addBusErr}</div>}

                <div className="cfg-bus-list">
                  {busConfigs.map((bus) => (
                    <ConfigBusRow
                      key={bus.id}
                      bus={bus}
                      isVi={isVi}
                      onUpdate={onUpdateBusConfig}
                      onDelete={onDeleteCustomBus}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === "output" && (
            <div className="cfg-group">
              <div>
                <label className="win-field-label" htmlFor="cfg-default-outdir">
                  {isVi
                    ? "Thư mục lưu mặc định (áp dụng cho các phiên Multitrack mới)"
                    : "Default output folder (for new Multitrack sessions)"}
                </label>
                <div className="win-input-group">
                  <input
                    id="cfg-default-outdir"
                    className="win-input"
                    value={settings.mtOutDir}
                    onChange={(e) => onUpdateSettings({ mtOutDir: e.target.value })}
                    placeholder={defaultOutDir}
                  />
                  <button type="button" className="win-btn" onClick={onBrowseOutDir}>
                    <FolderIcon size={14} /> {isVi ? "Chọn..." : "Browse..."}
                  </button>
                  <button
                    type="button"
                    className="win-btn subtle"
                    onClick={() => onUpdateSettings({ mtOutDir: defaultOutDir })}
                  >
                    {isVi ? "Mặc định" : "Default"}
                  </button>
                </div>
              </div>
              <ModalToggleRow
                label={isVi ? "Tạo thư mục con theo tên Project" : "Create Project Subfolder"}
                hint={
                  isVi
                    ? "Tự động tạo thư mục riêng cho từng bài hát khi xuất Multitrack"
                    : "Creates a dedicated folder named after the project"
                }
                checked={settings.mtCreateSubfolder}
                onChange={(v) => onUpdateSettings({ mtCreateSubfolder: v })}
              />
              <ModalToggleRow
                label={isVi ? "Copy file WAV vào thư mục Audio/ mới" : "Copy WAV files into Audio/"}
                hint={
                  isVi
                    ? "Sao chép toàn bộ stem WAV sang thư mục Project mới để tự chứa độc lập"
                    : "Copies all WAV stems into the new project's Audio/ folder"
                }
                checked={settings.mtCopyAudio}
                onChange={(v) => onUpdateSettings({ mtCopyAudio: v })}
              />
            </div>
          )}
        </div>

        <div className="cfg-footer">
          <button type="button" className="win-btn subtle" onClick={onResetDefaults}>
            <ResetIcon size={13} /> {isVi ? "Đặt lại mặc định" : "Reset Defaults"}
          </button>
          <button type="button" className="win-btn accent" onClick={onClose}>
            {isVi ? "Xong" : "Done"}
          </button>
        </div>
      </div>
    </div>
  );
};
