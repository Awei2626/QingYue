import { useEffect, useRef, useState } from "react";
import pkg from "../../../../package.json";
import { documents } from "./documents";
import "./about.css";

export function RepositoryLink() {
  return (
    <a className="qy-repository" href="https://github.com/Awei2626/QingYue" rel="noreferrer">
      GitHub 源码 ↗
    </a>
  );
}

export default function AboutDialog({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, select] = useState<number | null>(null);
  const [text, setText] = useState("");
  const back = () => page === null ? close() : select(null);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  useEffect(() => {
    if (page === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    fetch("./" + documents[page][1], { signal })
      .then(response => {
        if (!response.ok) throw Error("Missing asset");
        return response.text();
      })
      .then(value => { if (!signal.aborted) setText(value); })
      .catch(() => { if (!signal.aborted) setText("文档读取失败，请返回重试。"); });
    return () => controller.abort();
  }, [page]);

  return (
    <dialog className="qy-about" ref={dialog} aria-labelledby="qy-title"
      onCancel={e => { e.preventDefault(); back(); }}
      onClick={e => { if (e.target === dialog.current) close(); }}>
      <div className="qy-body">
        <div className="qy-heading">
          <strong id="qy-title">{page === null ? "关于轻阅" : documents[page][0]}</strong>
          <button type="button" data-qy-back onClick={back}>{page === null ? "关闭" : "返回"}</button>
        </div>
        <div className="qy-index" hidden={page !== null}>
          <strong>轻阅 QingYue {pkg.version}</strong>
          <div><RepositoryLink /></div>
          <div>基于 Koodo Reader 修改 · App by Troye</div>
          <div>AGPL-3.0 · 使用 chmlib-ts（LGPL-2.1）</div>
          {documents.map(([label, path], i) => (
            <button type="button" key={path} onClick={() => { setText(""); select(i); }}>
              {label}<span aria-hidden="true">›</span>
            </button>
          ))}
        </div>
        {page !== null && <pre tabIndex={0}>{text || "正在读取…"}</pre>}
      </div>
    </dialog>
  );
}
