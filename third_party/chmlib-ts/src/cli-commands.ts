import { promises as fs } from 'fs';
import { dirname, join } from 'path';
import { discoverIndexFile, discoverTocFile } from './archive-discovery.js';
import { ChmFile } from './chm-file.js';
import { chmReaderFromFile } from './reader.js';
import { parseSystemInfo, type ChmSystemInfo } from './system.js';
import { decodeText, type DecodedText } from './text.js';
import { parseToc, type ChmToc } from './toc.js';
import { ChmEnumerateFlags, ChmSpace, type ChmUnitInfo } from './types.js';

export interface ArchiveInfo {
  system: ChmSystemInfo | null;
  counts: {
    files: number;
    directories: number;
  };
}

export interface ArchiveListEntry {
  path: string;
  start: string;
  length: string;
  space: 'compressed' | 'uncompressed';
  flags: number;
}

export interface ArchiveSitemapResult {
  path: string;
  toc: ChmToc;
}

export interface ArchiveCatResult extends DecodedText {
  path: string;
}

export interface ArchiveManifest {
  system: ChmSystemInfo | null;
  counts: {
    files: number;
    directories: number;
  };
  defaultTopic: string | null;
  tocFile: string | null;
  indexFile: string | null;
  files: string[];
}

export interface ExtractArchiveOptions {
  only?: 'html' | 'assets';
  excludeMeta?: boolean;
}

export interface ExtractedArchiveFile {
  path: string;
  outPath: string;
}

const HTML_EXTENSIONS = new Set([
  '.htm',
  '.html',
  '.xhtml',
  '.xml',
  '.hhc',
  '.hhk',
]);

const ASSET_EXTENSIONS = new Set([
  '.css',
  '.js',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.svg',
  '.bmp',
  '.webp',
  '.ico',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.eot',
]);

export async function getArchiveInfo(filePath: string): Promise<ArchiveInfo> {
  return withArchive(filePath, async (chm) => {
    const { system, counts } = await collectArchiveMetadata(chm);
    return { system, counts };
  });
}

export async function listArchiveEntries(filePath: string, dir?: string): Promise<ArchiveListEntry[]> {
  return withArchive(filePath, async (chm) => {
    const iter = dir
      ? chm.enumerateDir(dir, ChmEnumerateFlags.All)
      : chm.enumerate(ChmEnumerateFlags.All);

    const entries: ArchiveListEntry[] = [];
    for await (const entry of iter) {
      entries.push(serializeEntry(entry));
    }

    return entries;
  });
}

export async function loadArchiveToc(filePath: string): Promise<ArchiveSitemapResult> {
  return withArchive(filePath, async (chm) => {
    const sysRaw = await chm.getSystemRaw();
    const system = sysRaw ? parseSystemInfo(sysRaw) : undefined;
    return loadArchiveSitemap(chm, 'toc', system);
  });
}

export async function loadArchiveIndex(filePath: string): Promise<ArchiveSitemapResult> {
  return withArchive(filePath, async (chm) => {
    const sysRaw = await chm.getSystemRaw();
    const system = sysRaw ? parseSystemInfo(sysRaw) : undefined;
    return loadArchiveSitemap(chm, 'index', system);
  });
}

export async function catArchiveText(
  filePath: string,
  entryPath: string,
  options: { charset?: string } = {},
): Promise<ArchiveCatResult> {
  return withArchive(filePath, async (chm) => {
    const entry = await chm.resolve(entryPath);
    if (!entry) {
      throw new Error(`Not found: ${entryPath}`);
    }

    const data = await chm.retrieve(entry);
    const decoded = decodeText(data, options);

    return {
      path: entry.path,
      text: decoded.text,
      encoding: decoded.encoding,
      source: decoded.source,
    };
  });
}

export async function getArchiveManifest(filePath: string): Promise<ArchiveManifest> {
  return withArchive(filePath, async (chm) => {
    const { system, counts, files } = await collectArchiveMetadata(chm, { includeFileList: true });
    const tocFile = await resolveTocPath(chm, system ?? undefined);
    const indexFile = await resolveIndexPath(chm, system ?? undefined);

    return {
      system,
      counts,
      defaultTopic: system?.defaultTopic ?? null,
      tocFile,
      indexFile,
      files,
    };
  });
}

