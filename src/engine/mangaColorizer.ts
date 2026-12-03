import type {
  CloudAiResolution,
  ColorEngineMode,
  ColorStylePreset,
  MangaNinjaParams,
  PointMatch,
} from '../types/manga';

type RGB = [number, number, number];

interface AnimePalette {
  skyTop: RGB;
  skyBottom: RGB;
  skin: RGB;
  skinShadow: RGB;
  hair: RGB;
  primary: RGB;
  secondary: RGB;
  accent: RGB;
  ground: RGB;
  shadowTint: RGB;
  highlightTint: RGB;
}

const PRESET_PALETTES: Record<Exclude<ColorStylePreset, 'reference'>, AnimePalette> = {
  shonen: {
    skyTop: [46, 98, 190],
    skyBottom: [158, 206, 245],
    skin: [252, 214, 184],
    skinShadow: [222, 162, 134],
    hair: [42, 48, 86],
    primary: [214, 52, 68],
    secondary: [48, 96, 178],
    accent: [242, 168, 48],
    ground: [112, 124, 148],
    shadowTint: [44, 50, 96],
    highlightTint: [255, 244, 216],
  },
  seinen: {
    skyTop: [28, 48, 84],
    skyBottom: [84, 118, 152],
    skin: [242, 202, 174],
    skinShadow: [194, 146, 124],
    hair: [34, 38, 60],
    primary: [176, 48, 56],
    secondary: [52, 82, 122],
    accent: [224, 148, 52],
    ground: [76, 86, 104],
    shadowTint: [30, 38, 68],
    highlightTint: [252, 228, 186],
  },
  ghibli: {
    skyTop: [36, 152, 212],
    skyBottom: [188, 232, 244],
    skin: [254, 222, 194],
    skinShadow: [226, 174, 142],
    hair: [118, 66, 46],
    primary: [46, 164, 158],
    secondary: [196, 158, 96],
    accent: [98, 168, 82],
    ground: [148, 136, 108],
    shadowTint: [64, 92, 124],
    highlightTint: [255, 248, 218],
  },
  shojo: {
    skyTop: [122, 154, 236],
    skyBottom: [246, 206, 224],
    skin: [255, 226, 208],
    skinShadow: [236, 178, 168],
    hair: [114, 72, 136],
    primary: [232, 108, 156],
    secondary: [128, 122, 222],
    accent: [104, 198, 238],
    ground: [168, 152, 186],
    shadowTint: [102, 84, 148],
    highlightTint: [255, 244, 238],
  },
  cyber: {
    skyTop: [22, 32, 74],
    skyBottom: [68, 46, 124],
    skin: [246, 206, 186],
    skinShadow: [198, 138, 146],
    hair: [52, 32, 84],
    primary: [226, 42, 98],
    secondary: [24, 172, 214],
    accent: [244, 168, 44],
    ground: [64, 74, 114],
    shadowTint: [34, 24, 78],
    highlightTint: [212, 246, 255],
  },
};

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h * 360, s, l];
}

function rgbDistSq(a: RGB, b: RGB): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

function blendRgb(a: RGB, b: RGB, t: number): RGB {
  const u = Math.max(0, Math.min(1, t));
  return [
    a[0] * (1 - u) + b[0] * u,
    a[1] * (1 - u) + b[1] * u,
    a[2] * (1 - u) + b[2] * u,
  ];
}

function boostSaturation(rgb: RGB, factor: number): RGB {
  const lum = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
  return [
    clampByte(lum + (rgb[0] - lum) * factor),
    clampByte(lum + (rgb[1] - lum) * factor),
    clampByte(lum + (rgb[2] - lum) * factor),
  ];
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Rasmni yuklab bo'lmadi"));
    img.src = src;
  });
}

