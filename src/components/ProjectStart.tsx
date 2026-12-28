import { useState } from 'react';
import {
  ArrowRight,
  Compass,
  Copy,
  Eye,
  FolderOpen,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CompositionPresetPreview } from '../assets/shapePreviews';
import {
  COSMIC_PALETTES,
  EDITOR_SHAPE_TEMPLATES,
  OCCASION_PRESETS,
  createNewProject,
  formatRecipientPhrase,
} from '../scene/paletteConfig';
import {
  isStarComplete,
  type AgeMode,
  type ConstellationProject,
  type OccasionId,
} from '../types/project';

interface ProjectStartProps {
  ageMode: AgeMode;
  projects: ConstellationProject[];
  loading: boolean;
  authorName: string;
  onAuthorNameChange: (name: string) => void;
  onSwitchAgeMode: (mode: AgeMode) => void;
  onCreateProject: (project: ConstellationProject) => void;
  onOpenProject: (project: ConstellationProject) => void;
  onPreviewProject: (project: ConstellationProject) => void;
  onDuplicateProject: (project: ConstellationProject) => void;
  onDeleteProject: (projectId: string) => void;
}

const START_SHAPE_TEMPLATES = EDITOR_SHAPE_TEMPLATES.filter(
  (t) => t.id !== 'gold_tree',
);

const DEFAULT_SHAPE_FOR_OCCASION: Record<OccasionId, string> = {
  new_year: 'classic_tree',
  mothers_day: 'warm_heart',
  birthday: 'star_flower',
  teachers_day: 'cosmic_arc',
  custom: 'classic_tree',
};

const KID_QUICK_RECIPIENTS = ['мамы', 'папы', 'бабушки', 'лучшего друга', 'подруги', 'учителя'];

