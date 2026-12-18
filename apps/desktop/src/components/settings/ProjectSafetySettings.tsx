import React from "react";
import { AppSettings } from "../../types";
import { ToggleSettingRow } from "./SettingRow";

interface ProjectSafetySettingsProps {
  settings: AppSettings;
  highlightedId: string | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export const ProjectSafetySettings: React.FC<ProjectSafetySettingsProps> = ({
  settings,
  highlightedId,
  onUpdateSettings,
}) => {
  const isVi = settings.system.general.language === "vi-VN";

  return (
    <div className="st-cat-stack">
      <div className="st-safety-grid">
        <div className="st-info-card">
          <div className="st-info-card-title">
            {isVi ? "1. Sắp xếp Project có sẵn (Organize Existing)" : "1. Organize Existing Project"}
          </div>
          <p className="st-info-card-body">
            {settings.overwriteExisting
              ? isVi
                ? "Đang bật chế độ GHI ĐÈ: Porgan sẽ tạo bản sao lưu <tên_file>.bak cùng thư mục, kiểm tra đọc được bản sao lưu rồi mới ghi đè file gốc (và luôn hỏi xác nhận trước khi chạy)."
                : "OVERWRITE enabled: Porgan creates <project>.bak in the same folder, verifies the backup is readable, asks for final confirmation, and only then replaces the original file."
              : isVi
              ? "An toàn mặc định: Porgan luôn xuất ra file mới có hậu tố _Organized (ví dụ Song_Organized.npr), giữ nguyên 100% file project gốc."
              : "Safe by default: Porgan writes a new copy with _Organized suffix (e.g. Song_Organized.npr) and leaves your original project untouched."}
          </p>
        </div>

        <div className="st-info-card">
          <div className="st-info-card-title">
            {isVi ? "2. Tạo Project từ Multitrack WAV" : "2. Create New Multitrack Project"}
          </div>
          <p className="st-info-card-body">
            {isVi
              ? "Luôn tạo file project mới tại Thư mục xuất đã chọn. Không bao giờ ghi đè, di chuyển hay xóa các file WAV stem gốc."
              : "Always writes brand-new project files into your configured Output Folder. Never overwrites, moves, or deletes your original WAV stems."}
          </p>
        </div>
      </div>

      <section className="st-group">
        <h3 className="st-group-title">{isVi ? "Chính sách ghi đè & Sao lưu" : "Overwrite & Backup Policy"}</h3>
        <ToggleSettingRow
          id="overwriteExisting"
          label={
            isVi
              ? "Ghi đè trực tiếp file project gốc (kèm sao lưu .bak)"
              : "Overwrite original project file (with verified .bak backup)"
          }
          description={
            isVi
              ? "Chỉ áp dụng cho thao tác Sắp xếp Project có sẵn. Nếu tạo hoặc kiểm tra .bak thất bại, Porgan sẽ tự động hủy thao tác ghi đè."
              : "Applies only to Organize Existing Project. Porgan verifies <project>.bak exists and is readable before replacing the original, and aborts immediately if backup fails."
          }
          checked={settings.overwriteExisting}
          dangerHint
          warning={
            settings.overwriteExisting
              ? isVi
                ? "Cảnh báo: Đang bật ghi đè file gốc. Porgan sẽ hiển thị hộp thoại xác nhận đường dẫn nguồn và file .bak trước khi thực thi."
                : "Warning: Original file replacement is enabled. A confirmation dialog showing the source path and .bak backup will appear before writing."
              : null
          }
          highlighted={highlightedId === "overwriteExisting"}
          onChange={(v) => onUpdateSettings({ overwriteExisting: v })}
        />
      </section>
    </div>
  );
};
