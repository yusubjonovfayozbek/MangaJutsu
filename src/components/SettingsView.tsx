import React, { useState } from 'react';
import { Check, RotateCcw, Server } from 'lucide-react';
import type {
  AppSettings,
  ColorStylePreset,
  ReadingDirection,
  ReadingMode,
} from '../types/manga';
import { STYLE_PRESETS } from '../types/manga';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onRestoreSamples: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onRestoreSamples,
}) => {
  const [savedFlag, setSavedFlag] = useState(false);

  const patch = (partial: Partial<AppSettings>) => {
    onUpdateSettings({ ...settings, ...partial });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  return (
    <div className="mx-auto max-w-3xl px-6 py-8 space-y-8">
      <div className="flex items-end justify-between border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-50">
            Sozlamalar
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Avtomatik ranglash, o‘quvchi tartibi va MangaNinja dvigateli boshqaruvi
          </p>
        </div>
        {savedFlag && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
            <Check className="h-3.5 w-3.5" />
            Saqlandi
          </span>
        )}
      </div>

      {/* Auto-Coloring Preferences */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-5">
        <h2 className="font-display text-lg font-semibold text-zinc-100">
          Ranglash sozlamalari
        </h2>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-zinc-100">
              Importdan so‘ng darhol ranglash
            </p>
            <p className="text-xs text-zinc-400">
              Yangi manga yoki bob yuklanganda barcha sahifalar avtomatik navbatga qo‘shiladi
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.autoColorOnImport}
            onChange={(e) => patch({ autoColorOnImport: e.target.checked })}
            className="h-4 w-4 accent-rose-600"
          />
        </label>

        <label className="flex items-center justify-between gap-4 border-t border-white/[0.06] pt-4 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-zinc-100">
              Suhbat pufakchalarini oq saqlash
            </p>
            <p className="text-xs text-zinc-400">
              Dialog matnlari aniq o‘qilishi uchun matn pufakchalarini bo‘yamasdan toza saqlaydi
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.preserveSpeechBubbles}
            onChange={(e) => patch({ preserveSpeechBubbles: e.target.checked })}
            className="h-4 w-4 accent-rose-600"
          />
        </label>

        <div className="border-t border-white/[0.06] pt-4 space-y-2">
          <label className="block text-sm font-medium text-zinc-100">
            Standart ranglash palitrasi
          </label>
          <select
            value={settings.defaultStyle}
            onChange={(e) =>
              patch({ defaultStyle: e.target.value as ColorStylePreset })
            }
            className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
          >
            {(Object.keys(STYLE_PRESETS) as ColorStylePreset[]).map((key) => (
              <option key={key} value={key}>
                {STYLE_PRESETS[key].label} — {STYLE_PRESETS[key].shortDesc}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Reader Defaults */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-5">
        <h2 className="font-display text-lg font-semibold text-zinc-100">
          Rangli o‘quvchi tartibi
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Standart ko‘rinish
            </label>
            <select
              value={settings.defaultReadingMode}
              onChange={(e) =>
                patch({ defaultReadingMode: e.target.value as ReadingMode })
              }
              className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            >
              <option value="vertical">Vertikal lenta (Webtoon)</option>
              <option value="single">Bitta sahifa</option>
              <option value="double">Juft sahifa (Manga kitob)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Varaqlash yo‘nalishi
            </label>
            <select
              value={settings.defaultDirection}
              onChange={(e) =>
                patch({ defaultDirection: e.target.value as ReadingDirection })
              }
              className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            >
              <option value="rtl">O‘ngdan chapga (Yaponcha manga)</option>
              <option value="ltr">Chapdan o‘ngga</option>
            </select>
          </div>
        </div>
      </section>

      {/* Engine Configuration */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-zinc-400" />
          <h2 className="font-display text-lg font-semibold text-zinc-100">
            MangaNinja ranglash dvigateli
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => patch({ engineMode: 'local' })}
            className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
              settings.engineMode === 'local'
                ? 'border-rose-500 bg-rose-500/10'
                : 'border-white/[0.08] bg-[#09090B]/60 hover:border-white/[0.18]'
            }`}
          >
            <p className="text-sm font-semibold text-zinc-100">
              Ichki MangaNinja dvigateli
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Tezkor, bepul va GPU talab qilmaydi. Referens palitrasi, nuqtali nazorat va chizma saqlash bilan ishlaydi.
            </p>
          </button>

          <button
            type="button"
            onClick={() => patch({ engineMode: 'remote' })}
            className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
              settings.engineMode === 'remote'
                ? 'border-rose-500 bg-rose-500/10'
                : 'border-white/[0.08] bg-[#09090B]/60 hover:border-white/[0.18]'
            }`}
          >
            <p className="text-sm font-semibold text-zinc-100">
              Tashqi Python GPU Server
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              O‘zingizning MangaNinja PyTorch/Gradio GPU serveringizga to‘g‘ridan-to‘g‘ri ulash.
            </p>
          </button>
        </div>

        {settings.engineMode === 'remote' && (
          <div className="pt-2 space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              Tashqi Gradio / API manzili
            </label>
            <input
              type="url"
              value={settings.remoteServerUrl}
              onChange={(e) => patch({ remoteServerUrl: e.target.value })}
              placeholder="https://your-manganinja-gpu-server/api/predict"
              className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
            />
          </div>
        )}
      </section>

      {/* Restore Sample Library */}
      <section className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#121216] p-6">
        <div>
          <p className="text-sm font-medium text-zinc-100">
            Namuna mangalarni tiklash
          </p>
          <p className="text-xs text-zinc-400">
            Boshlang‘ich namuna mangalarni kutubxonaga qayta qo‘shadi (siz import qilganlar o‘chmaydi).
          </p>
        </div>
        <button
          type="button"
          onClick={onRestoreSamples}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Namunalarni tiklash</span>
        </button>
      </section>
    </div>
  );
};