export async function extractArchive(
  filePath: string,
  outdir: string,
  options: ExtractArchiveOptions = {},
): Promise<ExtractedArchiveFile[]> {
  return withArchive(filePath, async (chm) => {
    const extracted: ExtractedArchiveFile[] = [];

    for await (const entry of chm.enumerate(ChmEnumerateFlags.All)) {
      if (!shouldExtractEntry(entry, options)) continue;

      let relPath = entry.path;
      if (relPath.startsWith('/')) relPath = relPath.slice(1);
      if (!relPath) continue;

      const outPath = join(outdir, relPath);
      await fs.mkdir(dirname(outPath), { recursive: true });

      const data = await chm.retrieve(entry);
      await fs.writeFile(outPath, data);
      extracted.push({ path: entry.path, outPath });
    }

    return extracted;
  });
}

async function withArchive<T>(
  filePath: string,
  fn: (chm: ChmFile) => Promise<T>,
): Promise<T> {
  const reader = chmReaderFromFile(filePath);
  const chm = await ChmFile.open(reader);

  try {
    return await fn(chm);
  } finally {
    chm.close();
  }
}

async function loadArchiveSitemap(
  chm: ChmFile,
  kind: 'toc' | 'index',
  system: ChmSystemInfo | undefined,
): Promise<ArchiveSitemapResult> {
  const path = kind === 'toc'
    ? await resolveTocPath(chm, system)
    : await resolveIndexPath(chm, system);

  if (!path) {
    throw new Error(`No ${kind.toUpperCase()} file found in archive`);
  }

  const entry = await chm.resolve(path);
  if (!entry) {
    throw new Error(`${kind.toUpperCase()} file not found: ${path}`);
  }

  const data = await chm.retrieve(entry);
  const decoded = decodeText(data);

  return {
    path: entry.path,
    toc: parseToc(decoded.text),
  };
}

async function collectArchiveMetadata(
  chm: ChmFile,
  options: { includeFileList?: boolean } = {},
): Promise<ArchiveInfo & { files: string[] }> {
  const sysRaw = await chm.getSystemRaw();
  const system = sysRaw ? parseSystemInfo(sysRaw) : null;

  let files = 0;
  let directories = 0;
  const fileList: string[] = [];

  for await (const entry of chm.enumerate(ChmEnumerateFlags.All)) {
    if (entry.flags & ChmEnumerateFlags.Files) {
      files++;
      if (options.includeFileList) {
        fileList.push(entry.path);
      }
    }
    if (entry.flags & ChmEnumerateFlags.Dirs) {
      directories++;
    }
  }

  return {
    system,
    counts: { files, directories },
    files: fileList,
  };
}

async function resolveTocPath(chm: ChmFile, system: ChmSystemInfo | undefined): Promise<string | null> {
  if (!system) {
    return discoverTocFile(chm);
  }

  if (system.binaryToc || !system.tocFile) {
    const discovered = await discoverTocFile(chm, system);
    if (discovered) return discovered;
  }

  if (system.tocFile) {
    const direct = await chm.resolve(system.tocFile);
    if (direct) return direct.path;
  }

  return discoverTocFile(chm, system);
}

async function resolveIndexPath(chm: ChmFile, system: ChmSystemInfo | undefined): Promise<string | null> {
  if (!system) {
    return discoverIndexFile(chm);
  }

  if (system.binaryIndex || !system.indexFile) {
    const discovered = await discoverIndexFile(chm, system);
    if (discovered) return discovered;
  }

  if (system.indexFile) {
    const direct = await chm.resolve(system.indexFile);
    if (direct) return direct.path;
  }

  return discoverIndexFile(chm, system);
}

function serializeEntry(entry: ChmUnitInfo): ArchiveListEntry {
  return {
    path: entry.path,
    start: entry.start.toString(),
    length: entry.length.toString(),
    space: entry.space === ChmSpace.Compressed ? 'compressed' : 'uncompressed',
    flags: entry.flags,
  };
}

function shouldExtractEntry(entry: ChmUnitInfo, options: ExtractArchiveOptions): boolean {
  if (entry.flags & ChmEnumerateFlags.Dirs) return false;

  if (options.excludeMeta && !(entry.flags & ChmEnumerateFlags.Normal)) {
    return false;
  }

  if (!options.only) return true;

  const extension = getExtension(entry.path);
  if (options.only === 'html') {
    return HTML_EXTENSIONS.has(extension);
  }
  if (options.only === 'assets') {
    return ASSET_EXTENSIONS.has(extension);
  }

  return true;
}

function getExtension(path: string): string {
  const match = /\.[^./]+$/u.exec(path);
  return match ? match[0].toLowerCase() : '';
}
