import React from "react";
import { validateBpmOverride } from "../../settings/settingsValidation";
import { AppSettings, SilenceConfigState } from "../../types";
import { SettingRow, ToggleSettingRow } from "./SettingRow";

interface TempoSettingsProps {
  settings: AppSettings;
  projectBpm: number | null;
  detectedBpm: number | null;
  highlightedId: string | null;
  onUpdateSilence: (patch: Partial<SilenceConfigState>, immediate?: boolean) => void;
}

export const TempoSettings: React.FC<TempoSettingsProps> = ({
  settings,
  projectBpm,
  detectedBpm,
  highlightedId,
  onUpdateSilence,
}) => {
  const isVi = settings.system.general.language === "vi-VN";
  const s = settings.silence;
  const bpmCheck = validateBpmOverride(s.bpm_override);

  const effectiveSource = bpmCheck.value !== null
    ? isVi ? "Thủ công (Manual Override)" : "Manual Override"
    : projectBpm !== null
    ? isVi ? "Từ Project DAW" : "Project Tempo"
    : detectedBpm !== null
    ? isVi ? "Đo tự động từ Audio" : "Detected from Audio"
    : isVi ? "Chờ nạp Project / Audio" : "Pending Project / Audio";

  const effectiveValue = bpmCheck.value ?? projectBpm ?? detectedBpm;

  return (
    <div className="st-cat-stack">
      <div className="st-status-banner">
        <span className="st-status-dot ok" />
        <div>
          <strong>
            {isVi ? "Nguồn BPM hiệu lực:" : "Effective BPM source:"} {effectiveSource}
            {effectiveValue !== null ? ` (${effectiveValue} BPM)` : ""}
          </strong>
          <div className="st-row-desc" style={{ marginTop: 2 }}>
            {isVi
              ? "Thứ tự ưu tiên: BPM thủ công (20–300) > Tempo gốc của Project (nếu không phải 120/130 mặc định) > Tự động đo từ WAV."
              : "Precedence rule: Valid Manual BPM Override (20–300) > Project Tempo (unless factory default 120/130 with Auto-Detect enabled) > Audio Detection."}
          </div>
        </div>
      </div>

      <section className="st-group">
        <h3 className="st-group-title">{isVi ? "Thiết lập Tempo" : "Tempo Configuration"}</h3>
        <ToggleSettingRow
          id="autoTempo"
          label={
            isVi
              ? "Tự động đo BPM khi Project đang ở tempo mặc định (120 / 130 BPM)"
              : "Auto-detect tempo when project is at factory default (120 / 130 BPM)"
          }
          description={
            isVi
              ? "Khi project chưa cài tempo thật (còn 120/130 BPM), Porgan tự phân tích WAV để cập nhật tempo chính xác."
              : "Automatically analyzes WAV stems to determine song tempo when the source project still uses 120 or 130 BPM."
          }
          checked={s.auto_tempo}
          highlighted={highlightedId === "autoTempo"}
          onChange={(v) => onUpdateSilence({ auto_tempo: v }, true)}
        />

        <SettingRow
          id="bpmOverride"
          label={isVi ? "Ghi đè BPM thủ công" : "Manual BPM override"}
          unit="20–300 BPM"
          description={
            isVi
              ? "Nhập số thập phân (VD: 92.5 hoặc 128). Để trống để dùng tempo của Project hoặc kết quả đo tự động."
              : "Supports decimal BPM values (e.g. 92.5 or 128). Leave blank to use Project or Detected tempo."
          }
          error={bpmCheck.error}
          highlighted={highlightedId === "bpmOverride"}
        >
          <div className="st-inline-actions">
            <input
              type="text"
              inputMode="decimal"
              className={`win-input st-num-input ${bpmCheck.error ? "invalid" : ""}`}
              aria-label="Manual BPM override"
              placeholder={isVi ? "Tự động" : "Auto"}
              value={s.bpm_override}
              onChange={(e) => onUpdateSilence({ bpm_override: e.target.value }, false)}
            />
            {s.bpm_override.trim() !== "" && (
              <button
                type="button"
                className="win-btn compact"
                onClick={() => onUpdateSilence({ bpm_override: "" }, true)}
              >
                {isVi ? "Dùng tempo tự động/project" : "Use detected/project tempo"}
              </button>
            )}
          </div>
        </SettingRow>
      </section>

      <div className="st-info-card">
        <div className="st-info-card-title">
          {isVi ? "Phân tích Key & Camelot" : "Key & Camelot Detection"}
        </div>
        <p className="st-info-card-body">
          {isVi
            ? "Porgan tự động đo tông nhạc (Key), mã Camelot và tần số chuẩn A4 khi nạp WAV. Kết quả hiển thị trực tiếp trên thanh thông số workspace."
            : "Porgan automatically analyzes musical Key, Camelot wheel notation, and A4 reference tuning when loading WAV stems, displaying results in the workspace header."}
        </p>
      </div>
    </div>
  );
};
