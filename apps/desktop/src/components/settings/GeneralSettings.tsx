import React from "react";
import { invoke } from "@tauri-apps/api/core";
import { SUPPORTED_LANGUAGES } from "../../i18n/locales";
import { AppSettings, LanguageCode, SystemSettings, ThemeMode } from "../../types";
import { SettingRow, ToggleSettingRow } from "./SettingRow";

interface GeneralSettingsProps {
  settings: AppSettings;
  highlightedId: string | null;
  onUpdateSettings: (patch: Partial<AppSettings>, opts?: { immediate?: boolean }) => void;
  onUpdateSystem: (
    updater: (prev: SystemSettings) => SystemSettings,
    opts?: { immediate?: boolean }
  ) => void;
  onTestSound: () => void;
}

export const GeneralSettings: React.FC<GeneralSettingsProps> = ({
  settings,
  highlightedId,
  onUpdateSettings,
  onUpdateSystem,
  onTestSound,
}) => {
  const sys = settings.system;
  const isVi = sys.general.language === "vi-VN";

  const updateGen = (patch: Partial<SystemSettings["general"]>, immediate = true) => {
    onUpdateSystem(
      (prev) => ({ ...prev, general: { ...prev.general, ...patch } }),
      { immediate }
    );
  };

  const updateNotif = (patch: Partial<SystemSettings["notifications"]>) => {
    onUpdateSystem(
      (prev) => ({ ...prev, notifications: { ...prev.notifications, ...patch } }),
      { immediate: true }
    );
  };

  return (
    <div className="st-cat-stack">
      <div className="st-status-banner">
        <span className="st-status-dot ok" />
        <span>
          {settings.quickRunOnDrop
            ? isVi
              ? "Trạng thái luồng kéo thả: Chạy nhanh 1-Click (bỏ qua bảng xem trước Bus)"
              : "Drop workflow status: Quick Run enabled (skips Bus Preview Board)"
            : isVi
            ? "Trạng thái luồng kéo thả: Xem trước Bus trước khi xuất (Khuyên dùng)"
            : "Drop workflow status: Preview before export (Recommended)"}
        </span>
      </div>

      <section className="st-group">
        <h3 className="st-group-title">{isVi ? "Luồng làm việc" : "Workflow Behavior"}</h3>
        <ToggleSettingRow
          id="quickRunOnDrop"
          label={isVi ? "Chạy ngay khi kéo thả file/thư mục" : "Run immediately when files are dropped"}
          description={
            isVi
              ? "Bỏ qua bảng xem trước Bus và tự động xử lý ngay sau khi thả file hợp lệ. Tắt mặc định để tránh xuất nhầm."
              : "Skip the Bus Preview Board and start exporting automatically after a valid drop. Disabled by default so you can review assignments first."
          }
          checked={settings.quickRunOnDrop}
          dangerHint
          warning={
            settings.quickRunOnDrop
              ? isVi
                ? "Đang bật Quick Run: bước kiểm tra Bus thủ công sẽ bị bỏ qua."
                : "Quick Run is active: manual Bus review is skipped on drop."
              : null
          }
          highlighted={highlightedId === "quickRunOnDrop"}
          onChange={(v) => onUpdateSettings({ quickRunOnDrop: v })}
        />
        <ToggleSettingRow
          id="colorChildren"
          label={isVi ? "Đồng bộ màu track con theo màu Bus" : "Sync child-track colors with Bus colors"}
          description={
            isVi
              ? "Tô màu từng track và clip con theo màu của Bus cha trên các DAW hỗ trợ."
              : "Apply each Bus color to its child tracks and clips where supported by the target DAW."
          }
          checked={settings.colorChildren}
          highlighted={highlightedId === "colorChildren"}
          onChange={(v) => onUpdateSettings({ colorChildren: v })}
        />
      </section>

      <section className="st-group">
        <h3 className="st-group-title">{isVi ? "Ngôn ngữ & Giao diện" : "Language & Appearance"}</h3>
        <SettingRow
          id="language"
          label={isVi ? "Ngôn ngữ hiển thị (36 ngôn ngữ)" : "Display Language (36 locales)"}
          description={
            isVi
              ? "Mặc định tiếng Anh (English US). Hỗ trợ đầy đủ RTL cho tiếng Ả Rập, Do Thái, Ba Tư."
              : "Default is English (US). Includes 36 popular world languages with RTL layout support."
          }
          highlighted={highlightedId === "language"}
        >
          <select
            className="win-select st-lang-select"
            aria-label="Display Language"
            value={sys.general.language}
            onChange={(e) => updateGen({ language: e.target.value as LanguageCode })}
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} — {l.englishName} ({l.code})
              </option>
            ))}
          </select>
        </SettingRow>

        <SettingRow
          id="theme"
          label={isVi ? "Giao diện (Theme / Mica)" : "Theme / Skin"}
          description={
            isVi
              ? "Chọn nền tối (Dark), nền sáng (Light) hoặc theo cài đặt Windows."
              : "Switch between Dark, Light, or System-matched Windows 11 Mica appearance."
          }
          highlighted={highlightedId === "theme"}
        >
          <div className="io-radio-pills">
            {(["dark", "light", "system"] as ThemeMode[]).map((th) => (
              <label
                key={th}
                className={`io-radio-pill ${sys.general.theme === th ? "active" : ""}`}
              >
                <input
                  type="radio"
                  name="st-theme"
                  checked={sys.general.theme === th}
                  onChange={() => updateGen({ theme: th })}
                />
                <span>
                  {th === "dark"
                    ? isVi ? "Tối" : "Dark"
                    : th === "light"
                    ? isVi ? "Sáng" : "Light"
                    : isVi ? "Hệ thống" : "System"}
                </span>
              </label>
            ))}
          </div>
        </SettingRow>

        <SettingRow
          label={isVi ? "Độ trong suốt nền Mica" : "Window Transparency"}
          unit={`${sys.general.transparency}%`}
          description={
            isVi
              ? "Điều chỉnh độ trong suốt của lớp nền (0% là đặc hoàn toàn)."
              : "Adjust shell surface transparency from 0% (opaque) to 50%."
          }
        >
          <input
            type="range"
            min={0}
            max={50}
            step={5}
            aria-label="Window Transparency"
            value={sys.general.transparency}
            onChange={(e) => updateGen({ transparency: Number(e.target.value) }, false)}
            className="io-slider"
          />
        </SettingRow>

        <ToggleSettingRow
          label={isVi ? "Tắt hiệu ứng chuyển động" : "Disable UI animations"}
          description={
            isVi
              ? "Giảm chuyển động giao diện để tối ưu hiệu năng trên máy cấu hình thấp."
              : "Reduce transitions and animations for snappier response or accessibility."
          }
          checked={sys.general.disableAnimations}
          onChange={(v) => updateGen({ disableAnimations: v })}
        />
      </section>

      <section className="st-group">
        <h3 className="st-group-title">{isVi ? "Hệ thống & Cửa sổ" : "Window & Startup"}</h3>
        <ToggleSettingRow
          id="startupTray"
          label={isVi ? "Tự khởi động cùng Windows" : "Launch at Windows startup"}
          description={
            isVi
              ? "Đăng ký Porgan trong HKCU Run để mở sẵn khi đăng nhập Windows."
              : "Start Porgan automatically when you sign in to Windows."
          }
          checked={sys.general.launchAtStartup}
          highlighted={highlightedId === "startupTray"}
          onChange={(v) => {
            updateGen({ launchAtStartup: v });
            invoke("set_startup_enabled", { enabled: v }).catch(() => {});
          }}
        />
        <ToggleSettingRow
          label={isVi ? "Thu nhỏ xuống System Tray khi đóng cửa sổ" : "Minimize to system tray on close"}
          description={
            isVi
              ? "Giữ Porgan chạy nền ở khay hệ thống khi bấm nút X (dùng menu Tray để thoát hẳn)."
              : "Hide window to the system tray instead of exiting when clicking Close."
          }
          checked={sys.general.minimizeToTray}
          onChange={(v) => {
            updateGen({ minimizeToTray: v });
            invoke("set_runtime_prefs", {
              minimizeToTray: v,
              rememberBounds: sys.general.rememberWindowBounds,
            }).catch(() => {});
          }}
        />
        <ToggleSettingRow
          label={isVi ? "Ghi nhớ vị trí và kích thước cửa sổ" : "Remember window size and position"}
          description={
            isVi
              ? "Khôi phục đúng vị trí và kích thước cửa sổ ở lần mở tiếp theo."
              : "Restore the previous window bounds when launching Porgan."
          }
          checked={sys.general.rememberWindowBounds}
          onChange={(v) => {
            updateGen({ rememberWindowBounds: v });
            invoke("set_runtime_prefs", {
              minimizeToTray: sys.general.minimizeToTray,
              rememberBounds: v,
            }).catch(() => {});
          }}
        />
        <ToggleSettingRow
          label={isVi ? "Bỏ qua cảnh báo UAC khi khởi chạy" : "Skip UAC prompt on launch"}
          description={
            isVi
              ? "Lưu tùy chọn bỏ qua UAC (yêu cầu khởi động lại để áp dụng)."
              : "Prefer launching without UAC elevation prompt (requires restart)."
          }
          checked={sys.general.skipUAC}
          onChange={(v) => updateGen({ skipUAC: v })}
        />
      </section>

      <section className="st-group">
        <h3 className="st-group-title">{isVi ? "Thông báo & Âm thanh" : "Notifications & Silent Mode"}</h3>
        <ToggleSettingRow
          id="notifications"
          label={isVi ? "Bật chế độ Im lặng (Silent Mode)" : "Enable Silent Mode"}
          description={
            isVi
              ? "Tắt toàn bộ banner kết quả và âm thanh phản hồi khi đang thu âm hoặc mix."
              : "Suppress result banners and completion/error tones during critical studio work."
          }
          checked={sys.notifications.silentMode}
          highlighted={highlightedId === "notifications"}
          onChange={(v) => updateNotif({ silentMode: v })}
        />
        <ToggleSettingRow
          label={isVi ? "Hiện banner kết quả xử lý" : "Show result notification banners"}
          description={
            isVi
              ? "Hiển thị thanh tóm tắt kèm nút mở nhanh file DAW sau khi xuất xong."
              : "Display a compact summary banner with quick Explorer links after export."
          }
          checked={sys.notifications.showTrayNotifications}
          disabled={sys.notifications.silentMode}
          onChange={(v) => updateNotif({ showTrayNotifications: v })}
        />
        <SettingRow
          label={isVi ? "Âm thanh phản hồi hoàn tất / lỗi" : "Play completion and error tones"}
          description={
            isVi
              ? "Phát âm báo nhẹ khi xử lý xong hoặc khi gặp lỗi."
              : "Play a subtle WebAudio chime when tasks finish or fail."
          }
        >
          <div className="st-inline-actions">
            <button type="button" className="win-btn compact" onClick={onTestSound}>
              {isVi ? "Nghe thử" : "Test Sound"}
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={sys.notifications.playSounds}
              disabled={sys.notifications.silentMode}
              className={`win-switch ${sys.notifications.playSounds ? "on" : ""}`}
              onClick={() => updateNotif({ playSounds: !sys.notifications.playSounds })}
            >
              <span className="win-switch-thumb" />
            </button>
          </div>
        </SettingRow>
      </section>
    </div>
  );
};