export async function sampleColorAtPoint(
  imageUrl: string,
  normX: number,
  normY: number
): Promise<{ rgb: RGB; hex: string }> {
  const img = await loadImageElement(imageUrl);
  const canvas = document.createElement('canvas');
  const w = Math.min(img.naturalWidth || 512, 512);
  const h = Math.round((w / (img.naturalWidth || 1)) * (img.naturalHeight || 1));
  canvas.width = Math.max(1, w);
  canvas.height = Math.max(1, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { rgb: [225, 29, 72], hex: '#E11D48' };
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const cx = Math.max(0, Math.min(canvas.width - 1, Math.round(normX * (canvas.width - 1))));
  const cy = Math.max(0, Math.min(canvas.height - 1, Math.round(normY * (canvas.height - 1))));
  const r = 4;
  const x0 = Math.max(0, cx - r);
  const y0 = Math.max(0, cy - r);
  const pw = Math.min(canvas.width - x0, r * 2 + 1);
  const ph = Math.min(canvas.height - y0, r * 2 + 1);
  const data = ctx.getImageData(x0, y0, pw, ph).data;

  let sr = 0;
  let sg = 0;
  let sb = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    // Skip pure black line strokes inside the sample kernel when possible
    if (lum > 35 || count === 0) {
      sr += data[i];
      sg += data[i + 1];
      sb += data[i + 2];
      count++;
    }
  }
  const rgb: RGB = [
    clampByte(sr / Math.max(1, count)),
    clampByte(sg / Math.max(1, count)),
    clampByte(sb / Math.max(1, count)),
  ];
  const hex =
    '#' +
    rgb
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  return { rgb, hex };
}

/**
 * Extracts a structured anime palette from a MangaNinja reference image via deterministic k-means.
 */
async function extractPaletteFromReference(referenceUrl: string): Promise<AnimePalette> {
  const img = await loadImageElement(referenceUrl);
  const canvas = document.createElement('canvas');
  canvas.width = 72;
  canvas.height = 72;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return PRESET_PALETTES.shonen;
  ctx.drawImage(img, 0, 0, 72, 72);
  const { data } = ctx.getImageData(0, 0, 72, 72);

  const samples: RGB[] = [];
  const topSkySamples: RGB[] = [];
  const bottomSamples: RGB[] = [];
  const skinCandidates: RGB[] = [];

  for (let y = 0; y < 72; y++) {
    for (let x = 0; x < 72; x++) {
      const idx = (y * 72 + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const [h, s, l] = rgbToHsl(r, g, b);
      if (l < 0.08 || l > 0.95) continue;

      if (y < 20 && s > 0.12) topSkySamples.push([r, g, b]);
      if (y > 50 && s > 0.08) bottomSamples.push([r, g, b]);

      if (h >= 10 && h <= 46 && s >= 0.16 && s <= 0.65 && l >= 0.52 && l <= 0.9) {
        skinCandidates.push([r, g, b]);
      }

      if (s > 0.14) {
        samples.push([r, g, b]);
      }
    }
  }

  if (samples.length < 16) return PRESET_PALETTES.shonen;

  // Deterministic k-means (k = 6)
  const k = 6;
  const centroids: RGB[] = [];
  for (let i = 0; i < k; i++) {
    const sample = samples[Math.floor((i * samples.length) / k)];
    centroids.push([sample[0], sample[1], sample[2]]);
  }

  for (let iter = 0; iter < 8; iter++) {
    const sums: [number, number, number, number][] = Array.from({ length: k }, () => [0, 0, 0, 0]);
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let c = 0; c < k; c++) {
        const d = rgbDistSq(p, centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = c;
        }
      }
      sums[bestIdx][0] += p[0];
      sums[bestIdx][1] += p[1];
      sums[bestIdx][2] += p[2];
      sums[bestIdx][3] += 1;
    }
    for (let c = 0; c < k; c++) {
      if (sums[c][3] > 0) {
        centroids[c] = [
          sums[c][0] / sums[c][3],
          sums[c][1] / sums[c][3],
          sums[c][2] / sums[c][3],
        ];
      }
    }
  }

  const scored = centroids
    .map((rgb) => {
      const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
      return { rgb, h, s, l };
    })
    .sort((a, b) => b.s - a.s);

  const avgRgb = (arr: RGB[], fallback: RGB): RGB => {
    if (arr.length === 0) return fallback;
    let r = 0;
    let g = 0;
    let b = 0;
    for (const c of arr) {
      r += c[0];
      g += c[1];
      b += c[2];
    }
    return [r / arr.length, g / arr.length, b / arr.length];
  };

  const primary = boostSaturation(scored[0]?.rgb ?? [214, 52, 68], 1.15);
  // Find a hue-distinct secondary color
  const secondaryObj =
    scored.find((c) => {
      const dh = Math.abs(c.h - (scored[0]?.h ?? 0));
      const hueDiff = Math.min(dh, 360 - dh);
      return hueDiff > 42 && c.s > 0.18;
    }) ?? scored[1];
  const secondary = boostSaturation(secondaryObj?.rgb ?? [48, 96, 178], 1.12);

  const accentObj =
    scored.find((c) => c.rgb !== scored[0]?.rgb && c.rgb !== secondaryObj?.rgb && c.l > 0.42) ??
    scored[2];
  const accent = boostSaturation(accentObj?.rgb ?? [242, 168, 48], 1.15);

  const darkObj =
    [...scored].sort((a, b) => a.l - b.l).find((c) => c.l < 0.45) ?? scored[scored.length - 1];
  const hair: RGB = darkObj ? blendRgb(darkObj.rgb, [32, 34, 56], 0.3) : [44, 42, 68];

  const skin =
    skinCandidates.length > 10
      ? blendRgb(avgRgb(skinCandidates, [252, 214, 184]), [252, 214, 184], 0.35)
      : ([252, 214, 184] as RGB);
  const skinShadow: RGB = [skin[0] * 0.86, skin[1] * 0.78, skin[2] * 0.74];

  const skyTop =
    topSkySamples.length > 8
      ? avgRgb(topSkySamples, secondary)
      : blendRgb(secondary, [38, 72, 138], 0.45);
  const skyBottom = blendRgb(skyTop, accent, 0.35);
  const ground =
    bottomSamples.length > 8
      ? blendRgb(avgRgb(bottomSamples, [96, 108, 132]), [88, 96, 118], 0.35)
      : blendRgb(secondary, [96, 104, 122], 0.55);

  return {
    skyTop,
    skyBottom,
    skin,
    skinShadow,
    hair,
    primary,
    secondary,
    accent,
    ground,
    shadowTint: blendRgb(hair, [38, 46, 92], 0.45),
    highlightTint: blendRgb(accent, [255, 246, 224], 0.68),
  };
}

