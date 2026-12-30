export type ColorStylePreset =
  | 'reference'
  | 'shonen'
  | 'seinen'
  | 'ghibli'
  | 'shojo'
  | 'cyber';

export type PageColorStatus = 'pending' | 'processing' | 'done' | 'error';

export type ColorEngineMode = 'cloud-ai' | 'binitdox' | 'local';

export type CloudAiResolution = '512' | '768' | '1024';

export type ReadingMode = 'vertical' | 'single' | 'double';

export type ReadingDirection = 'rtl' | 'ltr';

export interface PointMatch {
  id: string;
  refX: number; // 0..1 normalized
  refY: number; // 0..1 normalized
  targetX: number; // 0..1 normalized
  targetY: number; // 0..1 normalized
  sampledHex?: string;
}

export interface MangaNinjaParams {
  style: ColorStylePreset;
  isLineart: boolean;
  denoiseSteps: number; // 10..50
  guidanceScaleRef: number; // 1..15
  guidanceScalePoint: number; // 1..20
  preserveSpeechBubbles: boolean;
}

export interface MangaPage {
  id: string;
  index: number;
  name: string;
  originalUrl: string; // DataURL or local asset URL
  coloredUrl?: string; // DataURL once colorized
  status: PageColorStatus;
  errorMessage?: string;
  width?: number;
  height?: number;
  points?: PointMatch[];
  coloredAt?: number;
  processingMs?: number;
  coloredBy?: ColorEngineMode;
  fromDatabase?: boolean;
}

export interface MangaChapter {
  id: string;
  number: number;
  title: string;
  pages: MangaPage[];
  createdAt: number;
  lastReadPageIndex: number;
  lang?: string;
}

export interface MangaSeries {
  id: string;
  title: string;
  author: string;
  genre: string;
  description: string;
  coverUrl: string;
  referenceUrl?: string; // Colored reference art for MangaNinja reference-following
  params: MangaNinjaParams;
  chapters: MangaChapter[];
  createdAt: number;
  updatedAt: number;
  isSample?: boolean;
  remoteMangaDexId?: string;
}

export interface AppSettings {
  autoColorOnImport: boolean;
  defaultStyle: ColorStylePreset;
  defaultReadingMode: ReadingMode;
  defaultDirection: ReadingDirection;
  engineMode: ColorEngineMode;
  cloudAiResolution: CloudAiResolution;
  binitdoxServerUrl: string;
  fjSuperResolution: boolean;
  supabaseUrl: string;
  supabaseKey: string;
  remoteServerUrl?: string;
  preserveSpeechBubbles: boolean;
  settingsVersion?: number;
}

export interface QueueItem {
  mangaId: string;
  mangaTitle: string;
  chapterId: string;
  chapterTitle: string;
  pageId: string;
  pageIndex: number;
}

export const DEFAULT_MANGANINJA_PARAMS: MangaNinjaParams = {
  style: 'reference',
  isLineart: true,
  denoiseSteps: 24,
  guidanceScaleRef: 9,
  guidanceScalePoint: 15,
  preserveSpeechBubbles: true,
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  autoColorOnImport: true,
  defaultStyle: 'reference',
  defaultReadingMode: 'vertical',
  defaultDirection: 'rtl',
  engineMode: 'cloud-ai',
  cloudAiResolution: '768',
  binitdoxServerUrl: '',
  fjSuperResolution: false,
  supabaseUrl: '',
  supabaseKey: '',
  preserveSpeechBubbles: true,
  settingsVersion: 3,
};

export const STYLE_PRESETS: Record<
  ColorStylePreset,
  {
    label: string;
    shortDesc: string;
    swatches: [string, string, string, string];
  }
> = {
  reference: {
    label: 'Referens ranglari',
    shortDesc: "MangaNinja referens rasmidan palitrani aniq ko'chiradi",
    swatches: ['#E11D48', '#3B4CC0', '#F59E0B', '#FCD5B8'],
  },
  shonen: {
    label: 'Shonen yorqin',
    shortDesc: "Kuchli kontrastli anime jangovar sahnalari uchun",
    swatches: ['#DC2626', '#2563EB', '#F59E0B', '#FBD3B4'],
  },
  seinen: {
    label: 'Kino Seinen',
    shortDesc: "Tungi shahar, yomg'ir va dramatik sovuq-iliq ohanglar",
    swatches: ['#1E3A5F', '#B91C1C', '#D97706', '#EBC4A8'],
  },
  ghibli: {
    label: 'Sarguzasht iliq',
    shortDesc: "Moviy osmon, tabiat va yumshoq akvarel kayfiyati",
    swatches: ['#0EA5E9', '#10B981', '#F59E0B', '#FCE0C6'],
  },
  shojo: {
    label: 'Pastel Shojo',
    shortDesc: "Nafis pushti, lavanda va yorug' romantik ohanglar",
    swatches: ['#EC4899', '#8B5CF6', '#38BDF8', '#FDE2D2'],
  },
  cyber: {
    label: 'Tungi Kiber',
    shortDesc: "Chuqur tungi fon va keskin elektr rang aksentlari",
    swatches: ['#06B6D4', '#E11D48', '#6366F1', '#F4CEB8'],
  },
};
