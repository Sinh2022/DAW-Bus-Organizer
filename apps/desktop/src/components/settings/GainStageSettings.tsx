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
    ? "Auto Gain-Staging chỉ điều chỉnh Clip Gain chuẩn bị trước khi mix (pre-mix), không phải mastering limiter và không thay thế cân bằng fader."
    : "Auto Gain-Staging adjusts pre-mix Clip Gain only. It is not a mastering limiter or a substitute for mix balancing.";

  return (
    <div className="st-cat-stack">
      <section className="st-group" data-setting-id="gainstageBasic">
        <div className="st-row-label-line">
          <h3 className="st-group-title">{isVi ? "Tham số cơ bản" : "Basic Gain-Staging Defaults"}</h3>
          <span className="st-help-tip" tabIndex={0} aria-label={gsWarnTip} data-tip={gsWarnTip}>
            ?
          </span>
        </div>

        <SettingRow
          label={isVi ? "Mục tiêu độ lớn trung bình (0 VU)" : "Average level target (0 VU)"}
          unit="LUFS (-36 to -6)"
          description={
            isVi
              ? "Mục tiêu Integrated Loudness cho các nhạc cụ bền tiếng (Bass, Piano, Pad, Vocal, Strings). Chuẩn analog 0 VU = -18 LUFS."
              : "Target Integrated Loudness for sustained tracks (Bass, Piano, Pads, Vocals, Strings). Classic 0 VU calibration = -18 LUFS."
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
          label={isVi ? "Mục tiêu đỉnh transient (Peak)" : "Transient peak target"}
          unit="dBFS (-24 to 0)"
          description={
            isVi
              ? "Mục tiêu Sample Peak cho nhạc cụ gõ/transient mạnh (Kick, Snare, Hi-hat, Percussion). Mặc định -8 dBFS."
              : "Sample peak target for percussive/transient tracks (Kick, Snare, Hi-hat, Percussion). Default is -8 dBFS."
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
          label={isVi ? "Trần giới hạn đỉnh (Peak Ceiling)" : "Peak ceiling"}
          unit="dBFS (-12 to 0)"
          description={
            isVi
              ? "Giới hạn an toàn tối đa cho mọi đoạn sau khi cộng/trừ Clip Gain để tránh clipping. Không được nhỏ hơn Transient peak target."
              : "Maximum allowed sample peak after applying clip gain to prevent clipping. Must be greater than or equal to Transient peak target."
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
          label={isVi ? "Cửa sổ đo (Measurement Window)" : "Measurement window"}
          description={
            isVi
              ? "Chia đoạn đo theo 8 Bar, 4 Bar hoặc cả Section (0 = Full Section)."
              : "Subdivide each song section into 8-bar, 4-bar, or Full Section (0) measurement windows."
          }
          error={errs.window_bars}
        >
          <select
            className="win-select"
            aria-label="Measurement window"
            value={g.window_bars}
            onChange={(e) => onUpdateGainStage({ window_bars: Number(e.target.value) }, true)}
          >
            <option value={8}>{isVi ? "8 Bar (Pattern)" : "8 Bars (Pattern)"}</option>
            <option value={4}>{isVi ? "4 Bar" : "4 Bars"}</option>
            <option value={0}>{isVi ? "0 = Cả Section (Full Section)" : "0 = Full Section"}</option>
          </select>
        </SettingRow>

        <ToggleSettingRow
          label={isVi ? "Chống cắt giữa nốt ngân (Phrase-Safe)" : "Protect sustained phrases (Phrase-Safe)"}
          description={
            isVi
              ? "Dịch điểm cắt sang khoảng thở tự nhiên hoặc giữ nguyên câu nhạc nếu nốt ngân liên tục."
              : "Shifts split points to natural breaths/dips or holds continuous sustained phrases together without mid-note cuts."
          }
          checked={g.phrase_safe}
          onChange={(v) => onUpdateGainStage({ phrase_safe: v }, true)}
        />
      </section>

      <AdvancedExpander
        title={isVi ? "Tham số nâng cao (Gain-Staging)" : "Advanced Gain-Staging Parameters"}
        summary={`Min Δ ${g.min_gain_diff_db} dB • Hold ${g.phrase_hold_diff_db} dB • Fade ${g.fade_ms} ms`}
      >
        <SettingRow
          id="gainstageAdvanced"
          label={isVi ? "Chênh lệch Gain tối thiểu (min_gain_diff_db)" : "Minimum gain change (min_gain_diff_db)"}
          unit="dB (0–12)"
          description={
            isVi
              ? "Hai đoạn liền kề có chênh lệch nhỏ hơn ngưỡng này sẽ được gộp lại, tránh cắt clip vụn không cần thiết."
              : "Adjacent segments with gain differences smaller than this threshold are merged to avoid unnecessary clip splits."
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
          label={isVi ? "Ngưỡng giữ câu ngân (phrase_hold_diff_db)" : "Phrase hold threshold (phrase_hold_diff_db)"}
          unit="dB (0–18)"
          description={
            isVi
              ? "Khi bật Phrase-Safe, các câu nhạc ngân liên tục sẽ không bị cắt đôi nếu chênh lệch dB nhỏ hơn ngưỡng này."
              : "When Phrase-Safe is enabled, unbroken sustained phrases are merged across boundaries unless gain differs by at least this amount."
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
          label={isVi ? "Fade tại điểm cắt Clip Gain (fade_ms)" : "Clip boundary fade (fade_ms)"}
          unit="ms (0–200)"
          description={
            isVi
              ? "Tạo micro-fade chống click tại ranh giới hai clip có mức Gain khác nhau (kết hợp bắt điểm zero-crossing)."
              : "Anti-click fade applied at internal gain-stage split boundaries (combined with zero-crossing snap). Set 0 to disable."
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
      </AdvancedExpander>
    </div>
  );
};
