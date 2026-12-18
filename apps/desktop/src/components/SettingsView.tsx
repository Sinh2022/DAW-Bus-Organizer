import React, { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { createT } from "../i18n";
import {
  GitHubReportKind,
  LanguageCode,
  ProxyProtocol,
  SystemSettings,
  ThemeMode,
  UpdateFrequency,
} from "../types";
import { ExternalIcon, FolderIcon, ResetIcon } from "./Icons";

type SettingsTab = "general" | "notifications" | "network" | "updates" | "privacy";

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  general: {
    launchAtStartup: false,
    minimizeToTray: true,
    rememberWindowBounds: true,
    disableAnimations: false,
    skipUAC: false,
    language: "en-US",
    theme: "dark",
    transparency: 0,
  },
  notifications: {
    silentMode: false,
    autoSilentOnFullscreen: true,
    showTrayNotifications: true,
    playSounds: true,
  },
  network: {
    proxyMode: "system",
    customProxy: {
      protocol: "http",
      host: "",
      port: 8080,
      auth: false,
      username: "",
      password: "",
    },
  },
  updates: {
    frequency: "notify",
    autoCheck: true,
    autoDownload: false,
    betaChannel: false,
  },
  privacy: {
    sendCrashReports: true,
    githubToken: "",
  },
};

interface SettingsViewProps {
  system: SystemSettings;
  mtOutDir: string;
  defaultOutDir: string;
  onLivePreview: (preview: SystemSettings) => void;
  onRevertPreview: () => void;
  onCommit: (nextSystem: SystemSettings, nextMtOutDir: string, closeAfter: boolean) => Promise<void>;
  onCancel: () => void;
  onImportFullSettings: (imported: Record<string, unknown>) => void;
  onExportFullSettings: () => Record<string, unknown>;
  onTestSound: () => void;
  onOpenReportModal: (kind: GitHubReportKind) => void;
}

const HOST_REGEX =
  /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$|^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

