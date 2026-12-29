// QingYue, 2026-12-28: retain ZIP and TAR comics only.
export const mimetype = {
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
  zip: "application/zip",
  tar: "application/x-tar",
  html: "text/html",
  htm: "text/html",
  xml: "text/xml",
  xhtml: "application/xhtml+xml",
  css: "text/css",
  bmp: "image/bmp",
  ico: "image/x-icon",
  chm: "application/vnd.ms-htmlhelp",
  mht: "application/x-mimearchive",
  mhtml: "application/x-mimearchive",
};
export const mimetypeReverse = {
  "image/svg+xml": "svg",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/zip": "zip",
  "application/x-tar": "tar",
  "text/html": "html",
  "text/xml": "xml",
  "application/xhtml+xml": "xhtml",
  "text/css": "css",
  "image/bmp": "bmp",
  "image/x-icon": "ico",
  "application/vnd.ms-htmlhelp": "chm",
  "application/x-mimearchive": "mhtml",
};
export const removeExtraQuestionMark = (html: any) => {
  return html
    .replaceAll("–?", "–")
    .replaceAll("“?", "“")
    .replaceAll("”?", "”")
    .replaceAll("©?", "©")
    .replaceAll("’?", "’")
    .replaceAll("“?", "“")
    .replaceAll("…?", "…")
    .replaceAll("—?", "—")
    .replaceAll("‘?", "‘")
    .replaceAll("“?", "“");
};
