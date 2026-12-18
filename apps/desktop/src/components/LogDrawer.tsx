import React from "react";
import { LogEntry } from "../types";

interface LogDrawerProps {
  open: boolean;
  entries: LogEntry[];
  onClear: () => void;
  onClose: () => void;
}

export const LogDrawer: React.FC<LogDrawerProps> = ({ open, entries, onClear, onClose }) => {
  if (!open) return null;

  return (
    <div className="log-drawer">
      <div className="log-drawer-header">
        <span className="log-drawer-title">Nhật ký xử lý ({entries.length})</span>
        <div className="log-drawer-actions">
          <button className="win-link-btn" onClick={onClear}>
            Xóa nhật ký
          </button>
          <button className="win-link-btn" onClick={onClose}>
            Thu gọn
          </button>
        </div>
      </div>
      <div className="log-drawer-body">
        {entries.length === 0 ? (
          <div className="log-empty">Chưa có nhật ký xử lý nào.</div>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.id}
              className={`log-line level-${entry.level}`}
              style={entry.color ? { color: entry.color } : undefined}
            >
              <span className="log-time">{entry.time}</span>
              <span className="log-msg">{entry.text}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
