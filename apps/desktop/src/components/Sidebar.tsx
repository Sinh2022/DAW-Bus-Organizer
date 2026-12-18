import React from "react";
import { AppView } from "../types";
import { ClockIcon, LayersIcon, MenuIcon, MeterIcon, MusicNoteIcon, SettingsIcon } from "./Icons";

interface SidebarProps {
  activeView: AppView;
  onSelectView: (v: AppView) => void;
  recentCount: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
  isBusy?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  recentCount,
  collapsed,
  onToggleCollapse,
  isBusy = false,
}) => {
  const topItems: { id: AppView; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "existing", label: "Sắp xếp Project", icon: <LayersIcon size={16} /> },
    { id: "multitrack", label: "Tạo từ Multitrack", icon: <MusicNoteIcon size={16} /> },
    { id: "gainstage", label: "Gain-Staging", icon: <MeterIcon size={16} /> },
    { id: "recent", label: "Gần đây", icon: <ClockIcon size={16} />, badge: recentCount || undefined },
  ];

  return (
    <aside className={`win-sidebar ${collapsed ? "collapsed" : ""}`}>
      <div className="win-nav-section">
        <div className="win-nav-toggle-row">
          <button
            type="button"
            className="win-nav-toggle"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"}
            title={collapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"}
          >
            <MenuIcon size={15} />
          </button>
        </div>
        {!collapsed && <div className="win-nav-header">Không gian làm việc</div>}
        {topItems.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              className={`win-nav-item ${active ? "active" : ""}`}
              disabled={isBusy}
              onClick={() => onSelectView(item.id)}
              aria-label={item.label}
              title={item.label}
            >
              <span className="win-nav-pill" />
              <span className="win-nav-icon">{item.icon}</span>
              {!collapsed && <span className="win-nav-label">{item.label}</span>}
              {!collapsed && item.badge !== undefined && (
                <span className="win-nav-badge">{item.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="win-nav-footer">
        <button
          className={`win-nav-item ${activeView === "settings" ? "active" : ""}`}
          disabled={isBusy}
          onClick={() => onSelectView("settings")}
          aria-label="Cài đặt & Pro Tools"
          title="Cài đặt & Pro Tools"
        >
          <span className="win-nav-pill" />
          <span className="win-nav-icon">
            <SettingsIcon size={16} />
          </span>
          {!collapsed && <span className="win-nav-label">Cài đặt &amp; Pro Tools</span>}
        </button>
      </div>
    </aside>
  );
};
