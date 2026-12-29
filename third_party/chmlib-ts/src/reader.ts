/**
 * ChmReader interface and built-in implementations.
 * Provides random-access reads over a CHM file without loading the entire file into memory.
 */

export interface ChmReader {
  read(offset: bigint, length: number): Promise<Uint8Array>;
  close?(): void | Promise<void>;
}

/** In-memory reader backed by a Uint8Array. Works in any environment. */
export function chmReaderFromBuffer(data: Uint8Array): ChmReader {
  return {
    read(offset: bigint, length: number): Promise<Uint8Array> {
      const start = Number(offset);
      const end = Math.min(start + length, data.length);
      return Promise.resolve(data.slice(start, end));
    },
  };
}

/** Node.js file reader using fs.promises. Only works in Node.js. */
export function chmReaderFromFile(path: string): ChmReader {
  // We use a lazy-open approach: open the file handle on first read.
  let handlePromise: Promise<import('fs/promises').FileHandle> | null = null;

  function getHandle(): Promise<import('fs/promises').FileHandle> {
    if (!handlePromise) {
      handlePromise = import('fs/promises').then((fs) => fs.open(path, 'r'));
    }
    return handlePromise;
  }

  return {
    async read(offset: bigint, length: number): Promise<Uint8Array> {
      const handle = await getHandle();
      const buf = Buffer.alloc(length);
      const { bytesRead } = await handle.read(buf, 0, length, Number(offset));
      return new Uint8Array(buf.buffer, 0, bytesRead);
    },
    async close(): Promise<void> {
      if (handlePromise) {
        const handle = await handlePromise;
        handlePromise = null;
        await handle.close();
      }
    },
  };
}
