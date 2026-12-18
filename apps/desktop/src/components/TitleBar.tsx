import React, { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { BackIcon, WinCloseIcon, WinMaxIcon, WinMinIcon } from "./Icons";

interface TitleBarProps {
  canGoBack: boolean;
  onBack: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({ canGoBack, onBack }) => {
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
        <button
          className="win-titlebar-back"
          disabled={!canGoBack}
          onClick={onBack}
          aria-label="Quay lại màn hình trước"
          title="Quay lại màn hình trước (Alt+Left)"
        >
          <BackIcon size={13} />
        </button>
        <div className="win-brand-bars" data-tauri-drag-region>
          <span style={{ background: "#E87A24" }} />
          <span style={{ background: "#2E9E6B" }} />
          <span style={{ background: "#3B82F6" }} />
          <span style={{ background: "#8B5CF6" }} />
        </div>
        <span className="win-title-text" data-tauri-drag-region>
          Porgan
        </span>
        <span className="win-version-pill" data-tauri-drag-region>
          v2.2
        </span>
      </div>

      <div className="win-caption-group">
        <button
          className="win-caption-btn"
          aria-label="Thu nhỏ cửa sổ"
          title="Thu nhỏ"
          onClick={() => appWindow.minimize()}
        >
          <WinMinIcon />
        </button>
        <button
          className="win-caption-btn"
          aria-label={maximized ? "Khôi phục kích thước" : "Phóng to cửa sổ"}
          title={maximized ? "Khôi phục" : "Phóng to"}
          onClick={handleMaximize}
        >
          <WinMaxIcon maximized={maximized} />
        </button>
        <button
          className="win-caption-btn win-close"
          aria-label="Đóng ứng dụng"
          title="Đóng"
          onClick={() => appWindow.close()}
        >
          <WinCloseIcon />
        </button>
      </div>
    </header>
  );
};
