/** Dataset 上传的文件读取：多文件、文件夹、ZIP 与拖放，统一得到「原件 + 相对路径」（ISP-164 F02） */
// 演示限制；正式环境读取已生效的配置
export const DATASET_MAX_FILES = 100;
export const DATASET_MAX_BYTES = 5 * 1024 * 1024;
export const DATASET_LIMIT_TEXT = 'Up to 100 files, 5 MB in total.';

export interface PickedFile { path: string; content: File }

const hidden = (path: string) => path.split('/').some((part) => part.startsWith('.') || part === '__MACOSX');

export function checkDatasetFiles(files: readonly { path: string; size: number }[]) {
  if (files.length > DATASET_MAX_FILES || files.reduce((sum, f) => sum + f.size, 0) > DATASET_MAX_BYTES) {
    throw new Error(`Too many or too large. ${DATASET_LIMIT_TEXT}`);
  }
  if (files.some((f) => f.path.startsWith('/') || f.path.split('/').some((part) => !part || part === '..' || /[\\:\x00-\x1f\x7f]/.test(part)))) {
    throw new Error('A file path is not allowed.');
  }
}

function checked(files: PickedFile[]): PickedFile[] {
  const kept = files.filter((f) => !hidden(f.path));
  if (!kept.length) throw new Error('No files found.');
  checkDatasetFiles(kept.map((f) => ({ path: f.path, size: f.content.size })));
  return kept;
}

export const fromFiles = (files: readonly File[]) => checked(files.map((content) => ({ path: content.webkitRelativePath || content.name, content })));

export async function fromZip(file: File): Promise<PickedFile[]> {
  const { BlobReader, BlobWriter, ZipReader } = await import('@zip.js/zip.js');
  const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false });
  try {
    const entries = (await reader.getEntries().catch(() => { throw new Error('Could not read this ZIP.'); }))
      .filter((e) => !e.directory && !hidden(e.filename));
    if (entries.some((e) => e.encrypted || e.symlink)) throw new Error('Encrypted files and links are not supported.');
    // 解压前先按声明大小拦截
    checkDatasetFiles(entries.map((e) => ({ path: e.filename, size: e.uncompressedSize })));
    const files: PickedFile[] = [];
    for (const entry of entries) {
      if (entry.directory) continue;
      const blob = await entry.getData(new BlobWriter());
      files.push({ path: entry.filename, content: new File([blob], entry.filename.split('/').pop()!) });
    }
    return checked(files);
  } finally {
    await reader.close();
  }
}

/** 拖放：文件、文件夹、ZIP 可混合 */
export async function fromDrop(data: DataTransfer): Promise<PickedFile[]> {
  // entry 必须在事件同步阶段取出
  const roots = Array.from(data.items ?? []).filter((i) => i.kind === 'file')
    .map((item) => ({ entry: item.webkitGetAsEntry?.(), file: item.getAsFile() }));
  if (!roots.length) roots.push(...Array.from(data.files).map((file) => ({ entry: null, file })));
  const out: PickedFile[] = [];
  const walk = async (entry: FileSystemEntry, prefix: string) => {
    if (out.length > DATASET_MAX_FILES) return;
    if (entry.isFile) {
      const content = await new Promise<File>((ok, fail) => (entry as FileSystemFileEntry).file(ok, fail));
      out.push({ path: prefix + entry.name, content });
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const children = await new Promise<FileSystemEntry[]>((ok, fail) => reader.readEntries(ok, fail));
      if (!children.length) return;
      for (const child of children) await walk(child, prefix + entry.name + '/');
    }
  };
  for (const { entry, file } of roots) {
    if (entry?.isDirectory) await walk(entry, '');
    else if (file && /\.zip$/i.test(file.name)) out.push(...await fromZip(file));
    else if (file) out.push({ path: file.name, content: file });
  }
  return checked(out);
}
