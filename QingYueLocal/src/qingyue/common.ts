import { databaseList } from './sql.mjs';
const formats: Record<string, string> = {
  txt: 'text/plain',
  epub: 'application/epub+zip',
  pdf: 'application/pdf',
  mobi: 'application/x-mobipocket-ebook',
  azw: 'application/vnd.amazon.ebook',
  azw3: 'application/vnd.amazon.ebook',
  fb2: 'application/x-fictionbook+xml',
  djvu: 'image/vnd.djvu',
  cbz: 'application/vnd.comicbook+zip',
  cbt: 'application/x-cbt',
  chm: 'application/vnd.ms-htmlhelp',
  html: 'text/html',
  htm: 'text/html',
  xml: 'application/xml',
  md: 'text/markdown',
  rtf: 'application/rtf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  zip: 'application/zip',
  json: 'application/json',
  db: 'application/octet-stream',
  css: 'text/css',
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif'
};
export const CommonTool = {
  databaseList,
  configList: 'themeColors readingTime appVersion cloudSyncTime lastSyncTime recentBooks koreaderBooks recentAdd deletedBooks favoriteBooks bookCollection shelfList txtParsers aiModelConfig readingStats noteTags recordLocation thirdpartyToken sortedShelfList kindleDeviceList opdsCatalogs opdsCatalogList'.split(' '),
  EmailProviders: ['gmail.com', 'outlook.com', 'qq.com', '163.com'],
  getMimeType(ext: string) {
    return formats[ext.toLowerCase().replace(/^\./, '')];
  },
  arrayBufferToBase64(data: ArrayBuffer) {
    const bytes = new Uint8Array(data);
    let text = '';
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(text);
  },
  base64ToArrayBuffer(text: string) {
    return Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer;
  },
  async generateSHA256Hash(text: string) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), v => v.toString(16).padStart(2, '0')).join('');
  },
  getDisableThinkingParams(provider: string) {
    if (provider === 'openai') return {
      reasoning_effort: 'none'
    };
    return provider === 'qwen' ? {
      enable_thinking: false
    } : {};
  }
};
