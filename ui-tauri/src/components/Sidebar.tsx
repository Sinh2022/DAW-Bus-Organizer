import React from "react";
import { AppView } from "../types";
import { ClockIcon, LayersIcon, MusicNoteIcon, SettingsIcon } from "./Icons";

interface SidebarProps {
  activeView: AppView;
  onSelectView: (v: AppView) => void;
  recentCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeView, onSelectView, recentCount }) => {
  const topItems: { id: AppView; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "existing", label: "Sắp xếp Project", icon: <LayersIcon size={16} /> },
    { id: "multitrack", label: "Tạo từ Multitrack", icon: <MusicNoteIcon size={16} /> },
    { id: "recent", label: "Gần đây", icon: <ClockIcon size={16} />, badge: recentCount || undefined },
  ];

  return (
    <aside className="win-sidebar">
      <div className="win-nav-section">
        <div className="win-nav-header">Không gian làm việc</div>
        {topItems.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              className={`win-nav-item ${active ? "active" : ""}`}
              onClick={() => onSelectView(item.id)}
            >
              <span className="win-nav-pill" />
              <span className="win-nav-icon">{item.icon}</span>
              <span className="win-nav-label">{item.label}</span>
              {item.badge !== undefined && <span className="win-nav-badge">{item.badge}</span>}
            </button>
          );
        })}
      </div>

      <div className="win-nav-footer">
        <button
          className={`win-nav-item ${activeView === "settings" ? "active" : ""}`}
          onClick={() => onSelectView("settings")}
        >
          <span className="win-nav-pill" />
          <span className="win-nav-icon">
            <SettingsIcon size={16} />
          </span>
          <span className="win-nav-label">Cài đặt & Pro Tools</span>
        </button>
      </div>
    </aside>
  );
};
