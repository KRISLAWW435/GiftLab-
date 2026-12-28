import { Compass, Sparkles, UserRound } from 'lucide-react';
import type { AgeMode } from '../types/project';

interface AgeGateProps {
  projectCount: number;
  authorName: string;
  onAuthorNameChange: (name: string) => void;
  onSelectMode: (mode: AgeMode) => void;
}

export function AgeGate({
  projectCount,
  authorName,
  onAuthorNameChange,
  onSelectMode,
}: AgeGateProps) {
  const hasAuthorName = authorName.trim().length > 0;

  return (
    <div
      data-testid="age-gate-screen"
      className="gl-min-h-screen bg-transparent text-gl-text flex flex-col"
    >
      {/* Clean Top Bar (Brand only) */}
      <header className="relative z-10 gl-glass-header border-b gl-safe-top">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-gl-text whitespace-nowrap shrink-0">
            GiftLab
          </span>
          <span className="text-sm text-gl-text-muted truncate">
            Мастерская 3D-подарков
          </span>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-5 sm:px-8 py-8 sm:py-12">
        <div className="w-full max-w-4xl space-y-7">
          <div className="text-center space-y-3 max-w-2xl mx-auto">
            <h1 className="gl-title-display font-display text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold leading-[1.15] [text-wrap:balance] text-white">
              Выбери, как удобно создавать открытку
            </h1>
            <p className="text-base sm:text-lg text-gl-text-secondary leading-relaxed">
              Мы подготовили две версии редактора. Режим всегда можно переключить позже прямо в шапке.
            </p>
          </div>

          {/* Author Full Name (required before creating a card; added automatically to downloaded filenames) */}
          <div className="gl-card p-4 sm:p-5 max-w-xl mx-auto">
            <label className="block space-y-2">
              <div className="flex items-center gap-2">
                <UserRound className="w-4 h-4 text-violet-300 shrink-0" />
                <span className="text-sm sm:text-base font-semibold text-white">
                  Твоё имя и фамилия <span className="text-amber-300">*</span>
                </span>
                <span className="text-xs text-amber-200/90">обязательно</span>
              </div>
              <input
                type="text"
                data-testid="age-gate-author-name"
                required
                maxLength={60}
                value={authorName}
                onChange={(e) => onAuthorNameChange(e.target.value)}
                placeholder="Например: Иван Петров"
                className="gl-input !min-h-[48px] !text-base"
              />
              <p className="text-xs text-gl-text-muted">
                {hasAuthorName
                  ? 'Автоматически добавится в название файла при скачивании ZIP-архива и видео.'
                  : 'Впиши имя и фамилию, чтобы выбрать режим и создать открытку.'}
              </p>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* Card 1: 7-12 years (Kid Step-by-Step Wizard) */}
            <button
              type="button"
              data-testid="age-mode-kid"
              disabled={!hasAuthorName}
              onClick={() => {
                if (!hasAuthorName) return;
                onSelectMode('kid');
              }}
              className={`gl-card p-6 sm:p-8 text-left flex flex-col justify-between gap-6 transition-opacity ${
                hasAuthorName
                  ? 'gl-card-interactive cursor-pointer group hover:border-violet-300/60'
                  : 'opacity-55 cursor-not-allowed'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    7–12 лет
                  </span>
                  <span className="w-12 h-12 rounded-2xl bg-violet-500/20 border border-violet-300/35 flex items-center justify-center shrink-0 text-amber-200">
                    <Sparkles className="w-6 h-6" />
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="font-display text-xl font-bold text-violet-100">
                    Пошаговый мастер
                  </h2>
                  <p className="text-base text-gl-text-secondary leading-relaxed">
                    Понятное создание открытки шаг за шагом — крупный текст, объяснения и готовые подсказки на каждом экране.
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-white/10 text-sm sm:text-base text-gl-text-secondary">
                  <p>1. Пять простых шагов: от повода до готового подарка</p>
                  <p>2. Одна звезда за раз с идеями пожеланий и картинками</p>
                  <p>3. Без сложных настроек размера, масштаба и координат</p>
                </div>
              </div>

              <div className="pt-2">
                <span
                  className={`gl-btn-primary w-full text-base min-h-[52px] ${
                    hasAuthorName ? '' : 'opacity-45'
                  }`}
                >
                  Выбрать режим 7–12 лет
                </span>
              </div>
            </button>

            {/* Card 2: 13+ years (Full Studio) */}
            <button
              type="button"
              data-testid="age-mode-adult"
              disabled={!hasAuthorName}
              onClick={() => {
                if (!hasAuthorName) return;
                onSelectMode('adult');
              }}
              className={`gl-card p-6 sm:p-8 text-left flex flex-col justify-between gap-6 transition-opacity ${
                hasAuthorName
                  ? 'gl-card-interactive cursor-pointer group hover:border-sky-300/50'
                  : 'opacity-55 cursor-not-allowed'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                    13+ лет
                  </span>
                  <span className="w-12 h-12 rounded-2xl bg-sky-500/18 border border-sky-300/30 flex items-center justify-center shrink-0 text-sky-200">
                    <Compass className="w-6 h-6" />
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="font-display text-xl font-bold text-sky-100">
                    Полная студия
                  </h2>
                  <p className="text-base text-gl-text-secondary leading-relaxed">
                    Все инструменты мастера: ручное 3D-размещение звёзд, линии связей, шрифты и настройка открытки под телефон и компьютер.
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-white/10 text-sm sm:text-base text-gl-text-secondary">
                  <p>1. Свободное перемещение звёзд в 3D и рисование связей</p>
                  <p>2. Гибкая настройка размеров, отступов, шрифтов и цветов</p>
                  <p>3. Кадрирование фото, своя музыка и экспорт MP4 / ZIP</p>
                </div>
              </div>

              <div className="pt-2">
                <span
                  className={`gl-btn-secondary w-full text-base min-h-[52px] text-white border-white/25 ${
                    hasAuthorName ? '' : 'opacity-45'
                  }`}
                >
                  Выбрать режим 13+ лет
                </span>
              </div>
            </button>
          </div>

          {projectCount > 0 && (
            <p className="text-center text-sm text-gl-text-muted">
              У тебя уже сохранено проектов: {projectCount} — они откроются в любом выбранном режиме.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
