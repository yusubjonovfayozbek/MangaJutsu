import React, { useRef, useState } from 'react';
import {
  FileArchive,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ColorStylePreset,
  MangaChapter,
  MangaSeries,
} from '../types/manga';
import {
  DEFAULT_MANGANINJA_PARAMS,
  STYLE_PRESETS,
} from '../types/manga';
import {
  extractPagesFromFiles,
  fileToDataUrl,
  type ImportedPageFile,
} from '../lib/importer';

const GENRE_OPTIONS = [
  'Экшен',
  'Фэнтези',
  'Романтика',
  'Юри',
  'Яой',
  'Этти',
  'Драма',
  'Комедия',
  'Психология',
  'Ужасы',
  'Триллер',
  'Детектив',
  'Гарем',
  'Спорт',
  'Научная фантастика',
  'Повседневность',
  'Исторический',
  'Школа',
  'Приключения',
  'Сверхъестественное',
  'Боевые искусства',
  'Сёнэн',
  'Сэйнэн',
  'Сёдзё',
  'Исекай',
];

interface ImportModalProps {
  isOpen: boolean;
  existingMangas: MangaSeries[];
  defaultStyle: ColorStylePreset;
  defaultAutoColor: boolean;
  isSignedIn?: boolean;
  onSignIn?: () => void;
  onClose: () => void;
  onImportNewManga: (manga: MangaSeries, startColoring: boolean) => Promise<void> | void;
  onAppendChapter: (
    mangaId: string,
    chapter: MangaChapter,
    referenceUrl: string | undefined,
    startColoring: boolean
  ) => Promise<void> | void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  existingMangas,
  defaultStyle,
  defaultAutoColor,
  isSignedIn = false,
  onSignIn,
  onClose,
  onImportNewManga,
  onAppendChapter,
}) => {
  const [targetMode, setTargetMode] = useState<'new' | 'existing'>('new');
  const [selectedMangaId, setSelectedMangaId] = useState<string>(
    existingMangas[0]?.id ?? ''
  );
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('Экшен');
  const [customGenre, setCustomGenre] = useState('');
  const [chapterNumber, setChapterNumber] = useState<string>('1');
  const [chapterTitle, setChapterTitle] = useState('1-bob');
  const [style, setStyle] = useState<ColorStylePreset>(defaultStyle);
  const [referenceUrl, setReferenceUrl] = useState<string>('');
  const [pages, setPages] = useState<ImportedPageFile[]>([]);
  const [autoColor, setAutoColor] = useState<boolean>(defaultAutoColor);
  const [isLineart, setIsLineart] = useState<boolean>(true);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const refInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const resetForm = () => {
    setTitle('');
    setAuthor('');
    setGenre('Экшен');
    setCustomGenre('');
    setChapterNumber('1');
    setChapterTitle('1-bob');
    setReferenceUrl('');
    setPages([]);
    setIsSaving(false);
    setError(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setIsParsing(true);
    setError(null);
    try {
      const result = await extractPagesFromFiles(fileList);
      if (result.pages.length === 0) {
        setError(
          "Rasm sahifalari topilmadi. PNG, JPG, WEBP rasmlar yoki .CBZ/.ZIP manga arxivini tanlang."
        );
      } else {
        setPages((prev) => [...prev, ...result.pages]);
        if (!title && result.suggestedTitle && targetMode === 'new') {
          setTitle(result.suggestedTitle);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Fayllarni o'qishda xatolik yuz berdi."
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleReferenceSelected = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    try {
      const url = await fileToDataUrl(file);
      setReferenceUrl(url);
      setStyle('reference');
    } catch {
      setError("Referens rasmini o'qib bo'lmadi.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pages.length === 0) {
      setError("Kamida bitta manga sahifasi yoki .ZIP/.CBZ faylini tanlang.");
      return;
    }

    if (targetMode === 'new' && !title.trim()) {
      setError("Iltimos, manga nomini kiriting.");
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const now = Date.now();
      const chNum = Math.max(0, Number(chapterNumber) || 1);
      const finalChapterTitle = chapterTitle.trim() || `${chNum}-bob`;
      const mangaPages = pages.map((p, idx) => ({
        id: `page-${now}-${idx}`,
        index: idx,
        name: p.name,
        originalUrl: p.dataUrl,
        status: 'pending' as const,
      }));

      if (targetMode === 'existing' && selectedMangaId) {
        const newChapter: MangaChapter = {
          id: `ch-${now}`,
          number: chNum,
          title: finalChapterTitle,
          pages: mangaPages,
          createdAt: now,
          lastReadPageIndex: 0,
        };
        await onAppendChapter(
          selectedMangaId,
          newChapter,
          referenceUrl || undefined,
          autoColor
        );
        handleClose();
        return;
      }

      const finalTitle = title.trim();
      const finalGenre = customGenre.trim() || genre || 'Манга';
      const newManga: MangaSeries = {
        id: `manga-${now}`,
        title: finalTitle,
        author: author.trim() || "Noma'lum muallif",
        genre: finalGenre,
        description: `${pages.length} sahifalik yuklangan manga (${finalChapterTitle}).`,
        coverUrl: referenceUrl || pages[0].dataUrl,
        referenceUrl: referenceUrl || undefined,
        params: {
          ...DEFAULT_MANGANINJA_PARAMS,
          style: referenceUrl ? 'reference' : style,
          isLineart,
        },
        chapters: [
          {
            id: `ch-${now}`,
            number: chNum,
            title: finalChapterTitle,
            pages: mangaPages,
            createdAt: now,
            lastReadPageIndex: 0,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      await onImportNewManga(newManga, autoColor);
      handleClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Mangani saqlashda xatolik yuz berdi."
      );
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#121216] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <div>
            <h2
              id="import-modal-title"
              className="font-display text-xl font-bold text-zinc-50"
            >
              Manga qo‘shish
            </h2>
            <p className="mt-0.5 text-sm text-zinc-400">
              .ZIP / .CBZ fayl tanlab, nomi, janri va bobini kiriting — ro‘yxat va bazaga saqlanadi
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Yopish"
            className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-6">
          {/* Target Mode Switcher */}
          {existingMangas.length > 0 && (
            <div className="inline-flex rounded-lg bg-[#09090B] p-1 border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setTargetMode('new')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  targetMode === 'new'
                    ? 'bg-zinc-800 text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Yangi manga yaratish
              </button>
              <button
                type="button"
                onClick={() => {
                  setTargetMode('existing');
                  if (!selectedMangaId && existingMangas[0]) {
                    setSelectedMangaId(existingMangas[0].id);
                  }
                }}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  targetMode === 'existing'
                    ? 'bg-zinc-800 text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Mavjud mangaga bob qo‘shish
              </button>
            </div>
          )}

          {/* Drag & Drop File Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFilesSelected(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-8 text-center transition-colors cursor-pointer ${
              dragActive
                ? 'border-rose-500 bg-rose-500/10'
                : 'border-white/[0.14] bg-[#09090B]/60 hover:border-white/[0.28]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.cbz,.zip"
              onChange={(e) => handleFilesSelected(e.target.files)}
              className="hidden"
            />
            {isParsing ? (
              <Loader2 className="h-8 w-8 animate-spin text-rose-500" />
            ) : (
              <FileArchive className="h-8 w-8 text-zinc-400" />
            )}
            <p className="mt-3 text-sm font-medium text-zinc-100">
              {isParsing
                ? "Sahifalar o'qilmoqda..."
                : "Manga rasmlarini yoki .CBZ / .ZIP arxivini shu yerga tashlang"}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              PNG, JPG, WEBP (bir nechta sahifa birga) · Raqam bo‘yicha avtomatik tartiblanadi
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          {/* Imported Page Strip */}
          {pages.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="tabular-nums">
                  Yuklangan sahifalar: {pages.length} ta
                </span>
                <button
                  type="button"
                  onClick={() => setPages([])}
                  className="text-zinc-400 hover:text-rose-400 transition-colors cursor-pointer"
                >
                  Hammasini tozalash
                </button>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5 max-h-44 overflow-y-auto pr-1">
                {pages.map((p, idx) => (
                  <div
                    key={`${p.name}-${idx}`}
                    className="group relative aspect-[3/4] overflow-hidden rounded-lg border border-white/[0.08] bg-zinc-900"
                  >
                    <img
                      src={p.dataUrl}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 py-1 text-[11px] font-mono tabular-nums text-zinc-200">
                      #{idx + 1}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPages((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      aria-label="Sahifani o'chirish"
                      className="absolute right-1 top-1 rounded bg-black/75 p-1 text-zinc-300 opacity-0 transition-opacity group-hover:opacity-100 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Database Save Notice */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
              isSignedIn
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            <span>
              {isSignedIn
                ? 'Umumiy Firebase bazasiga saqlanadi — boshqalar ham ko‘ra oladi.'
                : 'Hozircha faqat brauzeringizda saqlanadi. Umumiy bazaga yozish uchun Google orqali kiring.'}
            </span>
            {!isSignedIn && onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                className="rounded-md bg-white/[0.1] px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/[0.18] cursor-pointer whitespace-nowrap"
              >
                Kirish
              </button>
            )}
          </div>

          {/* Manga Details */}
          {targetMode === 'new' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Manga nomi *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Masalan: Solo Leveling"
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Janrni tanlang *
                </label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
                >
                  {GENRE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Boshqa janr (ixtiyoriy)
                </label>
                <input
                  type="text"
                  value={customGenre}
                  onChange={(e) => setCustomGenre(e.target.value)}
                  placeholder="Masalan: Экшен · Романтика"
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Bob (glava) raqami
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step="any"
                  value={chapterNumber}
                  onChange={(e) => {
                    const val = e.target.value;
                    setChapterNumber(val);
                    if (val.trim()) {
                      setChapterTitle(`${val.trim()}-bob`);
                    }
                  }}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Bob nomi
                </label>
                <input
                  type="text"
                  value={chapterTitle}
                  onChange={(e) => setChapterTitle(e.target.value)}
                  placeholder="1-bob"
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Muallif (ixtiyoriy)
                </label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Muallif ismi"
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-1">
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Mangani tanlang
                </label>
                <select
                  value={selectedMangaId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedMangaId(id);
                    const found = existingMangas.find((m) => m.id === id);
                    const nextNum = (found?.chapters.length ?? 0) + 1;
                    setChapterNumber(String(nextNum));
                    setChapterTitle(`${nextNum}-bob`);
                  }}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
                >
                  {existingMangas.slice(0, 200).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({m.chapters.length} bob)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Bob (glava) raqami
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step="any"
                  value={chapterNumber}
                  onChange={(e) => {
                    const val = e.target.value;
                    setChapterNumber(val);
                    if (val.trim()) {
                      setChapterTitle(`${val.trim()}-bob`);
                    }
                  }}
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Yangi bob nomi
                </label>
                <input
                  type="text"
                  value={chapterTitle}
                  onChange={(e) => setChapterTitle(e.target.value)}
                  placeholder="2-bob"
                  className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* MangaNinja Reference Image & Color Style */}
          <div className="border-t border-white/[0.08] pt-5 grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-zinc-300 mb-2">
                Referens rasm (ixtiyoriy)
              </label>
              <input
                ref={refInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleReferenceSelected(e.target.files)}
                className="hidden"
              />
              {referenceUrl ? (
                <div className="relative aspect-[3/4] w-full max-w-[160px] overflow-hidden rounded-xl border border-white/[0.12] bg-zinc-900">
                  <img
                    src={referenceUrl}
                    alt="MangaNinja referens rasmi"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setReferenceUrl('')}
                    className="absolute right-1.5 top-1.5 rounded-md bg-black/75 p-1 text-zinc-200 hover:text-rose-400 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => refInputRef.current?.click()}
                  className="flex h-36 w-full flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.14] bg-[#09090B]/50 px-3 text-center text-xs text-zinc-400 transition-colors hover:border-white/[0.28] hover:text-zinc-200 cursor-pointer"
                >
                  <ImagePlus className="h-5 w-5 mb-2 text-zinc-500" />
                  <span>Rangli muqova yoki qahramon rasmi</span>
                </button>
              )}
            </div>

            <div className="md:col-span-8 space-y-3">
              <label className="block text-xs font-medium text-zinc-300">
                Ranglash uslubi (MangaNinja palitrasi)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(Object.keys(STYLE_PRESETS) as ColorStylePreset[]).map((key) => {
                  const preset = STYLE_PRESETS[key];
                  const active = style === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStyle(key)}
                      className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-rose-500 bg-rose-500/10 text-zinc-50'
                          : 'border-white/[0.08] bg-[#09090B]/70 text-zinc-300 hover:border-white/[0.2]'
                      }`}
                    >
                      <div className="flex items-center gap-1 mb-1.5">
                        {preset.swatches.map((hex) => (
                          <span
                            key={hex}
                            style={{ backgroundColor: hex }}
                            className="h-2.5 w-2.5 rounded-sm"
                          />
                        ))}
                      </div>
                      <span className="text-xs font-semibold leading-tight">
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 space-y-2">
                <label className="flex items-center gap-2.5 text-sm text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoColor}
                    onChange={(e) => setAutoColor(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-600 accent-rose-600"
                  />
                  <span>Importdan so‘ng barcha sahifalarni darhol ranglashni boshlash</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isLineart}
                    onChange={(e) => setIsLineart(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-zinc-600 accent-rose-600"
                  />
                  <span>Qora-oq chizma rejimi (is_lineart — siyoh chiziqlarini aniq saqlash)</span>
                </label>
              </div>
            </div>
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-3 border-t border-white/[0.08] pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] cursor-pointer"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              disabled={pages.length === 0 || isParsing || isSaving}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <span>
                {isSaving
                  ? 'Bazaga saqlanmoqda...'
                  : autoColor
                  ? `Qo‘shish va ranglash (${pages.length} sahifa)`
                  : `Ro‘yxat va bazaga qo‘shish (${pages.length})`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
