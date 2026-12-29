import type { ConfigService } from './storage';
type Totals = Record<string, number>;
type Day = {
  date: string;
  seconds: number;
};
const pad = (v: number) => String(v).padStart(2, '0');
function unpack(row: string) {
  const cut = row.lastIndexOf('-');
  return {
    key: row.slice(0, cut),
    seconds: Number(row.slice(cut + 1)) || 0
  };
}
export class ReadingTimeUtil {
  private book = '';
  private since = 0;
  private timer?: ReturnType<typeof setInterval>;
  private unregister?: () => void;
  constructor(private config: typeof ConfigService, private hooks: any = {}) {}
  static dateToKey(d: Date) {
    return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
  }
  static parseDateKey(s: string) {
    return new Date(s + 'T00:00:00');
  }
  static getDateLocale(lang: string) {
    return lang?.replace(/^([a-z]{2})([A-Z]{2})$/, '$1-$2') || 'en';
  }
  static formatMonthLabel(month, lang) {
    return new Date(2000, month, 1).toLocaleString(this.getDateLocale(lang), {
      month: 'short'
    });
  }
  static formatMonthYearLabel(d: Date, lang) {
    return d.toLocaleString(this.getDateLocale(lang), {
      month: 'long',
      year: 'numeric'
    });
  }
  static getWeekdayLabels(lang, width) {
    return Array.from({
      length: 7
    }, (_, i) => new Date(2023, 0, 1 + i).toLocaleString(this.getDateLocale(lang), {
      weekday: width
    }));
  }
  static formatDuration(s: number) {
    const minutes = Math.floor(s / 60);
    return minutes >= 60 ? Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm' : minutes ? minutes + 'm' : Math.floor(s) + 's';
  }
  getTotalSeconds(key) {
    return Number(this.config.getObjectConfig(key, 'readingTime', 0)) || 0;
  }
  private flush() {
    if (!this.book || !this.since) return;
    const now = Date.now();
    const delta = Math.floor((now - this.since) / 1000);
    if (delta < 1) return;
    const date = ReadingTimeUtil.dateToKey(new Date(now));
    const rows = this.config.getMapConfig(date, 'readingStats');
    let total = delta;
    const next = rows.filter(row => {
      const item = unpack(row);
      if (item.key !== this.book) return true;
      total += item.seconds;
      return false;
    });
    next.push(this.book + '-' + total);
    this.config.setOneMapConfig(date, next, 'readingStats');
    this.since += delta * 1000;
    this.config.setObjectConfig(this.book, this.getTotalSeconds(this.book) + delta, 'readingTime');
  }
  private visibility = () => {
    if (document.hidden) {
      this.flush();
      this.since = 0;
    } else if (!this.since) this.since = Date.now();
  };
  start(key: string) {
    this.stop();
    this.book = key;
    this.since = document.hidden ? 0 : Date.now();
    this.timer = setInterval(() => this.flush(), 15000);
    document.addEventListener('visibilitychange', this.visibility);
    this.unregister = this.hooks.registerUnloadHandler?.(() => {
      this.stop();
      this.hooks.onBeforeClose?.();
    });
  }
  stop() {
    if (!this.book) return;
    clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.visibility);
    this.unregister?.();
    this.flush();
    this.book = '';
    this.since = 0;
  }
  private totals(book = '', byBook = false) {
    const result: Totals = Object.create(null);
    const days = this.config.getAllMapConfig('readingStats');
    for (const day of Object.keys(days)) {
      if (!Array.isArray(days[day])) continue;
      for (const row of days[day]) {
        if (typeof row !== 'string' || !row.includes('-')) continue;
        const item = unpack(row);
        if (book && item.key !== book) continue;
        const id = byBook ? item.key : day;
        result[id] = (result[id] || 0) + item.seconds;
      }
    }
    return result;
  }
  getBookTotals() {
    return this.totals('', true);
  }
  getDailyTotals() {
    return this.totals();
  }
  getAllBookKeys() {
    return Object.keys(this.getBookTotals());
  }
  getLongestStreak(days: Totals) {
    let best = 0,
      run = 0,
      next = '';
    for (const key of Object.keys(days).sort()) {
      if (!days[key]) continue;
      run = key === next ? run + 1 : 1;
      best = Math.max(best, run);
      const d = ReadingTimeUtil.parseDateKey(key);
      d.setDate(d.getDate() + 1);
      next = ReadingTimeUtil.dateToKey(d);
    }
    return best;
  }
  getDateRange(preset: string) {
    const d = new Date(),
      end = ReadingTimeUtil.dateToKey(d);
    const span = {
      '7d': 7,
      '30d': 30,
      '3m': 90,
      '6m': 180,
      '1y': 365
    }[preset] || 30;
    d.setDate(d.getDate() - span + 1);
    return {
      start: ReadingTimeUtil.dateToKey(d),
      end
    };
  }
  getRangeStats(start: string, end: string, book = '') {
    const values = this.totals(book),
      days: Day[] = [];
    const last = ReadingTimeUtil.parseDateKey(end);
    for (let d = ReadingTimeUtil.parseDateKey(start); d <= last; d.setDate(d.getDate() + 1)) {
      const date = ReadingTimeUtil.dateToKey(d);
      days.push({
        date,
        seconds: values[date] || 0
      });
    }
    return days;
  }
  static bucketStats(days: Day[], {
    dailyLimit = 92,
    weeklyLimit = 365,
    lang = 'en'
  } = {}) {
    const groups = new Map<string, {
      label: string;
      title: string;
      seconds: number;
    }>();
    days.forEach(({
      date,
      seconds
    }, i) => {
      const k = days.length <= dailyLimit ? date : days.length <= weeklyLimit ? String(Math.floor(i / 7)) : date.slice(0, 7);
      const label = this.parseDateKey(date).toLocaleDateString(this.getDateLocale(lang), days.length > weeklyLimit ? {
        month: 'short',
        year: 'numeric'
      } : {
        month: 'numeric',
        day: 'numeric'
      });
      const point = groups.get(k) || {
        title: date,
        label,
        seconds: 0
      };
      point.seconds += seconds;
      groups.set(k, point);
    });
    return [...groups.values()];
  }
}
