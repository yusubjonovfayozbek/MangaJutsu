import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Loader2,
  RotateCcw,
  Server,
  Sparkles,
  Wifi,
} from 'lucide-react';
import type {
  AppSettings,
  CloudAiResolution,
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

const COLAB_BRIDGE_SNIPPET = `# Google Colab / Kaggle (T4 GPU) — Manga-Colorization-FJ & BinitDOX Bridge
!git clone https://github.com/xiaogdgenuine/Manga-Colorization-FJ.git
%cd Manga-Colorization-FJ
!pip install -q flask flask-cors pyngrok pillow torch torchvision

import base64, io, os, subprocess, tempfile
from flask import Flask, request, jsonify
from flask_cors import CORS
from pyngrok import ngrok

app = Flask(__name__)
CORS(app)

@app.get("/")
def health():
    return "Manga Colorizer FJ/BinitDOX GPU Server is Up and Running!"

@app.post("/colorize-image-data")
def colorize():
    body = request.get_json(force=True)
    raw = body["imgData"].split(",")[-1]
    use_sr = bool(body.get("useSuperRes", False))
    with tempfile.TemporaryDirectory() as tmp:
        in_path = os.path.join(tmp, "input.png")
        out_dir = os.path.join(tmp, "out")
        os.makedirs(out_dir, exist_ok=True)
        with open(in_path, "wb") as f:
            f.write(base64.b64decode(raw))
        cmd = ["python", "inference.py", "-p", in_path, "-s", out_dir, "-ct"]
        if use_sr:
            cmd.append("-sr")
        subprocess.run(cmd, check=True)
        out_files = [f for f in os.listdir(out_dir) if f.lower().endswith((".png", ".jpg", ".webp"))]
        with open(os.path.join(out_dir, out_files[0]), "rb") as f:
            b64 = base64.b64encode(f.read()).decode("utf-8")
        return jsonify({"colorImgData": "data:image/png;base64," + b64})

public_url = ngrok.connect(5000)
print("Public GPU URL:", public_url)
app.run(port=5000)`;

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onRestoreSamples,
}) => {
  const [savedFlag, setSavedFlag] = useState(false);
  const [pingState, setPingState] = useState<{
    loading: boolean;
    ok?: boolean;
    message?: string;
  }>({ loading: false });
  const [showBridgeCode, setShowBridgeCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const patch = (partial: Partial<AppSettings>) => {
    onUpdateSettings({ ...settings, ...partial, settingsVersion: 2 });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 1800);
  };

  const handleTestGpuServer = async () => {
    setPingState({ loading: true });
    try {
      const res = await fetch('/api/colorize/binitdox/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remoteUrl: settings.binitdoxServerUrl }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (res.ok && data.ok) {
        setPingState({
          loading: false,
          ok: true,
          message: data.message || 'GPU server faol va tayyor!',
        });
      } else {
        setPingState({
          loading: false,
          ok: false,
          message: data.error || "Serverga ulanib bo'lmadi.",
        });
      }
    } catch {
      setPingState({
        loading: false,
        ok: false,
        message: "Tarmoq xatosi: server bilan aloqa o'rnatilmadi.",
      });
    }
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(COLAB_BRIDGE_SNIPPET);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard blocked in iframe fallback
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-6 py-8 space-y-8">
      <div className="flex items-end justify-between border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-50">
            Sozlamalar
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Neyron AI ranglash dvigateli, sifat darajasi va o‘quvchi tartibi
          </p>
        </div>
        {savedFlag && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
            <Check className="h-3.5 w-3.5" />
            Saqlandi
          </span>
        )}
      </div>

      {/* Neural AI Engine Selection */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-rose-500" />
          <h2 className="font-display text-lg font-semibold text-zinc-100">
            AI ranglash dvigateli
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => patch({ engineMode: 'cloud-ai' })}
            className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
              settings.engineMode === 'cloud-ai'
                ? 'border-rose-500 bg-rose-500/10'
                : 'border-white/[0.08] bg-[#09090B]/60 hover:border-white/[0.18]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-zinc-100">Sharky172 AI</p>
              <Sparkles className="h-3.5 w-3.5 text-rose-400 shrink-0" />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Bepul neyron tarmoq (manga-light-colorizer). Terini, soch va kiyimlarni tabiiy ranglaydi.
            </p>
          </button>

          <button
            type="button"
            onClick={() => patch({ engineMode: 'binitdox' })}
            className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
              settings.engineMode === 'binitdox'
                ? 'border-rose-500 bg-rose-500/10'
                : 'border-white/[0.08] bg-[#09090B]/60 hover:border-white/[0.18]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-zinc-100">BinitDOX / FJ GPU</p>
              <Server className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              O‘zingizning Colab/Kaggle PyTorch GPU serveringizga ulash (Real-ESRGAN 4x bilan).
            </p>
          </button>

          <button
            type="button"
            onClick={() => patch({ engineMode: 'local' })}
            className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
              settings.engineMode === 'local'
                ? 'border-rose-500 bg-rose-500/10'
                : 'border-white/[0.08] bg-[#09090B]/60 hover:border-white/[0.18]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-zinc-100">Tezkor ichki rejim</p>
              <Cpu className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Oflayn brauzer algoritmi. Kutishsiz ishlaydi, nuqtali palitra nazoratini qo‘llaydi.
            </p>
          </button>
        </div>

        {/* Sharky172 Resolution Selector */}
        {settings.engineMode === 'cloud-ai' && (
          <div className="border-t border-white/[0.06] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-zinc-100">
                  AI aniqlik o‘lchami (infer_size)
                </p>
                <p className="text-xs text-zinc-400">
                  768px — tezlik va manga detallari uchun eng optimal muvozanat
                </p>
              </div>
              <span className="font-mono text-xs text-zinc-400">
                sharky172/manga-light-colorizer
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { value: '512', label: '512px', desc: 'Tez (~10s)' },
                  { value: '768', label: '768px', desc: 'Standart (~20s)' },
                  { value: '1024', label: '1024px', desc: 'Yuqori sifat' },
                ] as Array<{ value: CloudAiResolution; label: string; desc: string }>
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => patch({ cloudAiResolution: opt.value })}
                  className={`rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                    settings.cloudAiResolution === opt.value
                      ? 'border-rose-500 bg-rose-500/15 text-zinc-50'
                      : 'border-white/[0.08] bg-[#09090B] text-zinc-300 hover:border-white/[0.2]'
                  }`}
                >
                  <p className="font-mono text-sm font-semibold">{opt.label}</p>
                  <p className="text-[11px] text-zinc-400">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* BinitDOX / Manga-Colorization-FJ GPU Config */}
        {settings.engineMode === 'binitdox' && (
          <div className="border-t border-white/[0.06] pt-4 space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                BinitDOX / Manga-Colorization-FJ server manzili (ngrok / HTTPS)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={settings.binitdoxServerUrl}
                  onChange={(e) => {
                    patch({ binitdoxServerUrl: e.target.value });
                    setPingState({ loading: false });
                  }}
                  placeholder="https://xxxx-xx-xx.ngrok-free.app"
                  className="flex-1 rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleTestGpuServer}
                  disabled={pingState.loading || !settings.binitdoxServerUrl.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.08] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {pingState.loading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-500" />
                  ) : (
                    <Wifi className="h-3.5 w-3.5 text-zinc-300" />
                  )}
                  <span>Ulanishni tekshirish</span>
                </button>
              </div>
              {pingState.message && (
                <p
                  className={`text-xs pt-1 ${
                    pingState.ok ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {pingState.message}
                </p>
              )}
            </div>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-zinc-100">
                  Real-ESRGAN 4x aniqlik (Manga-Colorization-FJ)
                </p>
                <p className="text-xs text-zinc-400">
                  GPU serverda `-sr` bayrog‘i orqali sahifa aniqligini oshirish
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.fjSuperResolution}
                onChange={(e) => patch({ fjSuperResolution: e.target.checked })}
                className="h-4 w-4 accent-rose-600"
              />
            </label>

            <div className="rounded-xl border border-white/[0.08] bg-[#09090B] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowBridgeCode((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-medium text-zinc-300 hover:bg-white/[0.03] cursor-pointer"
              >
                <span>
                  Google Colab / Kaggle (Bepul GPU) uchun tayyor ko‘prik skripti
                </span>
                {showBridgeCode ? (
                  <ChevronUp className="h-4 w-4 text-zinc-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-zinc-400" />
                )}
              </button>
              {showBridgeCode && (
                <div className="border-t border-white/[0.06] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-zinc-400">
                      Ushbu kodni Colab GPU da ishga tushiring va chiqqan `ngrok` manzilini yuqoriga joylang.
                    </p>
                    <button
                      type="button"
                      onClick={handleCopySnippet}
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.1] px-2.5 py-1 text-xs text-zinc-200 hover:bg-white/[0.06] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Nusxalandi</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Nusxalash</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="max-h-56 overflow-auto rounded-lg bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                    {COLAB_BRIDGE_SNIPPET}
                  </pre>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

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
              Ichki rejimda dialog matnlari aniq o‘qilishi uchun matn pufakchalarini toza saqlaydi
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
            Standart palitra uslubi (Ichki va Nuqtali rejim uchun)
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

      {/* Cloud Database & Storage */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-rose-500" />
          <h2 className="font-display text-lg font-semibold text-zinc-100">
            Bulut bazasi (Barcha foydalanuvchilar uchun)
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-zinc-400">
          Asosiy umumiy baza sifatida <strong className="text-zinc-200">Firebase Firestore</strong> ulangan: ranglangan sahifalar avtomatik bazaga saqlanadi va qayta ochilganda AI ishlatmasdan to‘g‘ridan-to‘g‘ri bazadan olinadi. Yangi ranglangan sahifalarni bazaga yozish uchun tepadan <strong className="text-zinc-200">Kirish</strong> (Google) qiling. Quyidagi Supabase maydonlari esa ixtiyoriy qo‘shimcha zaxira sifatida ishlaydi.
        </p>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Supabase URL (Project URL)
            </label>
            <input
              type="url"
              value={settings.supabaseUrl || ''}
              onChange={(e) => patch({ supabaseUrl: e.target.value })}
              placeholder="https://xyzproject.supabase.co"
              className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Supabase Anon / Public Key
            </label>
            <input
              type="password"
              value={settings.supabaseKey || ''}
              onChange={(e) => patch({ supabaseKey: e.target.value })}
              placeholder="eyJhbGciOi..."
              className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Restore Sample Library */}
      <section className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-6">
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
