// SQL export for the optional file backend. Android's default book store is IndexedDB.
const models = {
  books: 'key name author description md5 cover format publisher size page path charset published modified identifier language subject rights isbn layout',
  notes: 'key bookKey date chapter chapterIndex text cfi range notes percentage color tag type',
  bookmarks: 'key bookKey cfi label percentage chapter',
  words: 'key bookKey date word chapter sentence',
  plugins: 'key type displayName icon version autoValue config langList voiceList scriptSHA256 script'
};
const jsonFields = new Set(['tag', 'date', 'config', 'langList', 'voiceList']);
const numeric = new Set(['size', 'page', 'chapterIndex']);
export const databaseList = Object.keys(models);
function forTables(fn) {
  return Object.fromEntries(databaseList.map(t => [t, fn(t, models[t].split(' '))]));
}
function decode(k, v) {
  if (jsonFields.has(k) && typeof v === 'string' && v) {
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }
  return v;
}
const convert = forTables(() => row => row == null ? row : Object.fromEntries(Object.entries(row).map(([k, v]) => [k, decode(k, v)])));
const encode = forTables((_, cols) => row => Object.fromEntries(cols.map(k => {
  const value = row[k];
  return [k, value == null ? null : jsonFields.has(k) ? JSON.stringify(value) : value];
})));
const insert = forTables((t, cols) => 'INSERT OR REPLACE INTO ' + t + ' (' + cols.join(',') + ') VALUES (' + cols.map(c => '@' + c).join(',') + ')');
const byKeys = field => forTables(t => keys => 'SELECT * FROM ' + t + ' WHERE ' + field + ' IN (' + keys.map(() => '?').join(',') + ')');
export const SqlStatement = {
  jsonToSqlite: encode,
  sqliteToJson: convert,
  sqlStatement: {
    createTableStatement: forTables((t, cols) => 'CREATE TABLE IF NOT EXISTS ' + t + ' (' + cols.map(k => k + (k === 'key' ? ' TEXT PRIMARY KEY' : numeric.has(k) ? ' INTEGER' : ' TEXT')).join(',') + ')'),
    migrateStatement: {},
    saveStatement: insert,
    updateStatement: insert,
    getAllStatement: forTables(t => 'SELECT * FROM ' + t),
    getKeysStatement: forTables(t => 'SELECT key FROM ' + t),
    getStatement: forTables(t => 'SELECT * FROM ' + t + ' WHERE key=?'),
    getByKeysStatement: byKeys('key'),
    getByBookKeysStatement: byKeys('bookKey'),
    getByBookKeyStatement: forTables(t => 'SELECT * FROM ' + t + ' WHERE bookKey=?'),
    deleteStatement: forTables(t => 'DELETE FROM ' + t + ' WHERE key=?'),
    deleteByBookKeyStatement: forTables(t => 'DELETE FROM ' + t + ' WHERE bookKey=?'),
    deleteAllStatement: forTables(t => 'DELETE FROM ' + t)
  }
};