/**
 * Normalizes any page image URL (data URL, Vite asset, or /api/ru-manga/image proxy URL)
 * into a clean JPEG Data URL sized for fast, crisp Neural AI inference.
 */
async function prepareImagePayload(
  imageUrl: string,
  maxDim = 1280
): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImageElement(imageUrl);
  const origW = img.naturalWidth || 768;
  const origH = img.naturalHeight || 1024;
  const scale = Math.min(1, maxDim / Math.max(origW, origH));
  const width = Math.max(64, Math.round(origW * scale));
  const height = Math.max(64, Math.round(origH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Rasmni AI uchun tayyorlashda canvas xatosi yuz berdi');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  return { dataUrl, width, height };
}

/**
 * MangaNinja Studio Colorization Engine
 * Supports:
 * 1. 'cloud-ai': Real Neural GAN ONNX colorization via sharky172/manga-light-colorizer (/api/colorize/cloud-ai)
 * 2. 'binitdox': External BinitDOX/Manga-Colorizer or xiaogdgenuine/Manga-Colorization-FJ GPU server (/api/colorize/binitdox)
 * 3. 'local': Offline fast client-side ink-preserving & point-guided colorizer
 */
export async function colorizeMangaPage(
  targetUrl: string,
  options: {
    referenceUrl?: string;
    params: MangaNinjaParams;
    points?: PointMatch[];
    engineMode?: ColorEngineMode;
    cloudAiResolution?: CloudAiResolution;
    binitdoxServerUrl?: string;
    fjSuperResolution?: boolean;
    fileName?: string;
  }
): Promise<{
  coloredUrl: string;
  width: number;
  height: number;
  processingMs: number;
  coloredBy: ColorEngineMode;
}> {
  const start = performance.now();
  const {
    referenceUrl,
    params,
    points = [],
    engineMode = 'cloud-ai',
    cloudAiResolution = '768',
    binitdoxServerUrl,
    fjSuperResolution = false,
    fileName = 'manga_page.jpg',
  } = options;

  // 1. Default Real Neural AI path: sharky172/manga-light-colorizer
  if (engineMode === 'cloud-ai') {
    const payload = await prepareImagePayload(targetUrl, 1280);
    const response = await fetch('/api/colorize/cloud-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageDataUrl: payload.dataUrl,
        inferSize: cloudAiResolution,
        fileName,
      }),
    });

    const result = (await response.json().catch(() => ({}))) as {
      coloredImage?: string;
      error?: string;
    };

    if (!response.ok || !result.coloredImage) {
      throw new Error(
        result.error || "Sharky172 AI serveri javob bermadi. Qayta urinib ko'ring."
      );
    }

    const outImg = await loadImageElement(result.coloredImage);
    return {
      coloredUrl: result.coloredImage,
      width: outImg.naturalWidth || payload.width,
      height: outImg.naturalHeight || payload.height,
      processingMs: Math.round(performance.now() - start),
      coloredBy: 'cloud-ai',
    };
  }

  // 2. External BinitDOX / Manga-Colorization-FJ GPU Server path
  if (engineMode === 'binitdox') {
    const trimmedUrl = binitdoxServerUrl?.trim() || '';
    const payload = await prepareImagePayload(targetUrl, 1280);
    const response = await fetch('/api/colorize/binitdox', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        remoteUrl: trimmedUrl,
        imgName: fileName,
        imgWidth: payload.width,
        imgHeight: payload.height,
        imgData: payload.dataUrl,
        useSuperRes: fjSuperResolution,
      }),
    });

    const result = (await response.json().catch(() => ({}))) as {
      coloredImage?: string;
      error?: string;
    };

    if (!response.ok || !result.coloredImage) {
      throw new Error(
        result.error ||
          "BinitDOX / FJ GPU serveri javob bermadi. Sozlamalarda server manzilini tekshiring."
      );
    }

    const outImg = await loadImageElement(result.coloredImage);
    return {
      coloredUrl: result.coloredImage,
      width: outImg.naturalWidth || payload.width,
      height: outImg.naturalHeight || payload.height,
      processingMs: Math.round(performance.now() - start),
      coloredBy: 'binitdox',
    };
  }

  // Resolve active anime palette (Reference-Following or Preset)
  let palette: AnimePalette;
  if (params.style === 'reference' && referenceUrl) {
    palette = await extractPaletteFromReference(referenceUrl);
  } else if (params.style === 'reference') {
    palette = PRESET_PALETTES.shonen;
  } else {
    palette = PRESET_PALETTES[params.style];
  }

  const targetImg = await loadImageElement(targetUrl);
  const origW = targetImg.naturalWidth || 768;
  const origH = targetImg.naturalHeight || 1024;

  // Cap full output resolution to keep crisp manga sharpness + fast IndexedDB storage
  const maxDim = 1080;
  const scale = Math.min(1, maxDim / Math.max(origW, origH));
  const W = Math.max(64, Math.round(origW * scale));
  const H = Math.max(64, Math.round(origH * scale));

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = W;
  fullCanvas.height = H;
  const fullCtx = fullCanvas.getContext('2d', { willReadFrequently: true });
  if (!fullCtx) throw new Error('Canvas konteksti ochilmadi');
  fullCtx.drawImage(targetImg, 0, 0, W, H);
  const fullImgData = fullCtx.getImageData(0, 0, W, H);
  const fullPx = fullImgData.data;

  // Working resolution for fast region segmentation & geodesic diffusion
  const segScale = Math.min(1, 420 / Math.max(W, H));
  const sw = Math.max(48, Math.round(W * segScale));
  const sh = Math.max(48, Math.round(H * segScale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = sw;
  workCanvas.height = sh;
  const workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!workCtx) throw new Error('Work canvas ochilmadi');
  workCtx.drawImage(fullCanvas, 0, 0, sw, sh);
  const workPx = workCtx.getImageData(0, 0, sw, sh).data;

  const totalWork = sw * sh;
  const lum = new Uint8Array(totalWork);
  const grad = new Uint8Array(totalWork);
  const inkMask = new Uint8Array(totalWork);

  for (let i = 0; i < totalWork; i++) {
    const p = i * 4;
    lum[i] = clampByte(0.299 * workPx[p] + 0.587 * workPx[p + 1] + 0.114 * workPx[p + 2]);
  }

  // Sobel edge detector for line-art boundaries
  for (let y = 1; y < sh - 1; y++) {
    const row = y * sw;
    for (let x = 1; x < sw - 1; x++) {
      const i = row + x;
      const gx =
        -lum[i - sw - 1] +
        lum[i - sw + 1] -
        2 * lum[i - 1] +
        2 * lum[i + 1] -
        lum[i + sw - 1] +
        lum[i + sw + 1];
      const gy =
        -lum[i - sw - 1] -
        2 * lum[i - sw] -
        lum[i - sw + 1] +
        lum[i + sw - 1] +
        2 * lum[i + sw] +
        lum[i + sw + 1];
      const mag = Math.min(255, Math.round(Math.sqrt(gx * gx + gy * gy) * 0.32));
      grad[i] = mag;
      // Line-art barrier threshold
      const inkCutoff = params.isLineart ? 72 : 58;
      if (lum[i] < inkCutoff || (lum[i] < 135 && mag > 52)) {
        inkMask[i] = 1;
      }
    }
  }

  // Detect page borders & panel gutters via edge-seeded bright flood fill
  const gutterMask = new Uint8Array(totalWork);
  const queue = new Int32Array(totalWork);
  let qHead = 0;
  let qTail = 0;

  const enqueueGutter = (idx: number) => {
    if (!gutterMask[idx] && lum[idx] > 224 && !inkMask[idx]) {
      gutterMask[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let x = 0; x < sw; x++) {
    enqueueGutter(x);
    enqueueGutter((sh - 1) * sw + x);
  }
  for (let y = 0; y < sh; y++) {
    enqueueGutter(y * sw);
    enqueueGutter(y * sw + (sw - 1));
  }

  while (qHead < qTail) {
    const curr = queue[qHead++];
    const cx = curr % sw;
    const cy = (curr - cx) / sw;
    if (cx > 0) enqueueGutter(curr - 1);
    if (cx < sw - 1) enqueueGutter(curr + 1);
    if (cy > 0) enqueueGutter(curr - sw);
    if (cy < sh - 1) enqueueGutter(curr + sw);
  }

  // Detect horizontal panel bands using gutter rows
  const panelBandTop = new Int32Array(sh);
  const panelBandBottom = new Int32Array(sh);
  const isGutterRow = new Uint8Array(sh);
  for (let y = 0; y < sh; y++) {
    let gCount = 0;
    const row = y * sw;
    for (let x = 0; x < sw; x++) {
      if (gutterMask[row + x]) gCount++;
    }
    if (gCount > sw * 0.78) isGutterRow[y] = 1;
  }

  let curTop = 0;
  for (let y = 0; y < sh; y++) {
    if (isGutterRow[y]) {
      curTop = Math.min(sh - 1, y + 1);
    }
    panelBandTop[y] = curTop;
  }
  let curBot = sh - 1;
  for (let y = sh - 1; y >= 0; y--) {
    if (isGutterRow[y]) {
      curBot = Math.max(0, y - 1);
    }
    panelBandBottom[y] = curBot;
  }

  // Connected-component labeling of ink-bounded regions
  const labels = new Int32Array(totalWork);
  labels.fill(-1);

  interface RegionStats {
    id: number;
    area: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    sumX: number;
    sumY: number;
    sumLum: number;
    sumGrad: number;
    brightPixels: number;
    isBubble: boolean;
    color: RGB;
    secondaryColor?: RGB;
    isSky?: boolean;
  }

  const regions: RegionStats[] = [];

  for (let i = 0; i < totalWork; i++) {
    if (labels[i] !== -1 || inkMask[i] || gutterMask[i]) continue;

    const id = regions.length;
    qHead = 0;
    qTail = 0;
    labels[i] = id;
    queue[qTail++] = i;

    let area = 0;
    let minX = sw;
    let maxX = 0;
    let minY = sh;
    let maxY = 0;
    let sumX = 0;
    let sumY = 0;
    let sumLum = 0;
    let sumGrad = 0;
    let brightPixels = 0;

    while (qHead < qTail) {
      const curr = queue[qHead++];
      const cx = curr % sw;
      const cy = (curr - cx) / sw;
      area++;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      sumX += cx;
      sumY += cy;
      sumLum += lum[curr];
      sumGrad += grad[curr];
      if (lum[curr] > 232) brightPixels++;

      const neighbors = [
        cx > 0 ? curr - 1 : -1,
        cx < sw - 1 ? curr + 1 : -1,
        cy > 0 ? curr - sw : -1,
        cy < sh - 1 ? curr + sw : -1,
      ];
      for (const n of neighbors) {
        if (n !== -1 && labels[n] === -1 && !inkMask[n] && !gutterMask[n]) {
          labels[n] = id;
          queue[qTail++] = n;
        }
      }
    }

    regions.push({
      id,
      area,
      minX,
      maxX,
      minY,
      maxY,
      sumX,
      sumY,
      sumLum,
      sumGrad,
      brightPixels,
      isBubble: false,
      color: palette.secondary,
    });
  }

  // Classify each ink-bounded region semantically & detect speech bubbles
  const bubbleMask = new Uint8Array(totalWork);

  for (const reg of regions) {
    const bw = Math.max(1, reg.maxX - reg.minX + 1);
    const bh = Math.max(1, reg.maxY - reg.minY + 1);
    const bboxArea = bw * bh;
    const fillRatio = reg.area / bboxArea;
    const areaFrac = reg.area / totalWork;
    const meanLum = reg.sumLum / reg.area;
    const meanGrad = reg.sumGrad / reg.area;
    const brightFrac = reg.brightPixels / reg.area;
    const cx = reg.sumX / reg.area;
    const cy = reg.sumY / reg.area;

    const pTop = panelBandTop[Math.round(cy)] ?? 0;
    const pBot = panelBandBottom[Math.round(cy)] ?? sh - 1;
    const pHeight = Math.max(16, pBot - pTop);
    const relY = Math.max(0, Math.min(1, (cy - pTop) / pHeight));
    const relX = cx / sw;

    // Speech bubble heuristic: compact, super bright interior, medium size
    if (
      params.preserveSpeechBubbles &&
      brightFrac > 0.88 &&
      meanLum > 236 &&
      areaFrac > 0.0022 &&
      areaFrac < 0.095 &&
      fillRatio > 0.44 &&
      bw / bh > 0.25 &&
      bw / bh < 4.0
    ) {
      reg.isBubble = true;
      continue;
    }

    // Deterministic region hue selector so neighboring clothing/architectural shapes look richly varied
    const hash = Math.abs(Math.floor(cx * 13 + cy * 29 + reg.id * 7)) % 12;

    if (areaFrac > 0.022 && relY < 0.45 && meanLum > 125) {
      // Sky / atmospheric upper panel backdrop
      reg.isSky = true;
      reg.color = palette.skyTop;
      reg.secondaryColor = palette.skyBottom;
    } else if (
      meanLum > 192 &&
      meanGrad < 26 &&
      areaFrac > 0.0006 &&
      areaFrac < 0.048 &&
      relY > 0.08 &&
      relY < 0.78 &&
      relX > 0.12 &&
      relX < 0.88
    ) {
      // Smooth mid-page bright shapes -> character skin / faces / hands
      reg.color = palette.skin;
      reg.secondaryColor = palette.skinShadow;
    } else if (meanLum < 112) {
      // Dark hair, armor, jacket folds
      reg.color = hash % 3 === 0 ? palette.hair : blendRgb(palette.hair, palette.secondary, 0.35);
    } else if (relY > 0.66 && areaFrac > 0.009) {
      // Ground / rooftop / deck / architectural floor
      reg.color = blendRgb(palette.ground, palette.secondary, hash % 2 === 0 ? 0.28 : 0.12);
    } else if (hash < 4) {
      // Primary character garment / cape / energy
      reg.color = palette.primary;
    } else if (hash < 8) {
      // Secondary garment / cityscape / foliage
      reg.color = palette.secondary;
    } else if (hash < 10) {
      // Warm accent (lanterns, scarf, metal, leaves)
      reg.color = palette.accent;
    } else {
      // Soft atmospheric blend
      reg.color = blendRgb(palette.skyBottom, palette.ground, 0.45);
    }
  }

  // Paint working color buffer (R, G, B float arrays)
  const colorR = new Float32Array(totalWork);
  const colorG = new Float32Array(totalWork);
  const colorB = new Float32Array(totalWork);

  for (let y = 0; y < sh; y++) {
    const pTop = panelBandTop[y];
    const pBot = panelBandBottom[y];
    const pHeight = Math.max(16, pBot - pTop);
    const relY = Math.max(0, Math.min(1, (y - pTop) / pHeight));

    const row = y * sw;
    for (let x = 0; x < sw; x++) {
      const idx = row + x;
      if (gutterMask[idx]) {
        colorR[idx] = 250;
        colorG[idx] = 250;
        colorB[idx] = 250;
        continue;
      }

      const rid = labels[idx];
      if (rid >= 0) {
        const reg = regions[rid];
        if (reg.isBubble) {
          bubbleMask[idx] = 1;
          colorR[idx] = 255;
          colorG[idx] = 255;
          colorB[idx] = 255;
          continue;
        }
        if (reg.isSky && reg.secondaryColor) {
          const skyRgb = blendRgb(reg.color, reg.secondaryColor, Math.min(1, relY * 1.4));
          colorR[idx] = skyRgb[0];
          colorG[idx] = skyRgb[1];
          colorB[idx] = skyRgb[2];
        } else {
          colorR[idx] = reg.color[0];
          colorG[idx] = reg.color[1];
          colorB[idx] = reg.color[2];
        }
      } else {
        // Ink / dark screentone pixels: assign contextual ambient color (vertical panel gradient + hair/shadow tint)
        const bgGrad = blendRgb(palette.skyTop, palette.ground, relY);
        const inkTint = blendRgb(bgGrad, palette.shadowTint, 0.55);
        colorR[idx] = inkTint[0];
        colorG[idx] = inkTint[1];
        colorB[idx] = inkTint[2];
      }
    }
  }

  // Apply MangaNinja Point-Control Correspondence Diffusion!
  if (points.length > 0 && referenceUrl) {
    const pointStrength = Math.max(0.35, Math.min(1, params.guidanceScalePoint / 18));
    const pointRadius = Math.round(Math.min(sw, sh) * (0.09 + (params.guidanceScalePoint / 20) * 0.14));
    const radSq = pointRadius * pointRadius;

    for (const pt of points) {
      const sampled = await sampleColorAtPoint(referenceUrl, pt.refX, pt.refY);
      const tx = Math.max(0, Math.min(sw - 1, Math.round(pt.targetX * (sw - 1))));
      const ty = Math.max(0, Math.min(sh - 1, Math.round(pt.targetY * (sh - 1))));
      const targetIdx = ty * sw + tx;
      const hitRegion = labels[targetIdx];

      // 1. Direct exact ink-bounded region fill if the point clicked inside a region
      if (hitRegion >= 0 && !regions[hitRegion].isBubble) {
        for (let i = 0; i < totalWork; i++) {
          if (labels[i] === hitRegion) {
            colorR[i] = colorR[i] * (1 - pointStrength) + sampled.rgb[0] * pointStrength;
            colorG[i] = colorG[i] * (1 - pointStrength) + sampled.rgb[1] * pointStrength;
            colorB[i] = colorB[i] * (1 - pointStrength) + sampled.rgb[2] * pointStrength;
          }
        }
      }

      // 2. Smooth edge-aware radial neighborhood diffusion (handles multi-strand hair & hatched garments)
      const x0 = Math.max(0, tx - pointRadius);
      const x1 = Math.min(sw - 1, tx + pointRadius);
      const y0 = Math.max(0, ty - pointRadius);
      const y1 = Math.min(sh - 1, ty + pointRadius);
      const seedLum = lum[targetIdx];

      for (let y = y0; y <= y1; y++) {
        const dy = y - ty;
        const row = y * sw;
        for (let x = x0; x <= x1; x++) {
          const dx = x - tx;
          const d2 = dx * dx + dy * dy;
          if (d2 > radSq) continue;
          const idx = row + x;
          if (gutterMask[idx] || bubbleMask[idx]) continue;

          const spatialW = Math.exp((-d2 / radSq) * 2.6);
          const lumDiff = Math.abs(lum[idx] - seedLum) / 255;
          const tonalW = Math.exp(-lumDiff * 3.2);
          const w = spatialW * tonalW * pointStrength * 0.85;

          colorR[idx] = colorR[idx] * (1 - w) + sampled.rgb[0] * w;
          colorG[idx] = colorG[idx] * (1 - w) + sampled.rgb[1] * w;
          colorB[idx] = colorB[idx] * (1 - w) + sampled.rgb[2] * w;
        }
      }
    }
  }

  // Edge-aware bilateral diffusion passes (controlled by denoiseSteps)
  const passes = Math.max(2, Math.min(5, Math.round(params.denoiseSteps / 10)));
  const tmpR = new Float32Array(totalWork);
  const tmpG = new Float32Array(totalWork);
  const tmpB = new Float32Array(totalWork);

  for (let pass = 0; pass < passes; pass++) {
    for (let y = 1; y < sh - 1; y++) {
      const row = y * sw;
      for (let x = 1; x < sw - 1; x++) {
        const idx = row + x;
        if (gutterMask[idx] || bubbleMask[idx]) {
          tmpR[idx] = colorR[idx];
          tmpG[idx] = colorG[idx];
          tmpB[idx] = colorB[idx];
          continue;
        }

        const myInk = inkMask[idx];
        let sr = colorR[idx] * 2;
        let sg = colorG[idx] * 2;
        let sb = colorB[idx] * 2;
        let swSum = 2;

        const nIdx = [idx - 1, idx + 1, idx - sw, idx + sw];
        for (const ni of nIdx) {
          if (gutterMask[ni] || bubbleMask[ni]) continue;
          // Prevent color bleeding across crisp ink walls
          const w = inkMask[ni] === myInk ? 1.0 : 0.12;
          sr += colorR[ni] * w;
          sg += colorG[ni] * w;
          sb += colorB[ni] * w;
          swSum += w;
        }

        tmpR[idx] = sr / swSum;
        tmpG[idx] = sg / swSum;
        tmpB[idx] = sb / swSum;
      }
    }
    colorR.set(tmpR);
    colorG.set(tmpG);
    colorB.set(tmpB);
  }

  // Upscale color field & composite with full-resolution crisp manga ink + anime cel-shading!
  const satBoost = 0.88 + (params.guidanceScaleRef / 15) * 0.42;

  for (let y = 0; y < H; y++) {
    const syF = (y / H) * (sh - 1);
    const sy0 = Math.floor(syF);
    const sy1 = Math.min(sh - 1, sy0 + 1);
    const ty = syF - sy0;

    const rowOffset = y * W;
    for (let x = 0; x < W; x++) {
      const sxF = (x / W) * (sw - 1);
      const sx0 = Math.floor(sxF);
      const sx1 = Math.min(sw - 1, sx0 + 1);
      const tx = sxF - sx0;

      const p = (rowOffset + x) * 4;
      const origR = fullPx[p];
      const origG = fullPx[p + 1];
      const origB = fullPx[p + 2];
      const origLum = 0.299 * origR + 0.587 * origG + 0.114 * origB;

      const i00 = sy0 * sw + sx0;
      const i10 = sy0 * sw + sx1;
      const i01 = sy1 * sw + sx0;
      const i11 = sy1 * sw + sx1;

      // Preserve pristine white gutters & speech bubbles
      if (gutterMask[i00] || bubbleMask[i00]) {
        // Keep text inside speech bubbles ultra-crisp!
        const cleanV = origLum > 205 ? 252 : origLum < 95 ? origLum * 0.82 : origLum;
        fullPx[p] = clampByte(cleanV);
        fullPx[p + 1] = clampByte(cleanV);
        fullPx[p + 2] = clampByte(cleanV);
        continue;
      }

      // Bilinear color sample
      const w00 = (1 - tx) * (1 - ty);
      const w10 = tx * (1 - ty);
      const w01 = (1 - tx) * ty;
      const w11 = tx * ty;

      let cr = colorR[i00] * w00 + colorR[i10] * w10 + colorR[i01] * w01 + colorR[i11] * w11;
      let cg = colorG[i00] * w00 + colorG[i10] * w10 + colorG[i01] * w01 + colorG[i11] * w11;
      let cb = colorB[i00] * w00 + colorB[i10] * w10 + colorB[i01] * w01 + colorB[i11] * w11;

      // Apply saturation boost controlled by guidanceScaleRef
      const cLum = 0.299 * cr + 0.587 * cg + 0.114 * cb;
      cr = cLum + (cr - cLum) * satBoost;
      cg = cLum + (cg - cLum) * satBoost;
      cb = cLum + (cb - cLum) * satBoost;

      // Anime Cel-Shading Tone Mapping + Ink Preservation
      const lNorm = origLum / 255;

      let outR: number;
      let outG: number;
      let outB: number;

      if (origLum < 38) {
        // Pure crisp black ink lines — gently tinted with deep shadow hue so lines feel inked
        const t = origLum / 38;
        outR = origLum * 0.65 + palette.shadowTint[0] * 0.22 * t;
        outG = origLum * 0.65 + palette.shadowTint[1] * 0.22 * t;
        outB = origLum * 0.68 + palette.shadowTint[2] * 0.28 * t;
      } else if (origLum < 150) {
        // Screentone & cel-shadow zone: chromatic shadow blend (never muddy gray!)
        const shT = (origLum - 38) / 112; // 0..1
        const shadowBaseR = cr * 0.66 + palette.shadowTint[0] * 0.34;
        const shadowBaseG = cg * 0.66 + palette.shadowTint[1] * 0.34;
        const shadowBaseB = cb * 0.68 + palette.shadowTint[2] * 0.32;
        const shadeFactor = 0.38 + shT * 0.62;
        outR = shadowBaseR * shadeFactor;
        outG = shadowBaseG * shadeFactor;
        outB = shadowBaseB * shadeFactor;
      } else {
        // Lit anime surface: vibrant cel-color with soft specular highlight lift
        const hiT = (origLum - 150) / 105; // 0..1
        const litFactor = 0.78 + hiT * 0.26;
        // Blend softly toward warm highlight tint on brightest highlights
        const spec = Math.max(0, (lNorm - 0.88) / 0.12) * 0.24;
        outR = cr * litFactor * (1 - spec) + palette.highlightTint[0] * spec;
        outG = cg * litFactor * (1 - spec) + palette.highlightTint[1] * spec;
        outB = cb * litFactor * (1 - spec) + palette.highlightTint[2] * spec;
      }

      fullPx[p] = clampByte(outR);
      fullPx[p + 1] = clampByte(outG);
      fullPx[p + 2] = clampByte(outB);
    }
  }

  fullCtx.putImageData(fullImgData, 0, 0);
  const coloredUrl = fullCanvas.toDataURL('image/jpeg', 0.91);

  return {
    coloredUrl,
    width: W,
    height: H,
    processingMs: Math.round(performance.now() - start),
    coloredBy: 'local',
  };
}
