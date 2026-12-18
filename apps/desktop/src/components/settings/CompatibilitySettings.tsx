import React from "react";
import { CapabilityStatus, DAW_CAPABILITIES } from "../../settings/dawCapabilities";

interface CompatibilitySettingsProps {
  lang: string;
}

const STATUS_LABEL: Record<CapabilityStatus, string> = {
  full: "Full",
  partial: "Partial",
  read_only: "Read-only",
  unsupported: "Unsupported",
};

const CapPill: React.FC<{ status: CapabilityStatus }> = ({ status }) => (
  <span className={`st-cap-pill ${status}`}>{STATUS_LABEL[status]}</span>
);

export const CompatibilitySettings: React.FC<CompatibilitySettingsProps> = ({ lang }) => {
  const isVi = lang === "vi-VN";
  return (
    <div className="st-cat-stack" data-setting-id="dawCompatibility">
      <p className="st-row-desc">
        {isVi
          ? "Bảng năng lực được tạo trực tiếp từ cấu hình backend của Porgan. Các định dạng chỉ hỗ trợ một phần hoặc chỉ đọc được ghi chú rõ giới hạn."
          : "Derived directly from Porgan's shared DAW capability definitions. Partial or read-only limitations are explicitly noted."}
      </p>

      <div className="gs-table-wrap">
        <table className="gs-table st-compat-table">
          <thead>
            <tr>
              <th>DAW</th>
              <th>{isVi ? "Đọc" : "Inspect"}</th>
              <th>{isVi ? "Sắp xếp" : "Organize"}</th>
              <th>{isVi ? "Tạo mới" : "Create"}</th>
              <th>Bus</th>
              <th>{isVi ? "Màu" : "Color"}</th>
              <th>Tempo</th>
              <th>{isVi ? "Cắt/Fade" : "Silence"}</th>
              <th>Markers</th>
              <th>Gain-Stage</th>
            </tr>
          </thead>
          <tbody>
            {DAW_CAPABILITIES.map((d) => (
              <tr key={d.id}>
                <td>
                  <div className="st-compat-name">{d.name}</div>
                  <div className="st-compat-ext">{d.ext}</div>
                </td>
                <td><CapPill status={d.inspect} /></td>
                <td><CapPill status={d.organize} /></td>
                <td><CapPill status={d.createMultitrack} /></td>
                <td><CapPill status={d.busRouting} /></td>
                <td><CapPill status={d.colorSync} /></td>
                <td><CapPill status={d.tempoWrite} /></td>
                <td><CapPill status={d.silenceFades} /></td>
                <td><CapPill status={d.markersWrite} /></td>
                <td><CapPill status={d.gainStage} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="st-notes-list">
        {DAW_CAPABILITIES.filter((d) => d.limitationNote).map((d) => (
          <div key={d.id} className="st-info-card">
            <div className="st-info-card-title">
              {d.name} ({d.ext})
            </div>
            <p className="st-info-card-body">{d.limitationNote}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
