import React, { useState } from "react";
import { AppSettings, SilenceConfigState } from "../types";
import { ChevronIcon } from "./Icons";

interface InspectorPanelProps {
  mode: "existing" | "multitrack";
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateSilence: (patch: Partial<SilenceConfigState>) => void;
}

const PRESETS: Record<
  "natural" | "standard" | "tight",
  { label: string; desc: string; values: Partial<SilenceConfigState> }
> = {
  natural: {
    label: "Tự nhiên",
    desc: "-65dB • 5s • Fade 20/40ms",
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
    desc: "-60dB • 4s • Fade 15/30ms",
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
    desc: "-54dB • 2s • Fade 10/20ms",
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

const ToggleRow: React.FC<{
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}> = ({ label, hint, checked, onChange }) => (
  <label className="win-toggle-row">
    <div className="win-toggle-text">
      <span className="win-toggle-label">{label}</span>
      {hint && <span className="win-toggle-hint">{hint}</span>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`win-switch ${checked ? "on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="win-switch-thumb" />
    </button>
  </label>
);

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  mode,
  settings,
  onUpdateSettings,
  onUpdateSilence,
}) => {
  const [advOpen, setAdvOpen] = useState(false);
  const s = settings.silence;

  return (
    <aside className="win-inspector">
      {/* Quick Run Switch */}
      <div className="win-card insp-card">
        <div className="insp-section-title">Luồng kéo thả</div>
        <ToggleRow
          label="Chạy nhanh 1-click"
          hint="Tự xử lý ngay khi thả file, không dừng ở Bus Preview"
          checked={settings.quickRunOnDrop}
          onChange={(v) => onUpdateSettings({ quickRunOnDrop: v })}
        />
      </div>

      {/* Tempo & Grid */}
      <div className="win-card insp-card">
        <div className="insp-section-title">Tempo &amp; Grid</div>
        {mode === "existing" && (
          <ToggleRow
            label="Tự đo BPM mặc định"
            hint="Tự đo nếu đang ở 120 / 130 BPM"
            checked={s.auto_tempo}
            onChange={(v) => onUpdateSilence({ auto_tempo: v })}
          />
        )}
        <div className="insp-grid-2">
          <div>
            <label className="win-field-label">BPM thủ công</label>
            <input
              className="win-input"
              placeholder="Tự động"
              value={s.bpm_override}
              onChange={(e) => onUpdateSilence({ bpm_override: e.target.value })}
            />
          </div>
          <div>
            <label className="win-field-label">Bám Grid</label>
            <select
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
      </div>

      {/* Silence Cut & Fade */}
      <div className="win-card insp-card">
        <ToggleRow
          label="Cắt im lặng &amp; Fade"
          hint="Gom đầu cắt bằng nhau theo nhóm nhạc cụ"
          checked={s.enabled}
          onChange={(v) => onUpdateSilence({ enabled: v })}
        />

        {s.enabled && (
          <>
            <div className="insp-presets">
              {(["natural", "standard", "tight"] as const).map((key) => (
                <button
                  key={key}
                  className={`insp-preset-btn ${s.preset === key ? "active" : ""}`}
                  title={PRESETS[key].desc}
                  onClick={() => onUpdateSilence(PRESETS[key].values)}
                >
                  {PRESETS[key].label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="win-expander-btn"
              onClick={() => setAdvOpen(!advOpen)}
            >
              <span>Thông số nâng cao</span>
              <ChevronIcon size={13} rotated={advOpen} />
            </button>

            {advOpen && (
              <div className="insp-adv-grid">
                <div>
                  <label className="win-field-label">Ngưỡng (dB)</label>
                  <input
                    type="number"
                    className="win-input"
                    value={s.threshold_db}
                    onChange={(e) =>
                      onUpdateSilence({ threshold_db: Number(e.target.value) || -60, preset: "custom" })
                    }
                  />
                </div>
                <div>
                  <label className="win-field-label">Im lặng (s)</label>
                  <input
                    type="number"
                    step="0.5"
                    className="win-input"
                    value={s.min_silence_sec}
                    onChange={(e) =>
                      onUpdateSilence({ min_silence_sec: Number(e.target.value) || 4.0, preset: "custom" })
                    }
                  />
                </div>
                <div>
                  <label className="win-field-label">Fade In (ms)</label>
                  <input
                    type="number"
                    className="win-input"
                    value={s.fade_in_ms}
                    onChange={(e) =>
                      onUpdateSilence({ fade_in_ms: Number(e.target.value) || 15, preset: "custom" })
                    }
                  />
                </div>
                <div>
                  <label className="win-field-label">Fade Out (ms)</label>
                  <input
                    type="number"
                    className="win-input"
                    value={s.fade_out_ms}
                    onChange={(e) =>
                      onUpdateSilence({ fade_out_ms: Number(e.target.value) || 30, preset: "custom" })
                    }
                  />
                </div>
                <div className="insp-span-2">
                  <label className="win-field-label">Cửa sổ gom đầu nhóm (s)</label>
                  <input
                    type="number"
                    step="0.5"
                    className="win-input"
                    value={s.align_window_sec}
                    onChange={(e) =>
                      onUpdateSilence({ align_window_sec: Number(e.target.value) || 4.0, preset: "custom" })
                    }
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bus & Color Options */}
      <div className="win-card insp-card">
        <div className="insp-section-title">Tùy chọn Bus</div>
        <ToggleRow
          label="Tô màu track theo Bus"
          checked={settings.colorChildren}
          onChange={(v) => onUpdateSettings({ colorChildren: v })}
        />
        <ToggleRow
          label="Gom Vocal vào VOCAL BUS"
          hint="Mặc định để Vocal ở ngoài cùng"
          checked={settings.groupVocals}
          onChange={(v) => onUpdateSettings({ groupVocals: v })}
        />
        {mode === "existing" && (
          <ToggleRow
            label="Ghi đè file gốc (.bak)"
            hint="Tự sao lưu file gốc trước khi ghi"
            checked={settings.overwriteExisting}
            onChange={(v) => onUpdateSettings({ overwriteExisting: v })}
          />
        )}
      </div>
    </aside>
  );
};
