import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { WinCloseIcon, WinMaxIcon, WinMinIcon } from "./Icons";

export const TitleBar: React.FC = () => {
  const [maximized, setMaximized] = useState(false);
  const appWindow = getCurrentWindow();

  useEffect(() => {
    appWindow.isMaximized().then(setMaximized).catch(() => {});
  }, []);

  const handleMaximize = async () => {
    await appWindow.toggleMaximize();
    setMaximized(await appWindow.isMaximized());
  };

  return (
    <header className="win-titlebar" data-tauri-drag-region>
      <div className="win-titlebar-left" data-tauri-drag-region>
        <div className="win-brand-bars" data-tauri-drag-region>
          <span style={{ background: "#E87A24" }} />
          <span style={{ background: "#2E9E6B" }} />
          <span style={{ background: "#3B82F6" }} />
          <span style={{ background: "#8B5CF6" }} />
        </div>
        <span className="win-title-text" data-tauri-drag-region>
          DAW Bus Organizer
        </span>
        <span className="win-version-pill" data-tauri-drag-region>
          v2.0
        </span>
      </div>

      <div className="win-caption-group">
        <button
          className="win-caption-btn"
          title="Thu nhỏ"
          onClick={() => appWindow.minimize()}
        >
          <WinMinIcon />
        </button>
        <button
          className="win-caption-btn"
          title={maximized ? "Khôi phục" : "Phóng to"}
          onClick={handleMaximize}
        >
          <WinMaxIcon maximized={maximized} />
        </button>
        <button
          className="win-caption-btn win-close"
          title="Đóng"
          onClick={() => appWindow.close()}
        >
          <WinCloseIcon />
        </button>
      </div>
    </header>
  );
};
