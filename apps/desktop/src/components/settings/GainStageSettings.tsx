import React from "react";
import { validateGainStageConfig } from "../../settings/settingsValidation";
import { AppSettings, GainStageConfigState } from "../../types";
import { AdvancedExpander, SafeNumberInput, SettingRow, ToggleSettingRow } from "./SettingRow";

interface GainStageSettingsProps {
  settings: AppSettings;
  highlightedId: string | null;
  onUpdateGainStage: (patch: Partial<GainStageConfigState>, immediate?: boolean) => void;
}

export const GainStageSettings: React.FC<GainStageSettingsProps> = ({
  settings,
  highlightedId,
  onUpdateGainStage,
}) => {
  const isVi = settings.system.general.language === "vi-VN";
  const g = settings.gainstage;
  const errs = validateGainStageConfig(g);

  const gsWarnTip = isVi
    ? "Chỉ điều chỉnh Clip Gain chuẩn bị trước khi mix (pre-mix), không thay thế limiter hay cân bằng fader."
    : "Adjusts pre-mix Clip Gain only; not a mastering limiter or mix-balance substitute.";

  return (
    <div className="st-cat-stack">
      <section className="st-group" data-setting-id="gainstageBasic">
        <div className="st-row-label-line">
          <h3 className="st-group-title">{isVi ? "Tham số chuẩn hóa" : "Targets & Window"}</h3>
          <span className="st-help-tip" tabIndex={0} aria-label={gsWarnTip} data-tip={gsWarnTip}>
            ?
          </span>
        </div>

        <div className="st-param-grid-2">
          <SettingRow
            label="0 VU Target"
            unit="LUFS"
            description={
              isVi
                ? "Mục tiêu Integrated Loudness cho track bền tiếng (chuẩn 0 VU = -18 LUFS)."
                : "Integrated Loudness target for sustained tracks (0 VU = -18 LUFS)."
            }
            error={errs.target_lufs}
            highlighted={highlightedId === "gainstageBasic"}
          >
            <SafeNumberInput
              value={g.target_lufs}
              min={-36}
              max={-6}
              step={0.5}
              ariaLabel="Target LUFS"
              onCommit={(v) => onUpdateGainStage({ target_lufs: v }, false)}
            />
          </SettingRow>

          <SettingRow
            label="Transient Peak"
            unit="dBFS"
            description={
              isVi
                ? "Mục tiêu Sample Peak cho nhạc cụ gõ/transient mạnh (Drum, Perc)."
                : "Sample peak target for percussive/transient tracks (Drum, Perc)."
            }
            error={errs.target_peak_db || errs.peak_ceiling_relation}
          >
            <SafeNumberInput
              value={g.target_peak_db}
              min={-24}
              max={0}
              step={0.5}
              ariaLabel="Transient peak target dBFS"
              onCommit={(v) => onUpdateGainStage({ target_peak_db: v }, false)}
            />
          </SettingRow>

          <SettingRow
            label="Peak Ceiling"
            unit="dBFS"
            description={
              isVi
                ? "Trần an toàn tối đa sau cộng/trừ Clip Gain (phải ≥ Transient Peak)."
                : "Safety peak ceiling after clip gain (must be ≥ Transient Peak)."
            }
            error={errs.peak_ceiling_db || errs.peak_ceiling_relation}
          >
            <SafeNumberInput
              value={g.peak_ceiling_db}
              min={-12}
              max={0}
              step={0.5}
              ariaLabel="Peak ceiling dBFS"
              onCommit={(v) => onUpdateGainStage({ peak_ceiling_db: v }, false)}
            />
          </SettingRow>

          <SettingRow
            label={isVi ? "Cửa sổ đo" : "Window"}
            error={errs.window_bars}
          >
            <select
              className="win-select"
              aria-label="Measurement window"
              value={g.window_bars}
              onChange={(e) => onUpdateGainStage({ window_bars: Number(e.target.value) }, true)}
            >
              <option value={8}>8 Bars</option>
              <option value={4}>4 Bars</option>
              <option value={0}>{isVi ? "0 = Cả Section" : "0 = Full Section"}</option>
            </select>
          </SettingRow>
        </div>

        <ToggleSettingRow
          label={isVi ? "Chống cắt giữa nốt (Phrase-Safe)" : "Phrase-Safe"}
          description={
            isVi
              ? "Dịch điểm cắt sang khoảng thở tự nhiên hoặc giữ câu ngân dài không bị cắt đôi."
              : "Shifts cuts to natural breaths/dips and keeps continuous phrases unbroken."
          }
          checked={g.phrase_safe}
          onChange={(v) => onUpdateGainStage({ phrase_safe: v }, true)}
        />
      </section>

      <AdvancedExpander
        title={isVi ? "Nâng cao" : "Advanced"}
        summary={`Min Δ ${g.min_gain_diff_db} dB • Hold ${g.phrase_hold_diff_db} dB • Fade ${g.fade_ms} ms`}
      >
        <div className="st-param-grid-3">
          <SettingRow
            id="gainstageAdvanced"
            label="Min Gain Δ"
            unit="dB"
            description={
              isVi
                ? "Gộp các đoạn liền kề có chênh lệch nhỏ hơn ngưỡng này (min_gain_diff_db)."
                : "Merges adjacent segments below this dB delta (min_gain_diff_db)."
            }
            error={errs.min_gain_diff_db}
            highlighted={highlightedId === "gainstageAdvanced"}
          >
            <SafeNumberInput
              value={g.min_gain_diff_db}
              min={0}
              max={12}
              step={0.5}
              ariaLabel="Minimum gain change dB"
              onCommit={(v) => onUpdateGainStage({ min_gain_diff_db: v }, false)}
            />
          </SettingRow>

          <SettingRow
            label="Phrase Hold Δ"
            unit="dB"
            description={
              isVi
                ? "Khi bật Phrase-Safe, giữ liền câu ngân nếu chênh lệch nhỏ hơn ngưỡng này."
                : "Holds continuous phrases together unless gain delta exceeds this threshold."
            }
            error={errs.phrase_hold_diff_db}
          >
            <SafeNumberInput
              value={g.phrase_hold_diff_db}
              min={0}
              max={18}
              step={0.5}
              ariaLabel="Phrase hold threshold dB"
              onCommit={(v) => onUpdateGainStage({ phrase_hold_diff_db: v }, false)}
            />
          </SettingRow>

          <SettingRow
            label="Boundary Fade"
            unit="ms"
            description={
              isVi
                ? "Micro-fade chống click tại điểm chia clip Gain (0 để tắt)."
                : "Anti-click fade at internal clip-gain boundaries (0 disables)."
            }
            error={errs.fade_ms}
          >
            <SafeNumberInput
              value={g.fade_ms}
              min={0}
              max={200}
              step={1}
              ariaLabel="Clip boundary fade ms"
              onCommit={(v) => onUpdateGainStage({ fade_ms: v }, false)}
            />
          </SettingRow>
        </div>
      </AdvancedExpander>
    </div>
  );
};