function validateProxy(net: SystemSettings["network"], isVi: boolean): string | null {
  if (net.proxyMode !== "custom") return null;
  const host = (net.customProxy.host || "").trim();
  const port = Number(net.customProxy.port);
  if (!host || !HOST_REGEX.test(host)) {
    return isVi
      ? "Địa chỉ Host / IP proxy không hợp lệ (ví dụ: 127.0.0.1 hoặc proxy.domain.com)."
      : "Invalid proxy Host / IP address (e.g., 127.0.0.1 or proxy.domain.com).";
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return isVi ? "Port phải nằm trong khoảng 1 – 65535." : "Port must be between 1 and 65535.";
  }
  if (net.customProxy.auth && !net.customProxy.username.trim()) {
    return isVi
      ? "Vui lòng nhập Username khi bật xác thực Proxy."
      : "Username is required when proxy authentication is enabled.";
  }
  return null;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  system,
  mtOutDir,
  defaultOutDir,
  onLivePreview,
  onRevertPreview,
  onCommit,
  onCancel,
  onImportFullSettings,
  onExportFullSettings,
  onTestSound,
  onOpenReportModal,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>("general");
  const [draft, setDraft] = useState<SystemSettings>(() => JSON.parse(JSON.stringify(system)));
  const [draftOutDir, setDraftOutDir] = useState<string>(mtOutDir);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<{
    has_update: boolean;
    latest_version: string;
    current_version: string;
    release_url: string;
    asset_url?: string | null;
  } | null>(null);
  const [updateErr, setUpdateErr] = useState<string | null>(null);

  const [ghStatus, setGhStatus] = useState<{ mode: string; direct_enabled: boolean; repo: string } | null>(null);
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [maintenanceMsg, setMaintenanceMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft(JSON.parse(JSON.stringify(system)));
    setDraftOutDir(mtOutDir);
  }, [system, mtOutDir]);

  useEffect(() => {
    onLivePreview(draft);
  }, [
    draft.general.language,
    draft.general.theme,
    draft.general.transparency,
    draft.general.disableAnimations,
  ]);

  useEffect(() => {
    if (activeTab === "privacy") {
      invoke<{ mode: string; direct_enabled: boolean; repo: string }>("get_github_status", {
        token: draft.privacy.githubToken || null,
      })
        .then(setGhStatus)
        .catch(() => {});
    }
  }, [activeTab, draft.privacy.githubToken]);

  const lang = draft.general.language;
  const isVi = lang === "vi-VN";
  const t = useMemo(() => createT(lang), [lang]);
  const proxyError = useMemo(() => validateProxy(draft.network, isVi), [draft.network, isVi]);

  const isDirty = useMemo(() => {
    return JSON.stringify(draft) !== JSON.stringify(system) || draftOutDir !== mtOutDir;
  }, [draft, system, draftOutDir, mtOutDir]);

  const updateGeneral = (patch: Partial<SystemSettings["general"]>) =>
    setDraft((prev) => ({ ...prev, general: { ...prev.general, ...patch } }));
  const updateNotif = (patch: Partial<SystemSettings["notifications"]>) =>
    setDraft((prev) => ({ ...prev, notifications: { ...prev.notifications, ...patch } }));
  const updateNetwork = (patch: Partial<SystemSettings["network"]>) =>
    setDraft((prev) => ({ ...prev, network: { ...prev.network, ...patch } }));
  const updateCustomProxy = (patch: Partial<SystemSettings["network"]["customProxy"]>) =>
    setDraft((prev) => ({
      ...prev,
      network: { ...prev.network, customProxy: { ...prev.network.customProxy, ...patch } },
    }));
  const updateUpdates = (patch: Partial<SystemSettings["updates"]>) =>
    setDraft((prev) => ({ ...prev, updates: { ...prev.updates, ...patch } }));
  const updatePrivacy = (patch: Partial<SystemSettings["privacy"]>) =>
    setDraft((prev) => ({ ...prev, privacy: { ...prev.privacy, ...patch } }));

  const handleBrowseOutDir = async () => {
    const selected = await openDialog({
      directory: true,
      multiple: false,
      title: isVi ? "Chọn thư mục lưu Project mặc định" : "Select Default Projects Folder",
    });
    if (typeof selected === "string" && selected) setDraftOutDir(selected);
  };

  const handleCheckUpdates = async () => {
    setUpdateChecking(true);
    setUpdateErr(null);
    try {
      const res = await invoke<{
        has_update: boolean;
        latest_version: string;
        current_version: string;
        release_url: string;
        asset_url?: string | null;
      }>("check_updates", {
        payload: {
          current_version: "2.2.0",
          beta_channel: draft.updates.betaChannel,
          proxy: draft.network,
        },
      });
      setUpdateInfo(res);
    } catch (e: unknown) {
      setUpdateErr(e instanceof Error ? e.message : String(e));
    } finally {
      setUpdateChecking(false);
    }
  };

  const handleExportSettings = async () => {
    const target = await saveDialog({
      defaultPath: "porgan-settings.json",
      filters: [{ name: "JSON", extensions: ["json"] }],
      title: isVi ? "Xuất cấu hình Porgan" : "Export Porgan Settings",
    });
    if (typeof target === "string" && target) {
      await invoke("export_settings_file", {
        path: target,
        settings: onExportFullSettings(),
      });
      setMaintenanceMsg(isVi ? "Đã xuất file cấu hình thành công." : "Settings exported successfully.");
    }
  };

  const handleImportSettings = async () => {
    const selected = await openDialog({
      multiple: false,
      filters: [{ name: "JSON", extensions: ["json"] }],
      title: isVi ? "Nhập cấu hình Porgan" : "Import Porgan Settings",
    });
    if (typeof selected === "string" && selected) {
      const data = await invoke<Record<string, unknown>>("import_settings_file", { path: selected });
      onImportFullSettings(data);
      setMaintenanceMsg(isVi ? "Đã nhập cấu hình thành công." : "Settings imported successfully.");
    }
  };

  const handleOpenLogFolder = async () => {
    await invoke("open_log_folder");
  };

  const handleClearCache = async () => {
    const res = await invoke<{ deleted_files: number; freed_bytes: number }>("clear_app_cache");
    const kb = (res.freed_bytes / 1024).toFixed(1);
    setMaintenanceMsg(
      isVi
        ? `Đã dọn ${res.deleted_files} file tạm (${kb} KB).`
        : `Cleared ${res.deleted_files} cached file(s) (${kb} KB).`
    );
  };

  const handleApplyOrOk = async (closeAfter: boolean) => {
    if (proxyError) {
      setActiveTab("network");
      return;
    }
    setSaving(true);
    try {
      await onCommit(draft, draftOutDir, closeAfter);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    onRevertPreview();
    setDraft(JSON.parse(JSON.stringify(system)));
    setDraftOutDir(mtOutDir);
    onCancel();
  };

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: "general", label: t("settings.tab.general") },
    { id: "notifications", label: t("settings.tab.notifications") },
    { id: "network", label: t("settings.tab.network") },
    { id: "updates", label: t("settings.tab.updates") },
    { id: "privacy", label: t("settings.tab.privacy") },
  ];

  return (
    <div className="io-settings-shell">
      <div className="io-settings-main">
        {/* Zone 1: Left Category Sidebar */}
        <nav className="io-settings-nav" aria-label="Settings Categories">
          <div className="io-settings-nav-title">{t("nav.settings")}</div>
          {tabs.map((tb) => (
            <button
              key={tb.id}
              type="button"
              className={`io-settings-tab ${activeTab === tb.id ? "active" : ""}`}
              onClick={() => setActiveTab(tb.id)}
            >
              <span className="io-tab-pill" />
              <span>{tb.label}</span>
              {tb.id === "network" && proxyError && <span className="io-tab-err">!</span>}
            </button>
          ))}
        </nav>

        {/* Zone 2: Right Scrollable Content Area */}
        <div className="io-settings-content">
          {activeTab === "general" && (
            <div className="io-tab-panel">
              <section className="io-section">
                <h3 className="io-section-title">
                  {isVi ? "Hành vi cửa sổ & Hệ thống" : "Window & System Behavior"}
                </h3>
                <div className="io-check-list">
                  <label className="io-check-row">
                    <input
                      type="checkbox"
                      checked={draft.general.launchAtStartup}
                      onChange={(e) => updateGeneral({ launchAtStartup: e.target.checked })}
                    />
                    <span>{isVi ? "Tự khởi động cùng Windows" : "Launch at Windows startup"}</span>
                  </label>
                  <label className="io-check-row">
                    <input
                      type="checkbox"
                      checked={draft.general.minimizeToTray}
                      onChange={(e) => updateGeneral({ minimizeToTray: e.target.checked })}
                    />
                    <span>
                      {isVi
                        ? "Thu nhỏ xuống khay hệ thống (System Tray) khi bấm nút X"
                        : "Minimize to system tray when program is closed"}
                    </span>
                  </label>
                  <label className="io-check-row">
                    <input
                      type="checkbox"
                      checked={draft.general.rememberWindowBounds}
                      onChange={(e) => updateGeneral({ rememberWindowBounds: e.target.checked })}
                    />
                    <span>
                      {isVi
                        ? "Ghi nhớ kích thước và vị trí cửa sổ từ lần mở trước"
                        : "Remember the window size and position"}
                    </span>
                  </label>
                  <label className="io-check-row">
                    <input
                      type="checkbox"
                      checked={draft.general.skipUAC}
                      onChange={(e) => updateGeneral({ skipUAC: e.target.checked })}
                    />
                    <span>
                      {isVi ? "Bỏ qua cảnh báo UAC khi khởi chạy" : "Skip User Account Control (UAC) warning"}{" "}
                      <em className="io-restart-note">
                        {isVi ? "(Yêu cầu khởi động lại)" : "(Requires restart)"}
                      </em>
                    </span>
                  </label>
                </div>
              </section>

              <hr className="io-divider" />

              <section className="io-section">
                <h3 className="io-section-title">
                  {isVi ? "Giao diện & Hiệu năng" : "UI & Performance"}
                </h3>
                <div className="io-form-grid">
                  <div className="io-field-row">
                    <label className="io-field-label" htmlFor="io-lang-select">
                      {isVi ? "Ngôn ngữ (Language)" : "Language"}
                    </label>
                    <select
                      id="io-lang-select"
                      className="win-select io-select"
                      value={draft.general.language}
                      onChange={(e) => updateGeneral({ language: e.target.value as LanguageCode })}
                    >
                      <option value="en-US">English (US)</option>
                      <option value="vi-VN">Tiếng Việt</option>
                    </select>
                  </div>

                  <div className="io-field-row">
                    <span className="io-field-label">{isVi ? "Giao diện (Theme / Skin)" : "Theme / Skin"}</span>
                    <div className="io-radio-pills">
                      {(["dark", "light", "system"] as ThemeMode[]).map((th) => (
                        <label
                          key={th}
                          className={`io-radio-pill ${draft.general.theme === th ? "active" : ""}`}
                        >
                          <input
                            type="radio"
                            name="io-theme"
                            checked={draft.general.theme === th}
                            onChange={() => updateGeneral({ theme: th })}
                          />
                          <span>
                            {th === "dark"
                              ? isVi ? "Tối (Dark)" : "Dark"
                              : th === "light"
                                ? isVi ? "Sáng (Light)" : "Light"
                                : isVi ? "Theo hệ thống" : "System"}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="io-field-row">
                    <label className="io-field-label" htmlFor="io-transp">
                      {isVi ? "Độ trong suốt (Transparency)" : "Transparency"}: {draft.general.transparency}%
                    </label>
                    <input
                      id="io-transp"
                      type="range"
                      min={0}
                      max={50}
                      step={5}
                      value={draft.general.transparency}
                      onChange={(e) => updateGeneral({ transparency: Number(e.target.value) })}
                      className="io-slider"
                    />
                  </div>
                </div>

                <label className="io-check-row" style={{ marginTop: 10 }}>
                  <input
                    type="checkbox"
                    checked={draft.general.disableAnimations}
                    onChange={(e) => updateGeneral({ disableAnimations: e.target.checked })}
                  />
                  <span>
                    {isVi
                      ? "Tắt hiệu ứng chuyển động của ứng dụng (tối ưu cho máy yếu)"
                      : "Turn off program's animation effects"}
                  </span>
                </label>
              </section>

              <hr className="io-divider" />

              <section className="io-section">
                <h3 className="io-section-title">
                  {isVi ? "Thư mục lưu mặc định cho Project mới" : "Default Output Folder for New Projects"}
                </h3>
                <div className="win-input-group">
                  <input
                    className="win-input"
                    value={draftOutDir}
                    onChange={(e) => setDraftOutDir(e.target.value)}
                    aria-label="Default Output Folder"
                  />
                  <button type="button" className="win-btn" onClick={handleBrowseOutDir}>
                    <FolderIcon size={13} />
                    <span>{isVi ? "Chọn..." : "Browse..."}</span>
                  </button>
                  <button
                    type="button"
                    className="win-btn subtle"
                    onClick={() => setDraftOutDir(defaultOutDir)}
                  >
                    {isVi ? "Mặc định" : "Default"}
                  </button>
                </div>
              </section>
            </div>
          )}

          {activeTab === "notifications" && (
            <div className="io-tab-panel">
              <section className="io-section">
                <h3 className="io-section-title">
                  {isVi ? "Chế độ Im lặng & Thông báo" : "Notifications & Silent Mode"}
                </h3>
                <label className="win-toggle-row io-highlight-toggle">
                  <div className="win-toggle-text">
                    <span className="win-toggle-label">
                      {isVi ? "Bật chế độ Im lặng (Enable Silent Mode)" : "Enable Silent Mode"}
                    </span>
                    <span className="win-toggle-hint">
                      {isVi
                        ? "Tắt toàn bộ thông báo pop-up kết quả và âm thanh phản hồi."
                        : "Suppress pop-up result banners, toast notifications, and sound effects."}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draft.notifications.silentMode}
                    className={`win-switch ${draft.notifications.silentMode ? "on" : ""}`}
                    onClick={() => updateNotif({ silentMode: !draft.notifications.silentMode })}
                  >
                    <span className="win-switch-thumb" />
                  </button>
                </label>

                <div className={`io-check-list ${draft.notifications.silentMode ? "dimmed" : ""}`}>
                  <label className="io-check-row">
                    <input
                      type="checkbox"
                      checked={draft.notifications.autoSilentOnFullscreen}
                      onChange={(e) => updateNotif({ autoSilentOnFullscreen: e.target.checked })}
                    />
                    <span>
                      {isVi
                        ? "Tự động bật chế độ Im lặng khi đang chạy ứng dụng toàn màn hình"
                        : "Auto-enable Silent Mode in Full-screen"}
                    </span>
                  </label>
                  <label className="io-check-row">
                    <input
                      type="checkbox"
                      checked={draft.notifications.showTrayNotifications}
                      onChange={(e) => updateNotif({ showTrayNotifications: e.target.checked })}
                    />
                    <span>
                      {isVi
                        ? "Hiển thị thông báo kết quả ở góc dưới màn hình"
                        : "Show tray & result banner notifications"}
                    </span>
                  </label>
                  <div className="io-check-row-between">
                    <label className="io-check-row">
                      <input
                        type="checkbox"
                        checked={draft.notifications.playSounds}
                        onChange={(e) => updateNotif({ playSounds: e.target.checked })}
                      />
                      <span>
                        {isVi
                          ? "Phát âm thanh nhẹ khi xử lý xong hoặc khi gặp lỗi"
                          : "Play sound effects on task completion or error"}
                      </span>
                    </label>
                    <button type="button" className="win-btn compact" onClick={onTestSound}>
                      {isVi ? "Nghe thử" : "Test Sound"}
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}

          {activeTab === "network" && (
            <div className="io-tab-panel">
              <section className="io-section">
                <h3 className="io-section-title">
                  {isVi ? "Cấu hình Proxy mạng" : "Proxy Settings"}
                </h3>
                <div className="io-radio-stack">
                  <label className="io-radio-row">
                    <input
                      type="radio"
                      name="io-proxy"
                      checked={draft.network.proxyMode === "none"}
                      onChange={() => updateNetwork({ proxyMode: "none" })}
                    />
                    <span>{isVi ? "Không dùng Proxy (Kết nối trực tiếp)" : "No proxy (Direct connection)"}</span>
                  </label>
                  <label className="io-radio-row">
                    <input
                      type="radio"
                      name="io-proxy"
                      checked={draft.network.proxyMode === "system"}
                      onChange={() => updateNetwork({ proxyMode: "system" })}
                    />
                    <span>
                      {isVi ? "Dùng cấu hình Proxy mặc định của Windows" : "Use system/IE proxy settings"}
                    </span>
                  </label>
                  <label className="io-radio-row">
                    <input
                      type="radio"
                      name="io-proxy"
                      checked={draft.network.proxyMode === "custom"}
                      onChange={() => updateNetwork({ proxyMode: "custom" })}
                    />
                    <span>{isVi ? "Cấu hình Proxy thủ công (Custom proxy)" : "Custom proxy"}</span>
                  </label>
                </div>

                {draft.network.proxyMode === "custom" && (
                  <div className="io-proxy-box">
                    <div className="io-proxy-grid">
                      <label className="win-num-field">
                        <span>Protocol</span>
                        <select
                          className="win-select"
                          value={draft.network.customProxy.protocol}
                          onChange={(e) =>
                            updateCustomProxy({ protocol: e.target.value as ProxyProtocol })
                          }
                        >
                          <option value="http">HTTP</option>
                          <option value="socks4">SOCKS4</option>
                          <option value="socks5">SOCKS5</option>
                        </select>
                      </label>
                      <label className="win-num-field">
                        <span>Host / Server Address</span>
                        <input
                          className="win-input"
                          placeholder="127.0.0.1"
                          value={draft.network.customProxy.host}
                          onChange={(e) => updateCustomProxy({ host: e.target.value })}
                        />
                      </label>
                      <label className="win-num-field">
                        <span>Port (1–65535)</span>
                        <input
                          type="number"
                          min={1}
                          max={65535}
                          className="win-input"
                          value={draft.network.customProxy.port}
                          onChange={(e) => updateCustomProxy({ port: Number(e.target.value) })}
                        />
                      </label>
                    </div>

                    <label className="io-check-row" style={{ marginTop: 10 }}>
                      <input
                        type="checkbox"
                        checked={draft.network.customProxy.auth}
                        onChange={(e) => updateCustomProxy({ auth: e.target.checked })}
                      />
                      <span>{isVi ? "Yêu cầu xác thực (Requires authentication)" : "Requires authentication"}</span>
                    </label>

                    {draft.network.customProxy.auth && (
                      <div className="io-proxy-auth-grid">
                        <label className="win-num-field">
                          <span>Username</span>
                          <input
                            className="win-input"
                            value={draft.network.customProxy.username}
                            onChange={(e) => updateCustomProxy({ username: e.target.value })}
                          />
                        </label>
                        <label className="win-num-field">
                          <span>Password</span>
                          <input
                            type="password"
                            className="win-input"
                            value={draft.network.customProxy.password}
                            onChange={(e) => updateCustomProxy({ password: e.target.value })}
                          />
                        </label>
                      </div>
                    )}

                    {proxyError && <div className="io-validation-err">{proxyError}</div>}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === "updates" && (
            <div className="io-tab-panel">
              <section className="io-section">
                <h3 className="io-section-title">
                  {isVi ? "Tần suất kiểm tra cập nhật" : "Update Frequency"}
                </h3>
                <div className="io-radio-stack">
                  {(
                    [
                      {
                        id: "auto",
                        en: "Automatically download and install updates (Recommended)",
                        vi: "Tự động tải và cài đặt bản cập nhật (Khuyên dùng)",
                      },
                      {
                        id: "notify",
                        en: "Notify me only when new updates are available",
                        vi: "Chỉ thông báo khi có bản cập nhật mới",
                      },
                      {
                        id: "manual",
                        en: "Do not check automatically (Manual check)",
                        vi: "Không tự động kiểm tra (Kiểm tra thủ công)",
                      },
                    ] as { id: UpdateFrequency; en: string; vi: string }[]
                  ).map((opt) => (
                    <label key={opt.id} className="io-radio-row">
                      <input
                        type="radio"
                        name="io-update-freq"
                        checked={draft.updates.frequency === opt.id}
                        onChange={() =>
                          updateUpdates({
                            frequency: opt.id,
                            autoCheck: opt.id !== "manual",
                            autoDownload: opt.id === "auto",
                          })
                        }
                      />
                      <span>{isVi ? opt.vi : opt.en}</span>
                    </label>
                  ))}
                </div>

                <label className="io-check-row" style={{ marginTop: 12 }}>
                  <input
                    type="checkbox"
                    checked={draft.updates.betaChannel}
                    onChange={(e) => updateUpdates({ betaChannel: e.target.checked })}
                  />
                  <span>
                    {isVi
                      ? "Nhận các bản cập nhật thử nghiệm (Beta / Pre-release)"
                      : "Receive beta updates"}
                  </span>
                </label>
              </section>

              <hr className="io-divider" />

              <section className="io-section">
                <div className="io-check-row-between">
                  <div>
                    <div className="io-sub-strong">Porgan v2.2.0</div>
                    <div className="io-sub-muted">
                      {isVi
                        ? "Kiểm tra trực tiếp từ GitHub Releases (Sinh2022/Porgan)"
                        : "Checks directly against GitHub Releases (Sinh2022/Porgan)"}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="win-btn win-btn-accent"
                    disabled={updateChecking}
                    onClick={handleCheckUpdates}
                  >
                    {updateChecking
                      ? isVi ? "Đang kiểm tra..." : "Checking..."
                      : isVi ? "Kiểm tra ngay" : "Check for Updates"}
                  </button>
                </div>

                {updateErr && <div className="io-validation-err">{updateErr}</div>}
                {updateInfo && (
                  <div className="io-status-card">
                    <span>
                      {updateInfo.has_update
                        ? isVi
                          ? `Đã có phiên bản mới v${updateInfo.latest_version}!`
                          : `New version v${updateInfo.latest_version} is available!`
                        : isVi
                          ? `Bạn đang dùng phiên bản mới nhất (v${updateInfo.current_version}).`
                          : `You are up to date (v${updateInfo.current_version}).`}
                    </span>
                    <button
                      type="button"
                      className="win-btn compact"
                      onClick={() =>
                        invoke("open_external_url", {
                          url: updateInfo.asset_url || updateInfo.release_url,
                        })
                      }
                    >
                      <ExternalIcon size={12} />
                      <span>{updateInfo.has_update ? (isVi ? "Tải về" : "Download") : "Releases"}</span>
                    </button>
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === "privacy" && (
            <div className="io-tab-panel">
              <section className="io-section">
                <h3 className="io-section-title">
                  {isVi ? "Báo cáo lỗi & Phản hồi trực tiếp lên GitHub" : "GitHub Issue & Log Reporting"}
                </h3>
                <label className="io-check-row">
                  <input
                    type="checkbox"
                    checked={draft.privacy.sendCrashReports}
                    onChange={(e) => updatePrivacy({ sendCrashReports: e.target.checked })}
                  />
                  <span>
                    {isVi
                      ? "Cho phép đính kèm log chẩn đoán đã ẩn danh khi gửi báo lỗi lên GitHub"
                      : "Include sanitized crash reports & diagnostic logs when reporting to GitHub"}
                  </span>
                </label>

                <div className="io-status-card" style={{ marginTop: 10 }}>
                  <div>
                    <div className="io-sub-strong">
                      {ghStatus?.mode === "token"
                        ? isVi
                          ? "Gửi trực tiếp qua GitHub Token"
                          : "Direct Submit via GitHub Token"
                        : ghStatus?.mode === "gh_cli"
                          ? isVi
                            ? "Gửi trực tiếp qua GitHub CLI (gh)"
                            : "Direct Submit via GitHub CLI (gh)"
                          : isVi
                            ? "Mở form GitHub Issue điền sẵn trên trình duyệt"
                            : "Pre-filled GitHub Issue Form (Browser)"}
                    </div>
                    <div className="io-sub-muted">Sinh2022/Porgan/issues</div>
                  </div>
                  <div className="io-btn-row">
                    <button
                      type="button"
                      className="win-btn compact"
                      onClick={() => setShowTokenInput((v) => !v)}
                    >
                      {showTokenInput
                        ? isVi ? "Ẩn Token" : "Hide Token"
                        : isVi ? "Cấu hình Token" : "API Token"}
                    </button>
                    <button
                      type="button"
                      className="win-btn compact"
                      onClick={() => onOpenReportModal("bug")}
                    >
                      {isVi ? "Báo lỗi (kèm Log)" : "Report a Bug"}
                    </button>
                    <button
                      type="button"
                      className="win-btn win-btn-accent compact"
                      onClick={() => onOpenReportModal("feature")}
                    >
                      {isVi ? "Đề xuất tính năng" : "Request a Feature"}
                    </button>
                  </div>
                </div>

                {showTokenInput && (
                  <label className="win-num-field" style={{ marginTop: 8 }}>
                    <span>GitHub Personal Access Token (optional, stored locally)</span>
                    <input
                      type="password"
                      className="win-input"
                      placeholder="github_pat_... / ghp_..."
                      value={draft.privacy.githubToken}
                      onChange={(e) => updatePrivacy({ githubToken: e.target.value })}
                    />
                  </label>
                )}
              </section>

              <hr className="io-divider" />

              <section className="io-section">
                <h3 className="io-section-title">
                  {isVi ? "Sao lưu Cài đặt & Dọn dẹp Cache" : "Settings Backup & Maintenance"}
                </h3>
                <div className="io-btn-row">
                  <button type="button" className="win-btn" onClick={handleExportSettings}>
                    {isVi ? "Xuất cài đặt (.json)" : "Export Settings"}
                  </button>
                  <button type="button" className="win-btn" onClick={handleImportSettings}>
                    {isVi ? "Nhập cài đặt (.json)" : "Import Settings"}
                  </button>
                  <button type="button" className="win-btn" onClick={handleOpenLogFolder}>
                    {isVi ? "Mở thư mục Log" : "Open Log Folder"}
                  </button>
                  <button type="button" className="win-btn" onClick={handleClearCache}>
                    {isVi ? "Dọn bộ nhớ đệm (Clear Cache)" : "Clear Cache"}
                  </button>
                </div>
                {maintenanceMsg && <div className="io-maintenance-ok">{maintenanceMsg}</div>}
              </section>
            </div>
          )}
        </div>
      </div>

      {/* Zone 3: Bottom Action Bar */}
      <footer className="io-settings-footer">
        <button
          type="button"
          className="win-btn subtle"
          onClick={() => setConfirmResetOpen(true)}
        >
          <ResetIcon size={13} />
          <span>{t("settings.recommended")}</span>
        </button>

        <div className="io-footer-right">
          <button type="button" className="win-btn" onClick={handleCancel}>
            {t("settings.cancel")}
          </button>
          <button
            type="button"
            className="win-btn"
            disabled={!isDirty || !!proxyError || saving}
            onClick={() => handleApplyOrOk(false)}
          >
            {t("settings.apply")}
          </button>
          <button
            type="button"
            className="win-btn win-btn-accent"
            disabled={!!proxyError || saving}
            onClick={() => handleApplyOrOk(true)}
          >
            {t("settings.ok")}
          </button>
        </div>
      </footer>

      {confirmResetOpen && (
        <div className="cfg-modal-backdrop" onMouseDown={() => setConfirmResetOpen(false)}>
          <div
            className="cfg-modal io-confirm-dialog"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <h3 className="cfg-title">{t("settings.confirmResetTitle")}</h3>
            <p className="io-confirm-body">{t("settings.confirmResetBody")}</p>
            <div className="io-confirm-actions">
              <button
                type="button"
                className="win-btn"
                onClick={() => setConfirmResetOpen(false)}
              >
                {t("settings.confirmResetNo")}
              </button>
              <button
                type="button"
                className="win-btn win-btn-accent"
                onClick={() => {
                  setDraft(JSON.parse(JSON.stringify(DEFAULT_SYSTEM_SETTINGS)));
                  setDraftOutDir(defaultOutDir);
                  setConfirmResetOpen(false);
                }}
              >
                {t("settings.confirmResetYes")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
