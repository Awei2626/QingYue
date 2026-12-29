// QingYue, 2026-12-28: retain ZIP and TAR comics only.
import Chapter from "../model/chapter";
import ChapterDoc from "../model/chapterDoc";
import {
  createIframe,
  getActualOffsetLeft,
  getActualOffsetTop,
} from "../utils/layoutUtil";
import GeneralParser from "../utils/generalParser";
import { makeComicBook } from "../libs/comic-book";
import GeneralRender from "./GeneralRender";
import untar from "js-untar";
import { getCache } from "../libs/cache.js";
import JSZip from "jszip";
import { getSectionGap, isElectron } from "../utils/common";
import {
  createPDFIframe,
  handleIOSScrollPage,
  handlePDFLayout,
  handleScrollPDFPosition,
  isPDFScrolledIntoView,
} from "../utils/pdfUtil.js";
import { handleScrollPage } from "../utils/navigationUtil.js";

class ComicRender extends GeneralRender {
  comicBuffer: ArrayBuffer;
  readerMode: string;
  book: any;
  format: string;
  chapterList: Chapter[];
  chapterDocList: ChapterDoc[];
  element: any;
  getTarBuffer: (entryPath: string, filePath: string) => Promise<ArrayBuffer>;
  getZipBuffer: (entryPath: string, filePath: string) => Promise<ArrayBuffer>;
  getTarEntries: (
    filePath: string
  ) => Promise<{ entryPath: string; size: number; fileName: string }[]>;
  getZipEntries: (
    filePath: string
  ) => Promise<{ entryPath: string; size: number; fileName: string }[]>;
  filePath: string;
  scrollComicInterval: any = null;
  isStartFromEven: string = "no";
  // 页数据放在 chapterDocList 里的格式（CB*、固定版式 EPUB/MOBI）才支持
  // “从偶数页开始渲染”。PPTX/XPS/DjVu 沿用漫画的多 iframe 结构，但页数据
  // 在自己的数组里（slides/pages），前置一页会让索引与页号错开，显式关闭
  isStartFromEvenSupported: boolean = true;
  constructor(comicBuffer: ArrayBuffer, config: any) {
    super(config);
    this.isPaginated = true;
    this.comicBuffer = comicBuffer;
    this.readerMode = config.readerMode;
    this.isStartFromEven = config.isStartFromEven || "no";
    this.format = config.format;
    this.chapterList = [];
    this.chapterDocList = [];
    this.book = "";
    this.element = "";
    this.getTarBuffer = config.getTarBuffer;
    this.getZipBuffer = config.getZipBuffer;
    this.getTarEntries = config.getTarEntries;
    this.getZipEntries = config.getZipEntries;
    this.filePath = config.filePath;
  }
  // 只有双页模式才有左右页配对，单页/滚动模式下与 PdfRender 一致地忽略该设置
  get isStartFromEvenPage(): boolean {
    return (
      this.isStartFromEvenSupported &&
      this.isStartFromEven === "yes" &&
      this.readerMode === "double"
    );
  }
  // 起始空白页固定占列表第一个位置
  isBlankChapterDoc(chapterDocIndex: number): boolean {
    return this.isStartFromEvenPage && chapterDocIndex === 0;
  }
  createBlankChapterDoc() {
    return {
      label: "",
      href: "",
      text: {
        load: async () => "",
        unload: async () => {},
      },
    } as any;
  }
  async renderTo(element: HTMLElement) {
    this.element = element;
    if (!this.book) {
      try {
        await this.parse();
      } catch (error) {
        console.error(error);
        throw error;
      }
    }
    let parser = new GeneralParser(this.book);
    this.chapterList = await parser.getChapter(this.book.toc);
    this.chapterDocList = await parser.getChapterDoc();
    // 从偶数页开始渲染（与 PdfRender 一致）：双页模式下在列表最前面插入一页
    // 空白页，第一屏即为「空白 + 第 1 页」，后续对页才是 [2,3]、[4,5]
    if (this.isStartFromEvenPage) {
      this.chapterDocList = [
        this.createBlankChapterDoc(),
        ...this.chapterDocList,
      ];
    }
    createIframe(element, this.isAllowScript);
    let doc: any = this.getDocument();
    if (!doc) {
      throw new Error("Document unavailable");
    }
    await this.createComicContainer(doc);
    let scrollTimeout: any = null;
    if (this.readerMode === "scroll") {
      this.element.addEventListener("scroll", (e) => {
        if (scrollTimeout) {
          clearTimeout(scrollTimeout);
        }
        scrollTimeout = setTimeout(async () => {
          await this.handleComicScrollEvent(doc);
          await this.record();
        }, 100);
      });
    } else {
      doc.addEventListener("scroll", (e) => {
        if (scrollTimeout) {
          clearTimeout(scrollTimeout);
        }
        scrollTimeout = setTimeout(async () => {
          await this.handleComicScrollEvent(doc);
          await this.record();
        }, 200);
      });
    }
    handlePDFLayout(element, this.readerMode, doc);
  }
  async createComicContainer(doc: Document) {
    const fragment = doc.createDocumentFragment();
    const aspectRatio = await this.getTemplateAspectRatio();
    for (let index = 0; index < this.chapterDocList.length; index++) {
      const iframeContainer = doc.createElement("div");
      iframeContainer.style.position = "relative";
      iframeContainer.style.width = "100%";
      iframeContainer.id = "pdf-container-" + index;
      iframeContainer.className = "pdf-container";
      if (this.readerMode === "single") {
        iframeContainer.style.paddingTop = this.element.clientHeight + "px";
      } else if (this.readerMode === "double") {
        // double 模式容器高度不能超过可视区高度：宽高比取的是全书采样
        // 模板值，宽屏上看高图时按比例算出的高度会超出 body（可视高度
        // 一列）被 overflow 裁掉，导致图片底部不可见，超限时按可视高度
        // letterbox，图片在 iframe 内经 object-fit:contain 仍完整显示
        const gap = getSectionGap(doc.body.clientWidth);
        const pageWidth = (doc.body.clientWidth - gap) / 2;
        const containerHeight = Math.min(
          pageWidth / aspectRatio,
          this.element.clientHeight
        );
        iframeContainer.style.paddingTop = containerHeight + "px";
        iframeContainer.style.marginBottom = "2%";
        iframeContainer.style.overflow = "hidden";
      } else {
        iframeContainer.style.paddingTop = `${(1 / aspectRatio) * 100}%`;
        iframeContainer.style.marginBottom = "2%";
        iframeContainer.style.overflow = "hidden";
      }
      if (this.readerMode === "double") {
        iframeContainer.style.breakInside = "avoid";
      }
      fragment.appendChild(iframeContainer);
    }
    (doc.body || doc.documentElement).appendChild(fragment);
    if (this.readerMode === "scroll") {
      let iframe = this.getIframe();
      if (iframe) {
        iframe.height = doc.body.scrollHeight + 300 + "px";
      }
    }
  }
  async getTemplateAspectRatio() {
    // 采样前几张图片的解码尺寸，取最常见的宽高比作为全书的模板比例，
    // 用于 double/scroll 模式下容器的初始高度占位
    const sampleCount = Math.min(3, this.chapterDocList.length);
    const ratios: number[] = [];
    for (let i = 0; i < sampleCount; i++) {
      try {
        const imageBlob = await this.book.sections[i].loadImage();
        const meta = await this.getImageMeta(imageBlob);
        if (meta.width && meta.height) {
          ratios.push(Math.round((meta.width / meta.height) * 1000) / 1000);
        }
      } catch (error) {
        console.error(error);
      }
    }
    if (ratios.length === 0) return 0.75;
    const frequency = new Map<number, number>();
    ratios.forEach((ratio) => {
      frequency.set(ratio, (frequency.get(ratio) || 0) + 1);
    });
    let maxRatio = ratios[0];
    let maxCount = 0;
    frequency.forEach((count, ratio) => {
      if (count > maxCount) {
        maxCount = count;
        maxRatio = ratio;
      }
    });
    return maxRatio;
  }
  async getImageMeta(blob: Blob) {
    let url = URL.createObjectURL(blob);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch (error) {
      console.error(error);
    }
    const { naturalWidth, naturalHeight } = img;
    URL.revokeObjectURL(url);
    return { width: naturalWidth, height: naturalHeight };
  }
  async handleComicScrollEvent(doc: Document) {
    let subContainers = doc.querySelectorAll(".pdf-container");
    for (let index = 0; index < subContainers.length; index++) {
      let subContainer = subContainers[index];
      let id = subContainer.getAttribute("id");
      if (!id) continue;
      let chapterDocIndex = parseInt(id.split("-").reverse()[0]);
      let isScrollIntoView = isPDFScrolledIntoView(
        this.element,
        subContainer as HTMLElement,
        this.readerMode,
        doc
      );
      if (isScrollIntoView) {
        await this.renderComicPage(chapterDocIndex);
      }
    }
  }
  async parse() {
    try {
      // 流式加载依赖宿主注入 getZipEntries/getTarEntries 与磁盘路径，
      // 导入期等场景宿主只传 buffer，此时回退到内存 loader（JSZip/untar）
      if (isElectron() && this.filePath) {
        if (this.format === "CBZ" && typeof this.getZipEntries === "function") {
          const loader: any = await this.makeZipStreamLoader(this.filePath);
          this.book = makeComicBook(loader, { name: this.filePath });
          return;
        } else if (
          this.format === "CBT" &&
          typeof this.getTarEntries === "function"
        ) {
          const loader: any = await this.makeTarStreamLoader(this.filePath);
          this.book = makeComicBook(loader, { name: this.filePath });
          return;
        }
      }
      let blob = new Blob([this.comicBuffer]);
      let file = new File([blob], "book." + this.format.toLocaleLowerCase(), {
        lastModified: new Date().getTime(),
        type: blob.type,
      });
      const archiveType = this.detectArchiveType();
      if (archiveType === "zip" || archiveType === "cbz") {
        const loader: any = await this.makeZipLoader(file);
        this.book = makeComicBook(loader, file);
      } else if (archiveType === "tar" || archiveType === "cbt") {
        const loader: any = await this.makeTarLoader();
        this.book = makeComicBook(loader, file);
      } else {
        throw new Error('Unsupported comic archive');
      }
    } catch (error) {
      console.error(error);
      throw error;
    }
  }
  /**
   * 通过文件魔数判断真实压缩格式，而非依赖文件扩展名。
   */
  detectArchiveType() {
    const bytes = new Uint8Array(this.comicBuffer);
    if (bytes.length < 4) {
      // 无法探测则回退到扩展名
      return this.format.toLocaleLowerCase();
    }
    // ZIP: PK\x03\x04
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      const sig = [bytes[2], bytes[3]];
      // 空 zip、常规 zip
      if (
        (sig[0] === 0x03 && sig[1] === 0x04) ||
        (sig[0] === 0x05 && sig[1] === 0x06) ||
        (sig[0] === 0x07 && sig[1] === 0x08)
      ) {
        return "zip";
      }
    }
    // tar: 传统 USTAR POSIX 头在偏移 257 处为 "ustar"。也检查其他 tar 变体。
    if (
      this.comicBuffer.byteLength >= 265 &&
      new TextDecoder("utf8").decode(
        new Uint8Array(this.comicBuffer, 257, 5)
      ) === "ustar"
    ) {
      return "tar";
    }
    // 未知格式，回退到扩展名
    return this.format.toLocaleLowerCase();
  }
  async preCache() {
    if (!this.book) {
      await this.parse();
    }
    return await getCache(this.book);
  }
  async makeZipStreamLoader(filePath: string) {
    const entries = await this.getZipEntries(filePath);
    const loadText = async (name) => {
      let entry = entries.find((item) => item.fileName === name);
      if (entry) {
        return entry.fileName;
      }
      return "";
    };
    const loadBlob = async (name) => {
      let entry = entries.find((item) => item.fileName === name);
      if (entry) {
        let buffer = await this.getZipBuffer(entry.entryPath, filePath);
        return new Blob([buffer]);
      }
      return new Blob([new ArrayBuffer(0)]);
    };
    const getSize = (name) => {
      let entry: any = entries.find((item) => item.fileName === name);
      if (entry) {
        return entry.size || 1;
      }
    };
    return {
      entries: entries.map((item) => {
        return { filename: item.fileName };
      }),
      loadText,
      loadBlob,
      getSize,
    };
  }
  async makeTarStreamLoader(filePath: string) {
    const entries = await this.getTarEntries(filePath);
    const loadText = async (name) => {
      let entry = entries.find((item) => item.fileName === name);
      if (entry) {
        return entry.fileName;
      }
      return "";
    };
    const loadBlob = async (name) => {
      let entry = entries.find((item) => item.fileName === name);
      if (entry) {
        let buffer = await this.getTarBuffer(entry.entryPath, filePath);
        return new Blob([buffer]);
      }
      return new Blob([new ArrayBuffer(0)]);
    };
    const getSize = (name) => {
      let entry: any = entries.find((item) => item.fileName === name);
      if (entry) {
        return entry.size || 1;
      }
    };
    return {
      entries: entries.map((item) => {
        return { filename: item.fileName };
      }),
      loadText,
      loadBlob,
      getSize,
    };
  }
  async makeZipLoader(file) {
    let zip = await JSZip.loadAsync(file);
    const entries = zip.files;
    const loadText = async (name) => {
      let entry = zip.file(name);
      if (entry) {
        return entry.async("string");
      }
      return "";
    };
    const loadBlob = async (name) => {
      let entry = zip.file(name);
      if (entry) {
        let buffer = await entry.async("arraybuffer");
        return new Blob([buffer]);
      }
      return new Blob([new ArrayBuffer(0)]);
    };
    const getSize = (name) => {
      let entry: any = zip.file(name);
      if (entry) {
        return entry._data.uncompressedSize || 1;
      }
    };
    return {
      entries: Object.values(entries).map((item) => {
        return { filename: item.name };
      }),
      loadText,
      loadBlob,
      getSize,
    };
  }
  async makeTarLoader() {
    const entries = await untar(this.comicBuffer);
    const map = new Map(entries.map((entry) => [entry.name, entry]));
    const load =
      (f) =>
      (name, ...args) =>
        map.has(name) ? f(map.get(name), ...args) : null;
    const loadText = load((entry) => entry.readAsString());
    const loadBlob = load((entry, type) => entry.blob);
    const getSize = (name) => (map.get(name) as any)?.size ?? 1;
    return {
      entries: entries.map((item) => {
        return { filename: item.name };
      }),
      loadText,
      loadBlob,
      getSize,
    };
  }
  getSubDocument(chapterDocIndex?: number): Document | null {
    let doc: any = this.getDocument();
    if (!doc) return null;
    let subIframe: any = doc.getElementById("pdf-iframe-" + chapterDocIndex);
    if (!subIframe) {
      createPDFIframe(chapterDocIndex || 0, doc);
      subIframe = doc.getElementById("pdf-iframe-" + chapterDocIndex);
    }
    return subIframe?.contentDocument;
  }
  getSubIframe(chapterDocIndex?: number): HTMLIFrameElement | null {
    let doc: any = this.getDocument();
    if (!doc) return null;
    let iframe: any = doc.getElementById("pdf-iframe-" + chapterDocIndex);
    if (!iframe) {
      createPDFIframe(chapterDocIndex || 0, doc);
      iframe = doc.getElementById("pdf-iframe-" + chapterDocIndex);
    }
    return iframe;
  }
  async handleRenderComicChapter(chapterDocIndex: number) {
    if (chapterDocIndex >= this.chapterDocList.length || chapterDocIndex < 0) {
      return;
    }
    if (this.isBlankChapterDoc(chapterDocIndex)) {
      return;
    }
    let doc: any = this.getDocument();
    if (!doc) return;
    let subIframe: any = doc.getElementById("pdf-iframe-" + chapterDocIndex);
    if (!subIframe) {
      subIframe = createPDFIframe(chapterDocIndex, doc);
    }
    let subDoc = subIframe?.contentDocument;
    if (!subDoc) return;
    if (subDoc.body.innerHTML) {
      return;
    }
    let chapterUrl = await this.chapterDocList[chapterDocIndex].text.load();
    let res = await fetch(chapterUrl);
    let chapterText = await res.text();
    subDoc.body.innerHTML = chapterText;
    subDoc.body.style.margin = "0";
    subDoc.body.style.height = "100%";
    subDoc.documentElement.style.height = "100%";
    this.trigger("rendered", [chapterDocIndex] as any);
  }
  async handleUnloadComicChapter(chapterDocIndex: number) {
    if (chapterDocIndex >= this.chapterDocList.length || chapterDocIndex < 0) {
      return;
    }
    if (this.isBlankChapterDoc(chapterDocIndex)) {
      return;
    }
    let subDoc = this.getSubDocument(chapterDocIndex);
    if (subDoc && subDoc.body.innerHTML === "") {
      return;
    }
    await this.chapterDocList[chapterDocIndex].text.unload();
    if (subDoc) {
      subDoc.body.innerHTML = "";
    }
  }
  async renderComicPage(chapterDocIndex: number) {
    if (chapterDocIndex >= this.chapterDocList.length || chapterDocIndex < 0) {
      return;
    } else if (chapterDocIndex > 3) {
      await this.handleUnloadComicChapter(chapterDocIndex - 4);
    }
    await this.handleRenderComicChapter(chapterDocIndex);
    this.handleRenderComicChapter(chapterDocIndex + 1);
    if (this.platform === "ios") {
      //ios 性能太差，先不预渲染后续图片
      return;
    }
    this.handleRenderComicChapter(chapterDocIndex + 2);
    this.handleRenderComicChapter(chapterDocIndex + 3);
  }
  async goToChapterIndex(targetChapterIndex: number) {
    if (this.chapterDocList.length > 0) {
      // chapterList 的 index 来自 section（未移位），前置空白页后需 +1
      const chapterDocIndex =
        targetChapterIndex + (this.isStartFromEvenPage ? 1 : 0);
      await this.goToChapter(
        chapterDocIndex,
        this.chapterDocList[chapterDocIndex].href,
        this.chapterDocList[chapterDocIndex].label
      );
    }
  }
  async goToChapter(chapterDocIndex, chapterHref?, _chapterTitle?) {
    // 前置空白页后 chapterList 的索引与 chapterDocList 不再一致，
    // 带 href 时优先按 href 定位，避免目录/内链跳转差一页
    if (chapterHref) {
      const matchedIndex = this.chapterDocList.findIndex(
        (item) => item.href && item.href === chapterHref
      );
      if (matchedIndex > -1) {
        chapterDocIndex = matchedIndex;
      }
    }
    if (this.readerMode === "double" && chapterDocIndex % 2 == 1) {
      chapterDocIndex--;
    }
    let doc = this.getDocument();
    let iframe = this.getIframe();
    if (!doc || !iframe) return;
    await this.renderComicPage(chapterDocIndex);
    await handleScrollPDFPosition(
      parseInt(chapterDocIndex),
      this.readerMode,
      doc
    );
    await this.recordByChapter(chapterDocIndex);
  }
  getPositionByChapter(chapterDocIndex: number) {
    return {
      percentage: chapterDocIndex / this.chapterDocList.length,
      chapterDocIndex: chapterDocIndex + "",
      chapterHref: this.chapterDocList[chapterDocIndex].href,
      chapterTitle: this.chapterDocList[chapterDocIndex].label,
      text: "",
    };
  }
  async goToPercentage(percentage: number) {
    if (this.chapterDocList.length > 0) {
      let chapterIndex =
        percentage === 1
          ? this.chapterDocList.length - 1
          : Math.floor(this.chapterDocList.length * percentage);
      await this.goToChapter(
        chapterIndex,
        this.chapterDocList[chapterIndex].href,
        this.chapterDocList[chapterIndex].label
      );
    }
  }
  async goToPosition(bookLocationStr: string) {
    let doc = this.getDocument();
    let iframe = this.getIframe();
    if (!doc || !iframe) return;
    let bookLocation = JSON.parse(bookLocationStr);
    if (bookLocation.chapterDocIndex === undefined) {
      bookLocation.chapterDocIndex = 0;
    }
    this.tempLocation = {
      text: bookLocation.text,
      chapterTitle: bookLocation.chapterTitle,
      chapterDocIndex: bookLocation.chapterDocIndex,
      chapterHref: bookLocation.chapterHref,
      count: bookLocation.count,
      page: bookLocation.page,
      percentage: bookLocation.percentage,
    };
    let { chapterDocIndex } = bookLocation;
    if (this.readerMode === "double" && chapterDocIndex % 2 == 1) {
      chapterDocIndex--;
    }
    await this.renderComicPage(parseInt(chapterDocIndex));
    if (this.readerMode === "scroll") {
      iframe.height = doc.body.scrollHeight + "px";
      iframe.height = doc.body.scrollHeight + 300 + "px";
    }
    await handleScrollPDFPosition(
      parseInt(chapterDocIndex),
      this.readerMode,
      doc
    );
    await this.recordByChapter(parseInt(chapterDocIndex));
    this.addPageAnimation();
  }
  // 等待平滑滚动结束：scrollBy(smooth) 后位置尚未到位时 record 会读到旧页
  waitForScrollEnd(timeoutMs = 500): Promise<void> {
    return new Promise((resolve) => {
      const element = this.element;
      const startTop = element.scrollTop;
      let lastTop = startTop;
      let stableCount = 0;
      const started = Date.now();
      const timer = setInterval(() => {
        if (Date.now() - started > timeoutMs || element.scrollTop === lastTop) {
          stableCount++;
          if (stableCount >= 2 || Date.now() - started > timeoutMs) {
            clearInterval(timer);
            resolve();
            return;
          }
        } else {
          stableCount = 0;
        }
        lastTop = element.scrollTop;
      }, 50);
    });
  }
  async prev(platform?: string) {
    let doc = this.getDocument();
    let iframe = this.getIframe();
    if (!doc || !iframe) {
      return;
    }
    if (this.readerMode === "scroll") {
      this.element.scrollBy({
        left: 0,
        top: -(this.element.clientHeight - 50),
        behavior: "smooth",
      });
      // 平滑滚动尚未结束前 record 会读到旧位置，等待滚动结束再定位
      await this.waitForScrollEnd();
    } else {
      if (platform === "ios") {
        await handleIOSScrollPage(
          this.element,
          this.animation,
          1,
          doc,
          this.flipToNextPage,
          this.flipToPrevPage,
          this.isMobile,
          parseInt(this.tempLocation.chapterDocIndex || "0"),
          this.readerMode
        );
      } else {
        await handleScrollPage(
          this.element,
          this.animation,
          1,
          doc,
          this.flipToNextPage,
          this.flipToPrevPage,
          this.isMobile
        );
      }
      await this.renderComicPage(
        parseInt(this.tempLocation.chapterDocIndex) -
          (this.readerMode === "double" ? 2 : 1)
      );
    }
    await this.record();
  }
  async next(platform?: string) {
    let doc = this.getDocument();
    let iframe = this.getIframe();
    if (!doc || !iframe) {
      return;
    }
    if (this.readerMode === "scroll") {
      this.element.scrollBy({
        left: 0,
        top: this.element.clientHeight - 50,
        behavior: "smooth",
      });
      // 平滑滚动尚未结束前 record 会读到旧位置，等待滚动结束再定位
      await this.waitForScrollEnd();
    } else {
      if (platform === "ios") {
        await handleIOSScrollPage(
          this.element,
          this.animation,
          -1,
          doc,
          this.flipToNextPage,
          this.flipToPrevPage,
          this.isMobile,
          parseInt(this.tempLocation.chapterDocIndex || "0"),
          this.readerMode
        );
      } else {
        await handleScrollPage(
          this.element,
          this.animation,
          -1,
          doc,
          this.flipToNextPage,
          this.flipToPrevPage,
          this.isMobile
        );
      }
      await this.renderComicPage(
        parseInt(this.tempLocation.chapterDocIndex) +
          (this.readerMode === "double" ? 2 : 1)
      );
    }
    await this.record();
  }
  // scroll 模式下漫画每章就是一张图，直接按页定位比依赖
  // 平滑滚动 + 位置检测可靠，否则翻页容易停在旧页或跨过多页
  async goToNeighborChapter(direction: 1 | -1) {
    let doc = this.getDocument();
    if (!doc) return;
    let currentIndex = parseInt(this.tempLocation.chapterDocIndex || "0");
    if (isNaN(currentIndex)) currentIndex = 0;
    // double 模式一屏两张，需要跨两章走到下一个对页
    let step = this.readerMode === "double" ? 2 : 1;
    let target = currentIndex + direction * step;
    if (this.readerMode === "double" && target % 2 === 1) {
      target--;
    }
    if (
      this.readerMode === "double" &&
      target > this.chapterDocList.length - 1
    ) {
      // 不满一页时退回上一对，避免越界
      target = this.chapterDocList.length - 1;
      if (target % 2 === 1) target--;
    }
    if (
      target < 0 ||
      target > this.chapterDocList.length - 1 ||
      target === currentIndex
    ) {
      // 已到边界，索引保持不变，由调用方判定"没有更多"
      return;
    }
    await this.renderComicPage(target);
    await handleScrollPDFPosition(target, this.readerMode, doc);
    this.handleComicRecordByIndex(target);
  }
  async prevChapter() {
    if (this.readerMode === "scroll") {
      await this.goToNeighborChapter(-1);
      return;
    }
    await this.prev();
  }
  async nextChapter() {
    if (this.readerMode === "scroll") {
      await this.goToNeighborChapter(1);
      return;
    }
    await this.next();
  }
  async goToPage(targetPage: number): Promise<void> {
    let chapterDocIndex = Math.floor(targetPage - 1);
    if (chapterDocIndex >= this.chapterDocList.length) {
      chapterDocIndex = this.chapterDocList.length - 1;
    }
    if (chapterDocIndex < 0) {
      chapterDocIndex = 0;
    }
    await this.goToChapter(
      chapterDocIndex,
      this.chapterDocList[chapterDocIndex].href,
      this.chapterDocList[chapterDocIndex].label
    );
  }
  async record(): Promise<void> {
    let doc = this.getDocument();
    if (!doc) return;
    await this.handleComicRecord(doc);
  }
  async recordByChapter(chapterDocIndex: number): Promise<void> {
    if (this.animation !== "none" && this.isMobile !== "yes") {
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (chapterDocIndex >= this.chapterDocList.length || chapterDocIndex < 0) {
      return;
    }
    this.handleComicRecordByIndex(chapterDocIndex);
  }
  handleComicRecordByIndex(chapterDocIndex: number) {
    if (chapterDocIndex !== parseInt(this.tempLocation.chapterDocIndex)) {
      this.tempLocation.chapterDocIndex = chapterDocIndex + "";
      this.tempLocation.percentage =
        this.chapterDocList.length === 1
          ? "1"
          : chapterDocIndex / (this.chapterDocList.length - 1) + "";
      this.tempLocation.chapterHref = this.chapterDocList[chapterDocIndex].href;
      this.tempLocation.chapterTitle =
        this.chapterDocList[chapterDocIndex].label;
      this.tempLocation.text = "";
      this.trigger("page-changed");
    }
  }
  async handleComicRecord(doc: Document) {
    let subContainers = doc.querySelectorAll(".pdf-container");
    if (
      subContainers.length > 0 &&
      isPDFScrolledIntoView(
        this.element,
        subContainers[subContainers.length - 1] as HTMLElement,
        this.readerMode,
        doc
      )
    ) {
      this.handleComicRecordByContainer(
        subContainers[subContainers.length - 1] as HTMLElement
      );
      return;
    }
    for (let index = 0; index < subContainers.length; index++) {
      let subContainer = subContainers[index];
      if (
        isPDFScrolledIntoView(
          this.element,
          subContainer as HTMLElement,
          this.readerMode,
          doc
        )
      ) {
        this.handleComicRecordByContainer(subContainer as HTMLElement);
        break;
      }
    }
  }
  handleComicRecordByContainer(subContainer: HTMLElement) {
    let id = subContainer.getAttribute("id");
    if (!id) return;
    let chapterDocIndex = parseInt(id.split("-").reverse()[0]);
    this.handleComicRecordByIndex(chapterDocIndex);
  }
  getProgress() {
    return {
      totalPage: this.chapterDocList.length,
      currentPage: parseInt(this.tempLocation.chapterDocIndex || "0") + 1,
    } as any;
  }
  getPageSize(pageIndex?: number) {
    let doc: any = this.getDocument();
    if (!doc) return;
    let scale = this.readerMode === "double" ? 2 : 1;
    let gap = getSectionGap(doc.body.clientWidth);
    let subIframe = doc.querySelectorAll("iframe")[0];
    let iframeHeight = subIframe?.getBoundingClientRect().height;
    // PPTX/XPS 等复用漫画结构的格式需要与 PDF 一致的位置信息来对齐选文菜单
    let offsetTop = 0;
    if (pageIndex !== undefined) {
      let subContainer = doc.querySelector("#pdf-container-" + pageIndex);
      if (subContainer) {
        offsetTop = subContainer.getBoundingClientRect().top;
      }
    }
    return {
      width: doc.body.clientWidth,
      height: this.element.clientHeight,
      left: getActualOffsetLeft(this.element),
      top: getActualOffsetTop(this.element),
      offsetTop: offsetTop,
      scrollTop: this.element.scrollTop,
      scrollLeft: this.element.scrollWidth / 2 - this.element.clientWidth / 2,
      sectionWidth: (doc.body.clientWidth - gap) / scale,
      sectionHeight: iframeHeight,
      gap: gap,
    } as any;
  }
  async visibleText(): Promise<any[]> {
    return [];
  }
  async audioText(): Promise<any[]> {
    return await this.visibleText();
  }
  async getRestAudioText(_count: number): Promise<any[]> {
    return [];
  }
  async chapterText() {
    return "";
  }
  async doSearch(_keyword: string): Promise<any[]> {
    return [];
  }
  async getImageList(chapterDocIndex?: number): Promise<string[]> {
    if (
      chapterDocIndex === undefined ||
      chapterDocIndex === null ||
      chapterDocIndex < 0 ||
      chapterDocIndex > this.chapterDocList.length - 1
    ) {
      // 无参调用时回退到当前页，漫画每章只有一张图，其余索引直接返回空
      if (chapterDocIndex !== undefined && chapterDocIndex !== null) {
        return [];
      }
      chapterDocIndex = parseInt(this.tempLocation.chapterDocIndex || "0");
      if (isNaN(chapterDocIndex)) {
        chapterDocIndex = 0;
      }
      if (
        chapterDocIndex < 0 ||
        chapterDocIndex > this.chapterDocList.length - 1
      ) {
        return [];
      }
    }
    // double 模式一屏两张，返回当前对页的两张图
    let indices =
      this.readerMode === "double" && chapterDocIndex % 2 === 0
        ? [chapterDocIndex, chapterDocIndex + 1]
        : [chapterDocIndex];
    let urls: string[] = [];
    for (const index of indices) {
      const url = await this.getComicImageUrl(index);
      if (url) urls.push(url);
    }
    return urls;
  }
  async getComicImageUrl(chapterDocIndex: number): Promise<string> {
    let subDoc = this.getSubDocument(chapterDocIndex);
    if (!subDoc) return "";
    // 懒加载的页还没渲染出 img，先渲染再取
    if (!subDoc.querySelector("img")) {
      await this.handleRenderComicChapter(chapterDocIndex);
      subDoc = this.getSubDocument(chapterDocIndex);
      if (!subDoc) return "";
    }
    let img = subDoc.querySelector("img");
    return img && img.src ? img.src : "";
  }
  async getMetadata() {
    return new Promise<any>(async (resolve, reject) => {
      try {
        if (!this.book) {
          await this.parse();
        }

        const coverBlob = await this.book.getCover();
        var reader = new FileReader();
        reader.readAsDataURL(coverBlob);
        reader.onloadend = () => {
          resolve({
            cover: reader.result,
          });
        };
      } catch (error) {
        console.error(error);
        reject(error);
      }
    });
  }
}
export default ComicRender;
