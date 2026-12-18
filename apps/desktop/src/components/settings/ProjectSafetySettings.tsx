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

  const safetyTip = isVi
    ? "Organize Existing: mặc định xuất file _Organized (khi bật Ghi đè sẽ kiểm tra .bak và hỏi xác nhận). Multitrack Create: luôn tạo mới tại thư mục xuất, không bao giờ sửa WAV gốc."
    : "Organize Existing: writes _Organized copy by default (Overwrite verifies .bak and asks confirmation). Multitrack Create: always writes to Output Folder, never modifies source WAVs.";

  return (
    <div className="st-cat-stack">
      <div className="st-status-banner">
        <span className="st-status-dot ok" />
        <span>
          {settings.overwriteExisting
            ? isVi
              ? "Chế độ Ghi đè: Tạo & kiểm tra .bak + hỏi xác nhận"
              : "Overwrite mode: Verified .bak backup + confirmation"
            : isVi
            ? "Chế độ An toàn: Xuất bản sao _Organized, giữ nguyên file gốc"
            : "Safe mode: Writes _Organized copy, keeps original intact"}
        </span>
        <span className="st-help-tip" tabIndex={0} aria-label={safetyTip} data-tip={safetyTip}>
          ?
        </span>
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
          highlighted={highlightedId === "overwriteExisting"}
          onChange={(v) => onUpdateSettings({ overwriteExisting: v })}
        />
      </section>
    </div>
  );
};
