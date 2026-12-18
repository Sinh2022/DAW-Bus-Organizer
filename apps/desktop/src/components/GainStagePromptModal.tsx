import React from "react";
import { ClearIcon, ExternalIcon, MeterIcon, PlayIcon } from "./Icons";

interface GainStagePromptModalProps {
  open: boolean;
  projectName: string;
  dawLabel: string;
  bpm: number | null;
  markerCount: number;
  outputPath: string;
  isBusy?: boolean;
  onOpenPreview: () => void;
  onRunNow: () => void;
  onOpenInDaw: () => void;
  onClose: () => void;
}

export const GainStagePromptModal: React.FC<GainStagePromptModalProps> = ({
  open,
  projectName,
  dawLabel,
  bpm,
  markerCount,
  outputPath,
  isBusy = false,
  onOpenPreview,
  onRunNow,
  onOpenInDaw,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="cfg-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isBusy) onClose();
      }}
    >
      <div className="cfg-modal gs-prompt-modal" role="dialog" aria-modal="true" aria-label="Chuẩn bị phiên Mix — Auto Gain-Staging">
        <div className="cfg-header">
          <div className="cfg-title-wrap">
            <MeterIcon size={16} className="cfg-title-icon" />
            <h3 className="cfg-title">Project đã sẵn sàng — Chuẩn bị Gain-Staging?</h3>
          </div>
          <button
            type="button"
            className="win-icon-btn"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Đóng"
          >
            <ClearIcon size={12} />
          </button>
        </div>

        <div className="gs-prompt-body">
          <div className="gs-prompt-summary">
            <div className="gs-prompt-proj">{projectName}</div>
            <div className="gs-prompt-badges">
              <span className="stage-meta-badge">{dawLabel}</span>
              {bpm ? <span className="stage-meta-badge">{bpm.toFixed(1)} BPM</span> : null}
              {markerCount > 0 ? <span className="stage-meta-badge">{markerCount} Marker</span> : null}
              <span className="stage-meta-badge">-4 dB Headroom</span>
            </div>
            <div className="gs-prompt-path" title={outputPath}>
              {outputPath}
            </div>
          </div>

          <p className="gs-prompt-desc">
            Bạn có muốn chạy <strong>Auto Gain-Staging</strong> theo từng đoạn 8-bar bám cấu trúc bài nhạc để chuẩn bị phiên Mix, hay mở thẳng Project hiện tại trong DAW?
          </p>

          <div className="gs-prompt-specs">
            <span className="gs-spec-pill">0 VU = -18.0 LUFS (Sustained)</span>
            <span className="gs-spec-pill">Transient Peak = -8.0 dBFS (Drum/Perc)</span>
            <span className="gs-spec-pill">Chống cắt giữa nốt (Phrase-Safe)</span>
          </div>
        </div>

        <div className="gs-prompt-actions">
          <button
            type="button"
            className="win-btn win-btn-subtle"
            disabled={isBusy}
            onClick={onClose}
          >
            Để sau
          </button>
          <button
            type="button"
            className="win-btn"
            disabled={isBusy}
            onClick={onOpenInDaw}
          >
            <ExternalIcon size={13} />
            <span>Mở bằng DAW luôn</span>
          </button>
          <button
            type="button"
            className="win-btn"
            disabled={isBusy}
            onClick={onOpenPreview}
          >
            <MeterIcon size={13} />
            <span>Xem trước &amp; Chỉnh</span>
          </button>
          <button
            type="button"
            className="win-btn win-btn-accent"
            disabled={isBusy}
            onClick={onRunNow}
          >
            <PlayIcon size={12} />
            <span>{isBusy ? "Đang xử lý..." : "Chạy Gain-Staging ngay"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
