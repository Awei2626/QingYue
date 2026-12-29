// The WebView origin and the v1 JSON keys are part of the on-device format.
// Books and bookmarks remain in localForage. Never initialize or migrate on read.
export const styleKeys = 'backgroundColor textColor fontSize margin pageGap letterSpacing paraSpacing scale brightness fontFamily subFontFamily lineHeight textAlign textOrientation convertChinese selectAction fullTranslationMode readerMode pdfReaderMode isBold isIndent isSliding isUnderline isShadow isItalic isInvert isBionic isHyphenation isOrphanWidow isKeepPDFBackground isAllowScript isStartFromEven'.split(' ');
function read(name: string, list = false, writing = false): any {
  const raw = localStorage.getItem(name);
  if (raw !== null && !(list && raw === "{}")) {
    try {
      const data = JSON.parse(raw);
      if (data && typeof data === "object" && Array.isArray(data) === list) return data;
    } catch {}
    if (writing) throw new Error("无法读取原配置，已保留原数据 " + name);
  }
  return list ? [] : {};
}
function save(name, value) {
  localStorage.setItem(name, JSON.stringify(value));
}
function log(path, operation = "update") {
  const entries = read("syncRecord", false, true);
  entries[path] = {
    operation,
    time: Date.now()
  };
  save("syncRecord", entries);
}
function change(name, key, value, group = 'objectConfig', remove = false) {
  const table = read(name, false, true);
  if (remove) delete table[key];else Object.defineProperty(table, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true
  });
  save(name, table);
  log('config.' + (name === 'readerConfig' ? 'readerConfig.browser' : group + '.' + name) + '.' + key, remove ? 'delete' : 'update');
}
function bookFor(key) {
  const book = typeof window !== 'undefined' && (window as any).currentBookKey;
  return book && styleKeys.includes(key) && read("seperateStyleBooks", true).includes(book) ? book : null;
}
function members(table, key): any[] {
  return Object.hasOwn(table, key) && Array.isArray(table[key]) ? table[key] : [];
}
export class ConfigService {
  static getItem(key) {
    return localStorage.getItem(key);
  }
  static setItem(key, value) {
    localStorage.setItem(key, value);
  }
  static removeItem(key) {
    localStorage.removeItem(key);
  }
  static getReaderConfig(key): any {
    const book = bookFor(key);
    if (book) {
      const styles = read("seperateStyleConfig")[book];
      if (styles && Object.hasOwn(styles, key)) return styles[key];
    }
    return read("readerConfig")[key];
  }
  static setReaderConfig(key, value) {
    const book = bookFor(key);
    if (book) {
      const styles = read("seperateStyleConfig")[book];
      change("seperateStyleConfig", book, {
        ...styles,
        [key]: value
      });
    } else change("readerConfig", key, value);
  }
  static getAllObjectConfig(name) {
    return read(name);
  }
  static getObjectConfig(key, name, fallback: any = undefined): any {
    const table = read(name);
    return Object.hasOwn(table, key) ? table[key] ?? fallback : fallback;
  }
  static setObjectConfig(key, value, name) {
    change(name, key, value);
  }
  static setAllObjectConfig(value, name) {
    save(name, value);
  }
  static deleteObjectConfig(key, name) {
    change(name, key, null, 'objectConfig', true);
  }
  static getAllListConfig(name): any[] {
    return read(name, true);
  }
  static setAllListConfig(items, name) {
    save(name, items);
    log('config.listConfig.general.' + name);
  }
  static setListConfig(key, name) {
    this.setAllListConfig([key, ...read(name, true, true).filter(x => x !== key)], name);
  }
  static deleteListConfig(key, name) {
    this.setAllListConfig(read(name, true, true).filter(x => x !== key), name);
  }
  static getAllMapConfig(name) {
    return read(name);
  }
  static getMapConfig(key, name) {
    return members(read(name), key);
  }
  static getFromAllMapConfig(item, name) {
    const table = read(name);
    return Object.keys(table).filter(group => members(table, group).includes(item));
  }
  static setOneMapConfig(group, items, name) {
    change(name, group, items, 'mapConfig');
  }
  static setMapConfig(group, item, name) {
    const old = this.getMapConfig(group, name);
    if (!old.includes(item)) this.setOneMapConfig(group, [item, ...old], name);
  }
  static deleteFromMapConfig(group, item, name) {
    this.setOneMapConfig(group, this.getMapConfig(group, name).filter(x => x !== item), name);
  }
  static deleteFromAllMapConfig(item, name) {
    for (const group of this.getFromAllMapConfig(item, name)) this.deleteFromMapConfig(group, item, name);
  }
  static deleteMapConfig(group, name) {
    change(name, group, null, 'mapConfig', true);
  }
  static getAllSyncRecord() {
    return read('syncRecord');
  }
  static setAllSyncRecord(records) {
    save('syncRecord', records);
  }
  static setSyncRecord({
    type,
    catergory,
    name,
    key
  }, record) {
    const entries = read('syncRecord', false, true);
    entries[[type, catergory, name, key].join('.')] = record;
    save('syncRecord', entries);
  }
}
