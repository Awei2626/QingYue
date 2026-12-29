import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ConfigService as c, CollectionUtil, HighlightUtil, ReadingTimeUtil, CommonTool, SqlStatement } from './index';
beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, v: string) => data.set(key, v),
    removeItem: (key: string) => data.delete(key)
  });
  vi.stubGlobal('window', {
    currentBookKey: ''
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it('keeps original locations and unknown fields when one book changes', () => {
  const record = {
    a: {
      count: '83',
      percentage: '0.5',
      xpath: 'p[83]',
      future: 1
    },
    b: {
      percentage: '0.25'
    }
  };
  localStorage.setItem('recordLocation', JSON.stringify(record));
  expect(c.getObjectConfig('a', 'recordLocation')).toEqual(record.a);
  c.setObjectConfig('b', {
    percentage: '0.3'
  }, 'recordLocation');
  expect(JSON.parse(localStorage.getItem('recordLocation')!).a).toEqual(record.a);
  localStorage.setItem('recordLocation', 'broken');
  expect(() => c.setObjectConfig('b', {}, 'recordLocation')).toThrow();
  expect(localStorage.getItem('recordLocation')).toBe('broken');
});
it('isolates per-book settings, favorites and shelf memberships', () => {
  localStorage.setItem('readerConfig', '{"fontSize":"18","lang":"zhCN"}');
  localStorage.setItem('seperateStyleBooks', '["a"]');
  localStorage.setItem('seperateStyleConfig', '{"a":{"fontSize":"23","phoneTop":8}}');
  (window as any).currentBookKey = 'a';
  expect(c.getReaderConfig('fontSize')).toBe('23');
  c.setReaderConfig('fontSize', '25');
  expect(c.getObjectConfig('a', 'seperateStyleConfig')).toEqual({
    fontSize: '25',
    phoneTop: 8
  });
  (window as any).currentBookKey = 'b';
  expect(c.getReaderConfig('fontSize')).toBe('18');
  for (const k of ['b', 'a', 'b']) c.setListConfig(k, 'favoriteBooks');
  expect(c.getAllListConfig('favoriteBooks')).toEqual(['b', 'a']);
  c.setOneMapConfig('周末', ['a', 'b'], 'shelfList');
  c.setMapConfig('通勤', 'b', 'shelfList');
  expect(c.getFromAllMapConfig('b', 'shelfList')).toEqual(['周末', '通勤']);
  c.deleteFromAllMapConfig('b', 'shelfList');
  expect(c.getMapConfig('周末', 'shelfList')).toEqual(['a']);
});
it('preserves collection fields and moves a book only once', () => {
  const u = new CollectionUtil(c);
  const a = u.createCollection('一', ['a', 'b']),
    b = u.createCollection('二', []);
  expect(u.addBooksToCollection(b.key, ['b', 'b'])).toEqual({
    added: 1,
    movedFrom: ['一']
  });
  expect(u.getCollection(a.key)?.books).toEqual(['a']);
  expect(u.getRecentBookKey('b')).toBe(b.key);
});
it('adds seconds to legacy daily records without counting background time', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2025, 6, 1, 12));
  const doc = Object.assign(new EventTarget(), {
    hidden: false
  });
  vi.stubGlobal('document', doc);
  localStorage.setItem('readingStats', '{"2025-07-01":["my-book-6","other-3"]}');
  localStorage.setItem('readingTime', '{"my-book":9}');
  const u = new ReadingTimeUtil(c);
  u.start('my-book');
  vi.advanceTimersByTime(3000);
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  vi.advanceTimersByTime(5000);
  u.stop();
  u.stop();
  expect(u.getBookTotals()).toEqual({
    'my-book': 9,
    other: 3
  });
  expect(u.getDailyTotals()).toEqual({
    '2025-07-01': 12
  });
  expect(u.getTotalSeconds('my-book')).toBe(12);
});
it('round trips note tags, highlights and cover bytes', () => {
  const row = {
    key: 'n',
    date: {
      year: 2026
    },
    tag: ['aa', '中文']
  };
  const saved = SqlStatement.jsonToSqlite.notes(row);
  expect(SqlStatement.sqliteToJson.notes(saved)).toMatchObject(row);
  const h = new HighlightUtil(c);
  h.saveSearchHighlightValue({
    styleType: 'wavy',
    color: '#232323'
  });
  expect(c.getReaderConfig('searchHighlight')).toBe('wavy-#232323');
  expect(h.buildSearchHighlightStyle()).toContain('#232323');
  const data = new Uint8Array([0, 1, 127, 255]).buffer;
  expect(CommonTool.base64ToArrayBuffer(CommonTool.arrayBufferToBase64(data))).toEqual(data);
});
