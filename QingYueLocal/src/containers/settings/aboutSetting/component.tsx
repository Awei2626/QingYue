import { Trans } from "react-i18next";
import { useState } from "react";
import AboutDialog, { RepositoryLink } from "./AboutDialog";
import packageJson from "../../../../package.json";

export default function AboutSetting() {
  const [open, setOpen] = useState(false);
  return <>
    <div className="setting-dialog-new-title">
      <Trans>Current version</Trans>
      <span>轻阅 QingYue {packageJson.version}</span>
    </div>
    <div className="setting-dialog-new-title">
      开源致谢 · Koodo Reader · App by Troye · AGPL-3.0
    </div>
    <div className="setting-dialog-new-title">
      <RepositoryLink />
      <button className="change-location-button" onClick={() => setOpen(true)}>
        开源许可与隐私政策
      </button>
    </div>
    {open && <AboutDialog close={() => setOpen(false)} />}
  </>;
}
