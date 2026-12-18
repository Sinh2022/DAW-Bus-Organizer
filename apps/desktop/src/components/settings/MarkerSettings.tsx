import React from "react";
import { SONG_STRUCTURE_LABELS } from "../../settings/settingsDefaults";
import { AppSettings } from "../../types";
import { ToggleSettingRow } from "./SettingRow";

interface MarkerSettingsProps {
  settings: AppSettings;
  highlightedId: string | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenGainStageWorkspace: () => void;
}

export const MarkerSettings: React.FC<MarkerSettingsProps> = ({
  settings,
  highlightedId,
  onUpdateSettings,
  onOpenGainStageWorkspace,
}) => {
  const isVi = settings.system.general.language === "vi-VN";

  return (
    <div className="st-cat-stack">
      <section className="st-group">
        <ToggleSettingRow
          id="detectMarkers"
          label={isVi ? "Tự động nhận diện cấu trúc bài hát (Markers)" : "Detect song structure automatically"}
          description={
            isVi
              ? "Phân tích năng lượng & mật độ nhạc cụ để tạo Marker bám ô nhịp khi Sắp xếp Project hoặc Tạo từ Multitrack."
              : "Analyzes multi-stem energy and arrangement density to generate Bar-aligned structure markers during Organize Project and Multitrack Create."
          }
          checked={settings.detectMarkers}
          highlighted={highlightedId === "detectMarkers"}
          onChange={(v) => onUpdateSettings({ detectMarkers: v })}
        />
      </section>

      <section className="st-group">
        <h3 className="st-group-title">{isVi ? "Các nhãn cấu trúc hỗ trợ" : "Supported Marker Labels"}</h3>
        <div className="st-pill-wrap">
          {SONG_STRUCTURE_LABELS.map((lbl) => (
            <span key={lbl} className="win-pill accent">
              {lbl}
            </span>
          ))}
        </div>
        <div style={{ marginTop: 10 }}>
          <button type="button" className="win-btn" onClick={onOpenGainStageWorkspace}>
            {isVi ? "Mở trình chỉnh sửa Marker theo Project →" : "Open Gain-Staging Marker Timeline →"}
          </button>
        </div>
      </section>
    </div>
  );
};