export function ProjectStart({
  ageMode,
  projects,
  loading,
  authorName,
  onAuthorNameChange,
  onSwitchAgeMode,
  onCreateProject,
  onOpenProject,
  onPreviewProject,
  onDuplicateProject,
  onDeleteProject,
}: ProjectStartProps) {
  const [selectedOccasion, setSelectedOccasion] = useState<OccasionId>('new_year');
  const [selectedShapeTemplateId, setSelectedShapeTemplateId] = useState<string>('classic_tree');
  const [shapeManuallyPicked, setShapeManuallyPicked] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [recipientInput, setRecipientInput] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isKidMode = ageMode === 'kid';
  const hasAuthorName = authorName.trim().length > 0;
  const activePreset =
    OCCASION_PRESETS.find((p) => p.id === selectedOccasion) ?? OCCASION_PRESETS[0];
  const activeShapeTpl =
    EDITOR_SHAPE_TEMPLATES.find((t) => t.id === selectedShapeTemplateId) ??
    EDITOR_SHAPE_TEMPLATES[0];

  const handleSelectOccasion = (occasionId: OccasionId) => {
    setSelectedOccasion(occasionId);
    if (!shapeManuallyPicked) {
      setSelectedShapeTemplateId(DEFAULT_SHAPE_FOR_OCCASION[occasionId]);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedAuthor = authorName.trim();
    if (!trimmedAuthor) return;
    const project = createNewProject(
      selectedOccasion,
      titleInput.trim() || activePreset.defaultTitle,
      recipientInput.trim() || activePreset.defaultRecipient,
      activeShapeTpl.composition,
      { shapeTemplateId: activeShapeTpl.id },
    );
    onCreateProject({ ...project, authorName: trimmedAuthor });
  };

  const formatDate = (ts: number) =>
    new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(ts);

  return (
    <div className="gl-min-h-screen bg-transparent text-gl-text flex flex-col">
      {/* Top Bar */}
      <header className="relative z-10 gl-glass-header border-b gl-safe-top">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-3.5 sm:py-4 flex items-center justify-between gap-6">
          <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-gl-text whitespace-nowrap shrink-0">
            GiftLab
          </span>

          <div
            role="group"
            aria-label="Возрастной режим"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-gl-input border border-white/15 shrink-0"
          >
            <button
              type="button"
              data-testid="start-mode-kid"
              data-selected={isKidMode}
              onClick={() => onSwitchAgeMode('kid')}
              className="gl-tab !min-h-[36px] !px-3 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>7–12 лет</span>
            </button>
            <button
              type="button"
              data-testid="start-mode-adult"
              data-selected={!isKidMode}
              onClick={() => onSwitchAgeMode('adult')}
              className="gl-tab !min-h-[36px] !px-3 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span>13+ лет</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-5 sm:px-8 py-7 sm:py-10 space-y-10">
        {isKidMode ? (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-sm sm:text-base font-semibold text-amber-200/95">
                Пошаговый мастер для 7–12 лет
              </p>
              <h1 className="gl-title-display font-display text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold leading-[1.15] tracking-[-0.025em] [text-wrap:balance] text-white">
                Собери свою 3D-открытку шаг за шагом
              </h1>
              <p className="text-gl-text-secondary text-base sm:text-lg leading-relaxed">
                Внутри ждут 5 понятных шагов: выберешь повод, форму из звёзд, придумаешь тёплые пожелания и украсишь конверт.
              </p>
            </div>

            <form
              onSubmit={handleCreate}
              className="lg:col-span-7 gl-card p-6 sm:p-8 space-y-6"
            >
              <div className="space-y-1">
                <h2 className="gl-title-display font-display text-2xl font-bold text-white">
                  Начать новый подарок
                </h2>
                <p className="text-base text-gl-text-secondary">
                  Выбери повод и напиши, кому подаришь созвездие — всё остальное настроим дальше.
                </p>
              </div>

              <div className="space-y-2.5">
                <span className="text-base font-semibold text-gl-text block">
                  1. Какой сегодня праздник?
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {OCCASION_PRESETS.map((preset) => {
                    const active = preset.id === selectedOccasion;
                    const pal = COSMIC_PALETTES[preset.defaultPalette];
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-selected={active}
                        onClick={() => handleSelectOccasion(preset.id)}
                        className="gl-choice flex items-center gap-3 px-4 py-3 min-h-[52px] text-base font-semibold text-left"
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0 border border-white/35"
                          style={{ background: pal.nebulaPrimary }}
                        />
                        <span className="truncate">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="block space-y-2">
                  <span className="text-base font-semibold text-gl-text block">
                    2. Для кого открытка?
                  </span>
                  <input
                    type="text"
                    maxLength={40}
                    value={recipientInput}
                    onChange={(e) => setRecipientInput(e.target.value)}
                    placeholder={`Например: ${activePreset.defaultRecipient}`}
                    className="gl-input !min-h-[52px] !text-base"
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  {KID_QUICK_RECIPIENTS.map((name) => (
                    <button
                      key={name}
                      type="button"
                      data-selected={recipientInput.trim().toLowerCase() === name}
                      onClick={() => setRecipientInput(name)}
                      className="gl-choice px-3.5 py-2 min-h-[42px] text-sm sm:text-base font-medium"
                    >
                      Для {name}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-base font-semibold text-gl-text block">
                  3. Твоё имя и фамилия <span className="text-amber-300">*</span>
                </span>
                <input
                  type="text"
                  data-testid="start-author-name-input"
                  required
                  maxLength={60}
                  value={authorName}
                  onChange={(e) => onAuthorNameChange(e.target.value)}
                  placeholder="Например: Иван Петров"
                  className="gl-input !min-h-[52px] !text-base"
                />
                <span className="text-xs text-gl-text-muted block">
                  {hasAuthorName
                    ? 'Добавится автоматически при скачивании архива и видео.'
                    : 'Обязательно впиши имя и фамилию, чтобы создать открытку.'}
                </span>
              </label>

              <div className="pt-1 space-y-2">
                <button
                  type="submit"
                  data-testid="create-project-submit"
                  disabled={!hasAuthorName}
                  className="gl-btn-primary w-full !min-h-[56px] text-base sm:text-lg"
                >
                  <span>Начать создавать открытку</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
                {!hasAuthorName && (
                  <p className="text-center text-xs text-amber-200/90">
                    Чтобы кнопка стала активной, сначала впиши имя и фамилию.
                  </p>
                )}
              </div>
            </form>
          </section>
        ) : (
          /* Adult Mode Clean Single-Flow Hero + Creator Card */
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-start">
            <div className="lg:col-span-5 space-y-4 lg:pt-2">
              <p className="text-xs sm:text-sm font-semibold text-amber-200/90">
                Полная студия · 13+ лет
              </p>
              <h1 className="gl-title-display font-display text-3xl sm:text-4xl lg:text-[2.5rem] font-extrabold leading-[1.15] tracking-[-0.025em] [text-wrap:balance] text-white">
                Создай космическое созвездие с пожеланиями
              </h1>
              <p className="text-gl-text-secondary text-sm sm:text-base leading-relaxed">
                Выбери повод и форму созвездия — внутри уже готовы идеи тёплых слов
                для каждой звезды. Останется украсить открытку и скачать подарок.
              </p>
              <p className="text-xs text-gl-text-muted leading-relaxed pt-1">
                Все проекты и загруженные картинки автоматически сохраняются в этом браузере.
              </p>
            </div>

            {/* Single Unified Creator Card */}
            <form
              onSubmit={handleCreate}
              className="lg:col-span-7 gl-card p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="gl-title-display font-display text-xl font-bold text-gl-text">
                  Новый подарок
                </h2>
                <span className="text-xs text-gl-text-muted">
                  Всё можно поменять в редакторе
                </span>
              </div>

              {/* Occasion */}
              <div className="space-y-2">
                <span className="gl-label block">Повод</span>
                <div className="flex flex-wrap gap-2">
                  {OCCASION_PRESETS.map((preset) => {
                    const active = preset.id === selectedOccasion;
                    const pal = COSMIC_PALETTES[preset.defaultPalette];
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-selected={active}
                        onClick={() => handleSelectOccasion(preset.id)}
                        className="gl-choice inline-flex items-center gap-2 px-3.5 py-2 !min-h-[40px] text-sm font-semibold"
                      >
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                          style={{ background: pal.nebulaPrimary }}
                        />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Single Recipient & Optional Title */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1.5">
                  <span className="gl-label block">Для кого подарок</span>
                  <input
                    type="text"
                    maxLength={40}
                    value={recipientInput}
                    onChange={(e) => setRecipientInput(e.target.value)}
                    placeholder={`Например: ${activePreset.defaultRecipient}`}
                    className="gl-input"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="gl-label block">Название подарка</span>
                  <input
                    type="text"
                    maxLength={50}
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder={activePreset.defaultTitle}
                    className="gl-input"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="gl-label block">
                  Имя и фамилия автора <span className="text-amber-300">*</span>{' '}
                  <span className="font-normal text-gl-text-muted">
                    (обязательно — добавится в имя файла архива и видео)
                  </span>
                </span>
                <input
                  type="text"
                  data-testid="start-author-name-input"
                  required
                  maxLength={60}
                  value={authorName}
                  onChange={(e) => onAuthorNameChange(e.target.value)}
                  placeholder="Например: Иван Петров"
                  className="gl-input"
                />
              </label>

              {/* Constellation Shapes */}
              <div className="space-y-2">
                <span className="gl-label block">Форма созвездия</span>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {START_SHAPE_TEMPLATES.map((tpl, idx) => {
                    const active = tpl.id === selectedShapeTemplateId;
                    const pal = COSMIC_PALETTES[tpl.paletteId];
                    const isLastMobileFull = idx === START_SHAPE_TEMPLATES.length - 1;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        data-testid={`start-shape-${tpl.id}`}
                        data-selected={active}
                        title={tpl.hint}
                        onClick={() => {
                          setSelectedShapeTemplateId(tpl.id);
                          setShapeManuallyPicked(true);
                        }}
                        className={`gl-choice px-2 py-2.5 flex flex-col items-center justify-center gap-2 text-center ${
                          isLastMobileFull ? 'col-span-2 sm:col-span-1' : ''
                        }`}
                      >
                        <div
                          className="w-12 h-9 rounded-lg border border-white/15 flex items-center justify-center shrink-0"
                          style={{ background: pal.cssGradient }}
                        >
                          <CompositionPresetPreview
                            preset={tpl.composition}
                            variant={tpl.holidayVariant}
                            color={tpl.accentHex}
                            className="w-9 h-7"
                          />
                        </div>
                        <span className="text-xs font-semibold text-white leading-tight">
                          {tpl.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                {!hasAuthorName ? (
                  <span className="text-xs text-amber-200/90">
                    Чтобы создать открытку, сначала впиши имя и фамилию.
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  data-testid="create-project-submit"
                  disabled={!hasAuthorName}
                  className="gl-btn-primary px-7"
                >
                  <Plus className="w-4 h-4" />
                  Создать подарок
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Saved Projects List */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="gl-title-display font-display text-xl sm:text-2xl font-bold text-white">
              Мои сохранённые проекты
            </h2>
            <span className="text-sm text-gl-text-muted tabular-nums">
              {projects.length === 0 ? 'Пока нет проектов' : `Всего: ${projects.length}`}
            </span>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-white/10 bg-gl-card/55 p-6 text-center text-base text-gl-text-secondary">
              Загружаем созвездия из памяти устройства...
            </div>
          ) : projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-gl-card/45 px-5 py-4 flex flex-col sm:flex-row items-center justify-center gap-3 text-center sm:text-left">
              <Sparkles className="w-5 h-5 text-violet-300 shrink-0" />
              <div className="space-y-0.5">
                <p className="text-base text-slate-100 font-medium">
                  Здесь появятся ваши созвездия
                </p>
                <p className="text-sm sm:text-base text-gl-text-secondary">
                  Создайте первый проект выше — все изменения будут сохраняться автоматически.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.map((proj) => {
                const pal = COSMIC_PALETTES[proj.paletteId];
                const completedCount = proj.stars.filter(isStarComplete).length;
                return (
                  <article
                    key={proj.id}
                    className="gl-card gl-card-interactive overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      <div
                        className="h-24 p-4 flex flex-col justify-between relative"
                        style={{ background: pal.cssGradient }}
                      >
                        <div className="text-xs text-white/80 font-medium truncate">
                          {proj.occasionLabel} · {formatRecipientPhrase(proj.recipientName) || 'Подарок'}
                        </div>
                        <h3 className="font-display text-base font-bold text-white truncate drop-shadow">
                          {proj.title}
                        </h3>
                      </div>

                      <div className="p-4 flex items-center justify-between text-xs sm:text-sm text-gl-text-muted tabular-nums">
                        <span>
                          Звёзды: {completedCount}/{proj.stars.length} заполнено
                        </span>
                        <span>{formatDate(proj.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="px-4 pb-4 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj)}
                        className="gl-btn-primary flex-1 !min-h-[42px] px-3.5 text-sm"
                      >
                        <FolderOpen className="w-4 h-4" />
                        Редактировать
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewProject(proj)}
                        title="Открыть как получатель"
                        className="gl-btn-icon"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDuplicateProject(proj)}
                        title="Создать копию"
                        className="gl-btn-icon"
                      >
                        <Copy className="w-4 h-4" />
                      </button>

                      {confirmDeleteId === proj.id ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProject(proj.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[42px] rounded-[14px] bg-rose-600 hover:bg-rose-500 px-3 py-2 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                          >
                            Удалить?
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[42px] rounded-[14px] border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-2 text-xs font-medium text-gl-text-secondary cursor-pointer whitespace-nowrap"
                          >
                            Отмена
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(proj.id)}
                          title="Удалить проект"
                          className="gl-btn-icon hover:bg-rose-500/20 hover:border-rose-400/40 hover:text-rose-200"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
