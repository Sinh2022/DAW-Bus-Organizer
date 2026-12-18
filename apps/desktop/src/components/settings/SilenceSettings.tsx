import React from "react";
import { SILENCE_PRESETS } from "../../settings/settingsDefaults";
import { validateSilenceConfig } from "../../settings/settingsValidation";
import { AppSettings, SilenceConfigState } from "../../types";
import { AdvancedExpander, SafeNumberInput, SettingRow, ToggleSettingRow } from "./SettingRow";

interface SilenceSettingsProps {
  settings: AppSettings;
  highlightedId: string | null;
  onUpdateSilence: (patch: Partial<SilenceConfigState>, immediate?: boolean) => void;
}

export const SilenceSettings: React.FC<SilenceSettingsProps> = ({
  settings,
  highlightedId,
  onUpdateSilence,
}) => {
  const isVi = settings.system.general.language === "vi-VN";
  const s = settings.silence;
  const errs = validateSilenceConfig(s);

  return (
    <div className="st-cat-stack">
      <section className="st-group">
        <ToggleSettingRow
          id="silenceEnabled"
          label={isVi ? "Bật tính năng cắt khoảng im lặng" : "Enable silence cutting"}
          description={
            isVi
              ? "Tự động cắt bỏ các đoạn im lặng dài, gom đầu cắt theo nhóm Bus, bám Grid và tạo Fade In/Out."
              : "Trim silent regions, align IN/OUT cuts across tracks in the same Bus, snap to musical grid, and apply native DAW fades."
          }
          checked={s.enabled}
          highlighted={highlightedId === "silenceEnabled"}
          onChange={(v) => onUpdateSilence({ enabled: v }, true)}
        />
      </section>

      <div className={!s.enabled ? "st-disabled-block" : ""}>
        <section className="st-group">
          <div className="st-group-head-row">
            <div>
              <h3 className="st-group-title">{isVi ? "Preset cắt im lặng" : "Silence Presets"}</h3>
              <p className="st-row-desc">
                {isVi
                  ? "Chỉnh bất kỳ tham số nào bên dưới sẽ tự động chuyển sang chế độ Custom."
                  : "Editing any parameter below switches the active preset to Custom."}
              </p>
            </div>
            {s.preset === "custom" && (
              <span className="win-pill accent">{isVi ? "Tùy chỉnh (Custom)" : "Custom"}</span>
            )}
          </div>

          <div className="cfg-preset-grid">
            {(["natural", "standard", "tight"] as const).map((key) => {
              const p = SILENCE_PRESETS[key];
              return (
                <button
                  key={key}
                  type="button"
                  disabled={!s.enabled}
                  className={`cfg-preset-card ${s.preset === key ? "active" : ""}`}
                  onClick={() => onUpdateSilence(p.values, true)}
                >
                  <span className="cfg-preset-name">{isVi ? p.labelVi : p.label}</span>
                  <span className="cfg-preset-desc">{p.desc}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="st-group" data-setting-id="silenceParams">
          <h3 className="st-group-title">
            {isVi ? "Tham số phát hiện & Bám Grid" : "Detection, Alignment & Fades"}
          </h3>

          <SettingRow
            label={isVi ? "Ngưỡng im lặng (Threshold)" : "Silence threshold"}
            unit="dB (-96 to -10)"
            description={
              isVi
                ? "Mức ít âm hơn (VD -54 dB) cắt mạnh hơn; mức âm sâu hơn (VD -65 dB) bảo toàn đuôi reverb, cymbal và strings ngân nhẹ."
                : "Less negative values (e.g. -54 dB) trim more aggressively; lower values (e.g. -65 dB) protect soft reverb tails, cymbals, and sustained pads."
            }
            error={errs.threshold_db}
            highlighted={highlightedId === "silenceParams"}
          >
            <SafeNumberInput
              value={s.threshold_db}
              min={-96}
              max={-10}
              step={1}
              disabled={!s.enabled}
              ariaLabel="Silence threshold dB"
              onCommit={(v) => onUpdateSilence({ threshold_db: v, preset: "custom" }, false)}
            />
          </SettingRow>

          <SettingRow
            label={isVi ? "Thời lượng im lặng tối thiểu" : "Minimum silence duration"}
            unit="sec (0.2–60)"
            description={
              isVi
                ? "Khoảng nghỉ ngắn hơn giá trị này sẽ không bị cắt, tránh cắt vụn giữa các câu nhạc."
                : "Gaps shorter than this duration are preserved to avoid chopping natural musical phrasing."
            }
            error={errs.min_silence_sec}
          >
            <SafeNumberInput
              value={s.min_silence_sec}
              min={0.2}
              max={60}
              step={0.5}
              disabled={!s.enabled}
              ariaLabel="Minimum silence duration seconds"
              onCommit={(v) => onUpdateSilence({ min_silence_sec: v, preset: "custom" }, false)}
            />
          </SettingRow>

          <SettingRow
            label={isVi ? "Cửa sổ gom đầu nhóm (Group Alignment)" : "Group alignment window"}
            unit="sec (0–30)"
            description={
              isVi
                ? "Gom điểm IN/OUT của các track cùng Bus nằm trong khoảng thời gian này (tách biệt với bước bám Grid). Đặt 0 để tắt gom nhóm."
                : "Aligns IN/OUT cut boundaries among tracks in the same Bus (separate from Grid Snap). Set 0 to disable cross-track alignment."
            }
            error={errs.align_window_sec}
          >
            <SafeNumberInput
              value={s.align_window_sec}
              min={0}
              max={30}
              step={0.5}
              disabled={!s.enabled}
              ariaLabel="Group alignment window seconds"
              onCommit={(v) => onUpdateSilence({ align_window_sec: v, preset: "custom" }, false)}
            />
          </SettingRow>

          <SettingRow
            label={isVi ? "Bám Grid theo nhịp" : "Musical grid snap"}
            description={
              isVi
                ? "Lượng tử hóa điểm cắt: điểm IN lùi về trước (floor), điểm OUT tiến ra sau (ceil) theo nhịp bài hát."
                : "Quantizes cut positions to musical subdivisions (IN floors earlier, OUT ceils later)."
            }
          >
            <select
              className="win-select"
              aria-label="Musical grid snap"
              disabled={!s.enabled}
              value={s.grid_snap}
              onChange={(e) =>
                onUpdateSilence(
                  { grid_snap: e.target.value as SilenceConfigState["grid_snap"], preset: "custom" },
                  true
                )
              }
            >
              <option value="bar">{isVi ? "1 Bar (Ô nhịp)" : "1 Bar"}</option>
              <option value="half_bar">1/2 Bar</option>
              <option value="beat">{isVi ? "1 Beat (Phách)" : "1 Beat"}</option>
              <option value="half_beat">1/2 Beat</option>
              <option value="off">{isVi ? "Tắt (Tự do)" : "Off (Free)"}</option>
            </select>
          </SettingRow>

          <SettingRow
            label="Fade-in"
            unit="ms (0–2000)"
            description={
              isVi
                ? "Độ dài Fade-in ở đầu mỗi đoạn sau cắt (0 ms để tắt). FL Studio không hỗ trợ ghi đường cong fade native."
                : "Native DAW fade-in at segment starts (0 ms disables). Note: FL Studio splits clips without native fade curves."
            }
            error={errs.fade_in_ms}
          >
            <SafeNumberInput
              value={s.fade_in_ms}
              min={0}
              max={2000}
              step={5}
              disabled={!s.enabled}
              ariaLabel="Fade-in ms"
              onCommit={(v) => onUpdateSilence({ fade_in_ms: v, preset: "custom" }, false)}
            />
          </SettingRow>

          <SettingRow
            label="Fade-out"
            unit="ms (0–2000)"
            description={
              isVi
                ? "Độ dài Fade-out ở cuối mỗi đoạn sau cắt (0 ms để tắt)."
                : "Native DAW fade-out at segment ends (0 ms disables)."
            }
            error={errs.fade_out_ms}
          >
            <SafeNumberInput
              value={s.fade_out_ms}
              min={0}
              max={2000}
              step={5}
              disabled={!s.enabled}
              ariaLabel="Fade-out ms"
              onCommit={(v) => onUpdateSilence({ fade_out_ms: v, preset: "custom" }, false)}
            />
          </SettingRow>
        </section>

        <AdvancedExpander
          title={isVi ? "Nâng cao: Đệm biên cắt (Pre/Post Padding)" : "Advanced: Cut Boundary Padding"}
          summary={`Pre ${s.pad_pre_sec}s • Post ${s.pad_post_sec}s`}
        >
          <SettingRow
            id="silencePadding"
            label={isVi ? "Đệm trước điểm cắt (pad_pre_sec)" : "Pre-cut padding (pad_pre_sec)"}
            unit="sec (0–1.0)"
            description={
              isVi
                ? "Giữ thêm khoảng audio ngay trước transient vào để không bị mất hơi thở hoặc tiếng pick."
                : "Preserves extra audio margin before detected active onset so transients and breaths are never clipped."
            }
            error={errs.pad_pre_sec}
            highlighted={highlightedId === "silencePadding"}
          >
            <SafeNumberInput
              value={s.pad_pre_sec}
              min={0}
              max={1.0}
              step={0.01}
              disabled={!s.enabled}
              ariaLabel="Pre-cut padding seconds"
              onCommit={(v) => onUpdateSilence({ pad_pre_sec: v }, false)}
            />
          </SettingRow>

          <SettingRow
            label={isVi ? "Đệm sau điểm cắt (pad_post_sec)" : "Post-cut padding (pad_post_sec)"}
            unit="sec (0–2.0)"
            description={
              isVi
                ? "Giữ thêm khoảng đuôi âm thanh sau khi kết thúc để bảo vệ độ ngân tự nhiên."
                : "Preserves extra audio tail after detected activity ends to protect natural decay."
            }
            error={errs.pad_post_sec}
          >
            <SafeNumberInput
              value={s.pad_post_sec}
              min={0}
              max={2.0}
              step={0.05}
              disabled={!s.enabled}
              ariaLabel="Post-cut padding seconds"
              onCommit={(v) => onUpdateSilence({ pad_post_sec: v }, false)}
            />
          </SettingRow>
        </AdvancedExpander>
      </div>
    </div>
  );
};
