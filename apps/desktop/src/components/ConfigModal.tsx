import React, { useEffect, useRef, useState } from "react";
import { BUS_COLOR_PALETTE } from "../busCatalog";
import { AppSettings, CustomBusConfig, SilenceConfigState } from "../types";
import { ClearIcon, FolderIcon, PlusIcon, ResetIcon, SlidersIcon, TrashIcon } from "./Icons";

interface ConfigModalProps {
  open: boolean;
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
  onUpdate: (
    id: string,
    patch: Partial<Pick<CustomBusConfig, "name" | "hex_color" | "enabled">>
  ) => boolean;
  onDelete: (id: string) => void;
}> = ({ bus, onUpdate, onDelete }) => {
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
        <span className="cfg-bus-badge custom">Tùy chỉnh</span>
      ) : isCatchAll ? (
        <span className="cfg-bus-badge">Mặc định</span>
      ) : null}

      {bus.isCustom ? (
        <button
          type="button"
          className="win-icon-btn cfg-bus-del"
          onClick={() => onDelete(bus.id)}
          title={`Xóa Bus "${bus.name}"`}
          aria-label={`Xóa Bus ${bus.name}`}
        >
          <TrashIcon size={12} />
        </button>
      ) : isCatchAll ? (
        <span className="cfg-bus-locked" title="Bus mặc định chứa các track FX hoặc chưa phân loại">
          Luôn bật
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
      <div className="cfg-modal" role="dialog" aria-modal="true" aria-label="Cấu hình xử lý">
        <div className="cfg-header">
          <div className="cfg-title-wrap">
            <SlidersIcon size={15} className="cfg-title-icon" />
            <h3 className="cfg-title">Cấu hình xử lý</h3>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="win-icon-btn"
            onClick={onClose}
            aria-label="Đóng hộp thoại Cấu hình"
            title="Đóng (Esc)"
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
            Tempo &amp; Cắt im lặng
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "bus"}
            className={`cfg-tab-btn ${tab === "bus" ? "active" : ""}`}
            onClick={() => setTab("bus")}
          >
            Bus &amp; Luồng chạy
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "output"}
            className={`cfg-tab-btn ${tab === "output" ? "active" : ""}`}
            onClick={() => setTab("output")}
          >
            Thư mục xuất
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
                      BPM thủ công (20–300)
                    </label>
                    <input
                      id="cfg-bpm-input"
                      className="win-input"
                      placeholder="Tự động đo"
                      value={s.bpm_override}
                      onChange={(e) => onUpdateSilence({ bpm_override: e.target.value })}
                    />
                    {bpmInvalid && (
                      <div className="cfg-inline-warn">BPM hợp lệ từ 20 đến 300</div>
                    )}
                  </div>
                  <div>
                    <label className="win-field-label" htmlFor="cfg-grid-select">
                      Bám Grid theo nhịp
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
                      <option value="bar">1 Bar (Ô nhịp)</option>
                      <option value="half_bar">1/2 Bar</option>
                      <option value="beat">1 Beat (Phách)</option>
                      <option value="half_beat">1/2 Beat</option>
                      <option value="off">Tắt (Tự do)</option>
                    </select>
                  </div>
                </div>
                <ModalToggleRow
                  label="Tự động đo BPM nếu project đang ở tempo mặc định (120 / 130 BPM)"
                  checked={s.auto_tempo}
                  onChange={(v) => onUpdateSilence({ auto_tempo: v })}
                />
              </div>

              <div className="cfg-group">
                <div className="cfg-silence-head">
                  <ModalToggleRow
                    label="Cắt khoảng im lặng, tạo Fade In/Out & gom đầu cắt theo nhóm"
                    checked={s.enabled}
                    onChange={(v) => onUpdateSilence({ enabled: v })}
                  />
                  {s.preset === "custom" && (
                    <span className="win-pill accent cfg-custom-pill">Tùy chỉnh</span>
                  )}
                </div>

                <div className={`cfg-silence-fields ${!s.enabled ? "disabled" : ""}`}>
                  <div className="cfg-preset-grid">
                    {(["natural", "standard", "tight"] as const).map((key) => (
                      <button
                        key={key}
                        type="button"
                        disabled={!s.enabled}
                        className={`cfg-preset-card ${s.preset === key ? "active" : ""}`}
                        onClick={() => onUpdateSilence(PRESETS[key].values)}
                      >
                        <span className="cfg-preset-name">{PRESETS[key].label}</span>
                        <span className="cfg-preset-desc">{PRESETS[key].desc}</span>
                      </button>
                    ))}
                  </div>

                  <div className="cfg-grid-3">
                    <div>
                      <label className="win-field-label" htmlFor="cfg-thresh">Ngưỡng (dB)</label>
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
                      <label className="win-field-label" htmlFor="cfg-minsil">Im lặng tối thiểu (s)</label>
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
                      <label className="win-field-label" htmlFor="cfg-align">Gom đầu nhóm (s)</label>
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
                    Gom mốc IN/OUT cùng Bus • IN lùi floor, OUT tiến ceil theo Grid • Ghi native DAW fade.
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === "bus" && (
            <>
              <div className="cfg-group">
                <ModalToggleRow
                  label="Tô màu track con theo màu Bus"
                  hint="Tự đồng bộ màu sắc cho toàn bộ track nằm trong mỗi Bus"
                  checked={settings.colorChildren}
                  onChange={(v) => onUpdateSettings({ colorChildren: v })}
                />
                <ModalToggleRow
                  label="Tự động tạo Marker cấu trúc bài nhạc"
                  hint="Phân tích đa track tạo Marker INTRO, VERSE, PRE, CHORUS, POST, BRIDGE, FINAL CHORUS, OUTRO bám Bar Grid"
                  checked={settings.detectMarkers}
                  onChange={(v) => onUpdateSettings({ detectMarkers: v })}
                />
                <ModalToggleRow
                  label="Gom Vocal vào VOCAL BUS"
                  hint="Mặc định gom vào VOCAL BUS; tắt nếu dự án chỉ có 1 track Vocal lẻ"
                  checked={settings.groupVocals}
                  onChange={(v) => onUpdateSettings({ groupVocals: v })}
                />
                <ModalToggleRow
                  label="Ghi đè trực tiếp file project gốc (.bak)"
                  hint="Chỉ áp dụng khi Sắp xếp Project — luôn tạo bản sao lưu .bak trước khi ghi đè"
                  dangerHint={settings.overwriteExisting}
                  checked={settings.overwriteExisting}
                  onChange={(v) => onUpdateSettings({ overwriteExisting: v })}
                />
                <ModalToggleRow
                  label="Chạy nhanh 1-click khi kéo thả"
                  hint="Tự xử lý ngay khi thả file/thư mục từ Explorer (bỏ qua bước xem trước Bus)"
                  checked={settings.quickRunOnDrop}
                  onChange={(v) => onUpdateSettings({ quickRunOnDrop: v })}
                />
              </div>

              <div className="cfg-group">
                <div className="cfg-bus-head">
                  <div>
                    <div className="insp-section-title">Danh sách Bus &amp; Màu sắc</div>
                    <div className="cfg-dsp-note">
                      Đang bật {busConfigs.filter((b) => b.enabled !== false).length} nhóm • Bus trống sẽ tự ẩn trên bảng kéo thả
                    </div>
                  </div>
                  <button
                    type="button"
                    className="win-link-btn"
                    onClick={onResetBusConfigs}
                    title="Khôi phục tên và màu mặc định cho các Bus"
                  >
                    Đặt lại Bus
                  </button>
                </div>

                <div className="cfg-bus-add-row">
                  <label
                    className="cfg-color-swatch"
                    style={{ backgroundColor: newBusColor }}
                    title={`Chọn màu cho Bus mới (${newBusColor})`}
                  >
                    <input
                      type="color"
                      className="cfg-color-native"
                      aria-label="Chọn màu cho Bus mới"
                      value={newBusColor}
                      onChange={(e) => setNewBusColor(e.target.value.toUpperCase())}
                    />
                  </label>
                  <input
                    type="text"
                    className="win-input compact"
                    placeholder="Tên Bus mới (VD: HORN, SUB, FX 2...)"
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
                          setAddBusErr("Tên Bus trống hoặc đã tồn tại.");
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
                        setAddBusErr("Tên Bus trống hoặc đã tồn tại.");
                      }
                    }}
                  >
                    <PlusIcon size={12} /> Thêm Bus
                  </button>
                </div>
                {addBusErr && <div className="cfg-inline-warn">{addBusErr}</div>}

                <div className="cfg-bus-list">
                  {busConfigs.map((bus) => (
                    <ConfigBusRow
                      key={bus.id}
                      bus={bus}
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
                  Thư mục lưu mặc định (áp dụng cho các phiên Multitrack mới)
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
                    <FolderIcon size={14} /> Chọn...
                  </button>
                  <button
                    type="button"
                    className="win-btn subtle"
                    onClick={() => onUpdateSettings({ mtOutDir: defaultOutDir })}
                  >
                    Mặc định
                  </button>
                </div>
              </div>
              <ModalToggleRow
                label="Tạo thư mục con theo tên Project"
                hint="Tự động tạo thư mục riêng cho từng bài hát khi xuất Multitrack"
                checked={settings.mtCreateSubfolder}
                onChange={(v) => onUpdateSettings({ mtCreateSubfolder: v })}
              />
              <ModalToggleRow
                label="Copy file WAV vào thư mục Audio/ mới"
                hint="Sao chép toàn bộ stem WAV sang thư mục Project mới để tự chứa độc lập"
                checked={settings.mtCopyAudio}
                onChange={(v) => onUpdateSettings({ mtCopyAudio: v })}
              />
            </div>
          )}
        </div>

        <div className="cfg-footer">
          <button type="button" className="win-btn subtle" onClick={onResetDefaults}>
            <ResetIcon size={13} /> Đặt lại mặc định
          </button>
          <button type="button" className="win-btn accent" onClick={onClose}>
            Xong
          </button>
        </div>
      </div>
    </div>
  );
};
