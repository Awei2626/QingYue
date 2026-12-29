import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAppStore } from "../../../store/useAppStore";
import { generateSyncRecord } from "../../../utils/common";
import { backup } from "../../../utils/file/backup";
import { restore } from "../../../utils/file/restore";

export default function BackupSetting() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const refresh = useAppStore((s) => s.handleFetchBooks);
  const [busy, setBusy] = useState(false);
  async function run(action: typeof backup | typeof restore) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await action();
      if (result === "cancel") return;
      if (result !== "success") throw new Error("Local operation failed");
      await refresh();
      await generateSyncRecord();
      toast.success(t("Execute successful"));
      if (action === restore) navigate("/manager/home");
    } catch (error) {
      console.error(error);
      toast.error(t(action === backup ? "Backup failed" : "Restore failed"));
    } finally {
      toast.dismiss("backup");
      setBusy(false);
    }
  }
  return <>
    {([["Backup library", backup], ["Restore library", restore]] as const).map(([label, action]) => (
      <div key={label} className="setting-dialog-new-title">{t(label)}
        <button className="change-location-button" disabled={busy} onClick={() => run(action)}><Trans>Local</Trans></button>
      </div>
    ))}
  </>;
}
