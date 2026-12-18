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
  const precedenceTip = isVi
    ? "Thứ tự ưu tiên: BPM thủ công (20–300) > Tempo gốc của Project (nếu không phải 120/130 mặc định) > Tự động đo từ WAV."
    : "Precedence rule: Valid Manual BPM Override (20–300) > Project Tempo (unless factory default 120/130 with Auto-Detect enabled) > Audio Detection.";

  return (
    <div className="st-cat-stack">
      <div className="st-status-banner">
        <span className="st-status-dot ok" />
        <span>
          <strong>
            {isVi ? "Nguồn BPM hiệu lực:" : "Effective BPM source:"} {effectiveSource}
            {effectiveValue !== null ? ` (${effectiveValue} BPM)` : ""}
          </strong>
        </span>
        <span className="st-help-tip" tabIndex={0} aria-label={precedenceTip} data-tip={precedenceTip}>
          ?
        </span>
      </div>

      <section className="st-group">
        <h3 className="st-group-title">{isVi ? "Thiết lập Tempo" : "Tempo Configuration"}</h3>
        <div className="st-param-grid-2">
          <ToggleSettingRow
            id="autoTempo"
            label={isVi ? "Tự đo BPM (khi ở 120 / 130)" : "Auto-detect BPM (120 / 130)"}
            description={
              isVi
                ? "Tự đo BPM từ WAV khi project đang ở tempo mặc định 120 hoặc 130 BPM."
                : "Detects BPM from WAV stems when project is at factory default 120/130 BPM."
            }
            checked={s.auto_tempo}
            highlighted={highlightedId === "autoTempo"}
            onChange={(v) => onUpdateSilence({ auto_tempo: v }, true)}
          />

          <SettingRow
            id="bpmOverride"
            label={isVi ? "BPM thủ công" : "Manual BPM"}
            unit="20–300"
            description={
              isVi
                ? "Hỗ trợ số thập phân (VD 92.5). Để trống để dùng tempo tự động/project."
                : "Supports decimals (e.g. 92.5). Leave blank to use Project or Detected tempo."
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
                  {isVi ? "Xóa" : "Clear"}
                </button>
              )}
            </div>
          </SettingRow>
        </div>
      </section>
    </div>
  );
};
