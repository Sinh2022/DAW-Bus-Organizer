import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { WRITABLE_DAW_CAPABILITIES } from "../../settings/dawCapabilities";
import { validateTargetDaws } from "../../settings/settingsValidation";
import { AppSettings } from "../../types";
import { FolderIcon, FolderOpenIcon } from "../Icons";
import { SettingRow, ToggleSettingRow } from "./SettingRow";

interface DawExportSettingsProps {
  settings: AppSettings;
  defaultOutDir: string;
  highlightedId: string | null;
  onUpdateSettings: (patch: Partial<AppSettings>, opts?: { immediate?: boolean }) => void;
}

interface DirCheckResult {
  exists: boolean;
  writable: boolean;
  resolved: string;
  warning?: string | null;
}

export const DawExportSettings: React.FC<DawExportSettingsProps> = ({
  settings,
  defaultOutDir,
  highlightedId,
  onUpdateSettings,
}) => {
  const isVi = settings.system.general.language === "vi-VN";
  const resolvedOutDir = settings.mtOutDir || defaultOutDir;
  const [dirCheck, setDirCheck] = useState<DirCheckResult | null>(null);

  useEffect(() => {
    let active = true;
    if (!resolvedOutDir.trim()) {
      setDirCheck(null);
      return;
    }
    invoke<DirCheckResult>("check_dir_writable", { path: resolvedOutDir })
      .then((res) => {
        if (active) setDirCheck(res);
      })
      .catch(() => {
        if (active) setDirCheck(null);
      });
    return () => {
      active = false;
    };
  }, [resolvedOutDir]);

  const dawError = validateTargetDaws(settings.mtTargetDaws);

  const handleBrowse = async () => {
    const selected = await openDialog({
      directory: true,
      multiple: false,
      defaultPath: resolvedOutDir || undefined,
      title: isVi ? "Chọn thư mục lưu mặc định" : "Select Default Project Output Folder",
    });
    if (typeof selected === "string" && selected) {
      onUpdateSettings({ mtOutDir: selected });
    }
  };

  const toggleDaw = (id: string) => {
    const cur = settings.mtTargetDaws || [];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    onUpdateSettings({ mtTargetDaws: next });
  };

  return (
    <div className="st-cat-stack">
      <section className="st-group">
        <h3 className="st-group-title">{isVi ? "Thư mục xuất Multitrack mặc định" : "Default Output Folder"}</h3>
        <div
          data-setting-id="mtOutDir"
          className={`st-block-card ${highlightedId === "mtOutDir" ? "st-row-highlight" : ""}`}
        >
          <div className="st-row-label-line">
            <span className="st-row-label">
              {isVi ? "Thư mục lưu Project mới" : "Default project output folder"}
            </span>
          </div>
          <p className="st-row-desc">
            {isVi
              ? "Áp dụng mặc định cho các phiên Tạo Project từ Multitrack WAV (bạn vẫn có thể đổi riêng trong từng phiên)."
              : "Destination for newly created multitrack DAW projects. You can still override this per session in the Multitrack workspace."}
          </p>
          <div className="win-input-group">
            <input
              className="win-input"
              aria-label="Default project output folder"
              value={settings.mtOutDir}
              placeholder={defaultOutDir}
              onChange={(e) => onUpdateSettings({ mtOutDir: e.target.value }, { immediate: false })}
            />
            <button type="button" className="win-btn" onClick={handleBrowse}>
              <FolderIcon size={13} />
              <span>{isVi ? "Chọn..." : "Browse..."}</span>
            </button>
            <button
              type="button"
              className="win-btn subtle"
              disabled={!resolvedOutDir}
              onClick={() => invoke("reveal_in_explorer", { path: resolvedOutDir }).catch(() => {})}
            >
              <FolderOpenIcon size={13} />
              <span>{isVi ? "Mở" : "Open"}</span>
            </button>
            <button
              type="button"
              className="win-btn subtle"
              onClick={() => onUpdateSettings({ mtOutDir: defaultOutDir })}
            >
              {isVi ? "Mặc định" : "Reset"}
            </button>
          </div>
          {dirCheck && (
            <div className={`st-dir-status ${dirCheck.writable ? "ok" : "warn"}`}>
              <span>
                {dirCheck.writable
                  ? isVi
                    ? `Đường dẫn hợp lệ & có quyền ghi: ${dirCheck.resolved}`
                    : `Accessible & writable: ${dirCheck.resolved}`
                  : dirCheck.warning ||
                    (isVi ? "Thư mục không khả dụng hoặc không có quyền ghi." : "Directory is unavailable or not writable.")}
              </span>
            </div>
          )}
        </div>

        <ToggleSettingRow
          id="mtCreateSubfolder"
          label={isVi ? "Tạo thư mục con theo tên Project" : "Create a project-named subfolder"}
          description={
            isVi
              ? "Tự động tạo thư mục riêng bằng tên bài hát đã làm sạch ký tự đặc biệt."
              : "Creates a dedicated folder using the sanitized project name inside the output folder."
          }
          checked={settings.mtCreateSubfolder}
          highlighted={highlightedId === "mtCreateSubfolder"}
          onChange={(v) => onUpdateSettings({ mtCreateSubfolder: v })}
        />

        <ToggleSettingRow
          id="mtCopyAudio"
          label={isVi ? "Sao chép file WAV vào thư mục Audio/ của Project" : "Copy WAV files into the project Audio/ folder"}
          description={
            isVi
              ? "Giúp Project tự chứa độc lập khi chuyển sang máy khác (tốn thêm dung lượng đĩa). Không bao giờ xóa hay di chuyển file WAV gốc."
              : "Copies stems into Audio/ so the project is self-contained and portable (uses extra disk space). Source WAV files are never moved or deleted; copied count and bytes are verified."
          }
          checked={settings.mtCopyAudio}
          highlighted={highlightedId === "mtCopyAudio"}
          onChange={(v) => onUpdateSettings({ mtCopyAudio: v })}
        />
      </section>

      <section className="st-group">
        <div className="st-group-head-row">
          <div>
            <h3 className="st-group-title">
              {isVi ? "Danh sách DAW đích mặc định" : "Default Target DAWs"}
            </h3>
            <p className="st-row-desc">
              {isVi
                ? "Đồng bộ trực tiếp với màn hình Tạo từ Multitrack. Cần chọn ít nhất 1 DAW."
                : "Synchronized canonically with the Multitrack workspace selector. At least one target DAW is required."}
            </p>
          </div>
          <span className="win-pill accent">
            {settings.mtTargetDaws.length} / {WRITABLE_DAW_CAPABILITIES.length}{" "}
            {isVi ? "đã chọn" : "selected"}
          </span>
        </div>

        <div
          data-setting-id="mtTargetDaws"
          className={`st-daw-grid ${highlightedId === "mtTargetDaws" ? "st-row-highlight" : ""}`}
        >
          {WRITABLE_DAW_CAPABILITIES.map((daw) => {
            const checked = settings.mtTargetDaws.includes(daw.id);
            const isPartial = daw.silenceFades === "partial" || daw.gainStage === "partial";
            return (
              <label key={daw.id} className={`st-daw-card ${checked ? "selected" : ""}`}>
                <div className="st-daw-card-top">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDaw(daw.id)}
                  />
                  <span className="st-daw-name">{daw.name}</span>
                  <span className="st-daw-ext">{daw.ext}</span>
                  <span className={`st-cap-pill ${isPartial ? "partial" : "full"}`}>
                    {isPartial ? "Partial" : "Full"}
                  </span>
                </div>
                <div className="st-daw-summary">{daw.summary}</div>
              </label>
            );
          })}
        </div>
        {dawError && <div className="st-inline-err">{dawError}</div>}
      </section>
    </div>
  );
};
