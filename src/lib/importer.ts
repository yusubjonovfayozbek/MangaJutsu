import JSZip from 'jszip';

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|gif|bmp)$/i;

export interface ImportedPageFile {
  name: string;
  dataUrl: string;
}

export function naturalSortByName<T extends { name: string }>(items: T[]): T[] {
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  return [...items].sort((a, b) => collator.compare(a.name, b.name));
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Faylni o'qib bo'lmadi"));
    reader.readAsDataURL(blob);
  });
}

function getMimeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

export async function fileToDataUrl(file: File): Promise<string> {
  return blobToDataUrl(file);
}

/**
 * Extracts manga page images from multiple image files and/or .cbz / .zip archives.
 */
export async function extractPagesFromFiles(files: FileList | File[]): Promise<{
  pages: ImportedPageFile[];
  suggestedTitle: string;
}> {
  const fileArray = Array.from(files);
  const collected: ImportedPageFile[] = [];
  let suggestedTitle = '';

  for (const file of fileArray) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.zip') || lower.endsWith('.cbz')) {
      if (!suggestedTitle) {
        suggestedTitle = file.name.replace(/\.(zip|cbz)$/i, '').replace(/[_-]+/g, ' ').trim();
      }
      const zip = await JSZip.loadAsync(file);
      const entries: { name: string; fileObj: JSZip.JSZipObject }[] = [];
      zip.forEach((relativePath, zipEntry) => {
        if (zipEntry.dir) return;
        const baseName = relativePath.split('/').pop() || relativePath;
        if (baseName.startsWith('.') || relativePath.includes('__MACOSX')) return;
        if (IMAGE_EXTENSIONS.test(baseName)) {
          entries.push({ name: relativePath, fileObj: zipEntry });
        }
      });

      const sortedEntries = naturalSortByName(entries);
      for (const entry of sortedEntries) {
        const rawBlob = await entry.fileObj.async('blob');
        const typedBlob = new Blob([rawBlob], { type: getMimeFromFilename(entry.name) });
        const dataUrl = await blobToDataUrl(typedBlob);
        collected.push({
          name: entry.name.split('/').pop() || entry.name,
          dataUrl,
        });
      }
    } else if (file.type.startsWith('image/') || IMAGE_EXTENSIONS.test(file.name)) {
      if (!suggestedTitle) {
        const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
        if (relPath && relPath.includes('/')) {
          suggestedTitle = relPath.split('/')[0].replace(/[_-]+/g, ' ').trim();
        }
      }
      const dataUrl = await blobToDataUrl(file);
      collected.push({ name: file.name, dataUrl });
    }
  }

  return {
    pages: naturalSortByName(collected),
    suggestedTitle: suggestedTitle || 'Yangi Manga',
  };
}

/**
 * Exports all colorized pages of a chapter as a downloadable .cbz archive.
 */
export async function exportChapterAsCbz(
  mangaTitle: string,
  chapterTitle: string,
  pages: { index: number; name: string; coloredUrl?: string; originalUrl: string }[]
): Promise<void> {
  const zip = new JSZip();

  for (const page of pages) {
    const src = page.coloredUrl || page.originalUrl;
    const response = await fetch(src);
    const blob = await response.blob();
    const ext = blob.type.includes('png') ? 'png' : 'jpg';
    const fileNum = String(page.index + 1).padStart(3, '0');
    zip.file(`${fileNum}_colored.${ext}`, blob);
  }

  const content = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(content);
  const a = document.createElement('a');
  const safeName = `${mangaTitle}_${chapterTitle}`
    .replace(/[^\p{L}\p{N}_-]+/gu, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
  a.href = url;
  a.download = `${safeName}_rangli.cbz`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
