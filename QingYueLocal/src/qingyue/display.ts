import { styleKeys, ConfigService } from './storage';
const lineColors = ['#FF0000', '#60A5FA', '#FF9900', '#2EFF2E'];
const colors = {
  background: ['#F3C9C9', '#FEF3CD', '#CEFACD', '#CDE9FA'],
  underline: lineColors,
  strikethrough: lineColors,
  wavy: lineColors
};
type Mark = {
  styleType: string;
  color: string;
};
export class HighlightUtil {
  constructor(private config: typeof ConfigService) {}
  convertNumberToHighlightValue(n: number): Mark {
    const legacy = ['#FEF3CD', '#FBFACC', '#CEFACD', '#CDE9FA', '#FF0000', '#000080', '#0000FF', '#2EFF2E'];
    return {
      styleType: n >= 4 && n <= 7 ? 'underline' : 'background',
      color: legacy[n] || legacy[0]
    };
  }
  getHighlightValue(value: string | number): Mark {
    if (!value) return this.convertNumberToHighlightValue(0);
    if (typeof value === 'number' || /^\d+$/.test(value)) return this.convertNumberToHighlightValue(Number(value));
    const [styleType, color] = value.split(/-(.+)/);
    return {
      styleType,
      color
    };
  }
  formatHighlightValue(value: Mark) {
    return value.styleType + '-' + value.color;
  }
  private get(name: string, index = 0) {
    return this.getHighlightValue(this.config.getReaderConfig(name) || 'background-' + colors.background[index]);
  }
  getNoteHighlightValue() {
    return this.get('noteHighlight', 1);
  }
  getTtsHighlightValue() {
    return this.get('ttsHighlight');
  }
  getSearchHighlightValue() {
    return this.get('searchHighlight');
  }
  saveNoteHighlightValue(v: Mark) {
    this.config.setReaderConfig('noteHighlight', this.formatHighlightValue(v));
  }
  saveSearchHighlightValue(v: Mark) {
    this.config.setReaderConfig('searchHighlight', this.formatHighlightValue(v));
  }
  saveTtsHighlightValue(v: Mark) {
    this.config.setReaderConfig('ttsHighlight', this.formatHighlightValue(v));
  }
  buildHighlightPreviewStyle(styleType: string, color: string): Record<string, string> {
    if (styleType === 'background') return {
      background: color
    };
    return {
      textDecorationLine: styleType === 'strikethrough' ? 'line-through' : 'underline',
      textDecorationColor: color,
      textDecorationStyle: styleType === 'wavy' ? 'wavy' : 'solid',
      textDecorationThickness: '2px',
      textDecorationSkipInk: 'none'
    };
  }
  buildSearchHighlightPreviewStyle = this.buildHighlightPreviewStyle;
  buildTtsHighlightPreviewStyle = this.buildHighlightPreviewStyle;
  private css(mark: Mark, pdf: boolean, dark: boolean) {
    const styles = this.buildHighlightPreviewStyle(mark.styleType, mark.color);
    if (styles.background) {
      const parts = mark.color.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
      if (parts) styles.background = 'rgba(' + parts.slice(1).map(n => parseInt(n, 16)).join(', ') + ', 0.8)';
      if (pdf) styles.mixBlendMode = dark ? 'screen' : 'multiply';
    }
    return Object.entries(styles).map(([k, v]) => k.replace(/[A-Z]/g, s => '-' + s.toLowerCase()) + ': ' + v + ';').join(' ');
  }
  buildSearchHighlightStyle(pdf = false, dark = false) {
    return this.css(this.getSearchHighlightValue(), pdf, dark);
  }
  buildTtsHighlightStyle(pdf = false, dark = false) {
    return this.css(this.getTtsHighlightValue(), pdf, dark);
  }
}
const themes = ['yellow 羊皮 89,68,41 233,216,188', 'green 护眼 54,80,62 197,231,207', 'light 白天 0,0,0 255,255,255', 'night 黑夜 255,255,255 44,47,49', 'sepia 古卷 93,64,55 245,235,220', 'blue 晨雾 28,52,84 230,240,250', 'purple 紫萝 68,42,84 240,230,250', 'pink 樱花 84,42,68 250,235,245', 'brown 木纹 74,54,42 240,230,215', 'gray 素雅 64,64,64 240,240,240', 'darkgreen 深林 200,220,200 25,35,30', 'darkblue 深海 200,210,230 20,30,45', 'coral 珊瑚 84,50,42 255,235,230', 'mint 薄荷 42,74,64 230,250,245', 'lavender 薰衣 54,42,74 245,240,255', 'cream 奶油 74,64,42 255,250,240', 'darkbrown 深棕 230,215,200 35,25,20', 'olive 橄榄 64,74,42 240,245,230', 'rose 玫瑰 84,42,54 255,240,245', 'slate 石板 54,64,74 235,240,245'].map(row => {
  const [key, title, ink, paper] = row.split(' ');
  const rgba = (v: string) => 'rgba(' + (['light', 'night'].includes(key) ? v : v.replaceAll(',', ', ')) + ',1)';
  return {
    key,
    title,
    textColor: rgba(ink),
    backgroundColor: rgba(paper)
  };
});
const languages: Record<string, string> = {
  en: 'English',
  zh: 'Chinese',
  zhCN: 'Chinese',
  zhTW: 'Traditional Chinese',
  ja: 'Japanese',
  ko: 'Korean',
  fr: 'French',
  es: 'Spanish',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  ru: 'Russian',
  ar: 'Arabic',
  hi: 'Hindi',
  nl: 'Dutch',
  tr: 'Turkish'
};
export const KookitConfig = {
  StyleKeys: styleKeys,
  PresetThemeList: themes,
  HighlightPresetColors: colors,
  HighlightStyleTypes: ['Highlight background', 'Underline', 'Strikethrough', 'Wavy underline'].map((label, i) => ({
    label,
    value: Object.keys(colors)[i]
  })),
  ContentRegxConfig: [['Default parser', 'Suitable for most txt files', ''], ['Chinese novel parser', 'Suitable for most Chinese novels, eg. 第一章，第2回', '^\\s*第[零〇一二三四五六七八九十百千万两0-9]+[章回卷节]'], ['English novel parser', 'Suitable for most English novels, eg. Chapter 1, Part II', '^\\s*(?:[Cc]hapter|[Bb]ook|[Pp]art)\\s+'], ['Number parser', 'Suitable for novels with number chapter titles, eg. 1, 2, 3', '^\\s*[一二三四五六七八九十百千万0-9]+[.、：:\\s-]+.+']].map(([label, subtitle, regex]) => ({
    label,
    value: label,
    subtitle,
    regex
  })),
  ConvertLangMap: languages,
  SpeechList: Object.entries(languages).map(([code, label]) => ({
    code,
    label,
    example: label
  })),
  CloudMode: 'production',
  CloudConfig: {
    cloudUrl: '',
    cloudCNUrl: ''
  },
  ThirdpartyConfig: {
    callbackUrl: '',
    cnCallbackUrl: ''
  },
  OfficialVoiceList: [] as {
    name: string;
  }[],
  SelfHostedVoiceList: [] as string[],
  AzureTTSVoiceList: [] as {
    name: string;
  }[],
  AiProviderList: [] as {
    id: string;
    name: string;
    defaultEndpoint: string;
    modelsEndpoint: string;
    authType: string;
  }[],
  DefaultPrompts: {
    aiAssistance: '',
    aiTranslate: '',
    aiDict: ''
  }
};
