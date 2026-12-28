import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Crown,
  Download,
  Heart,
  ImagePlus,
  Mail,
  Minus,
  Music,
  Orbit,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Snowflake,
  Sparkles,
  Star,
  TreePine,
  Undo2,
  Wand2,
} from 'lucide-react';
import {
  BuiltinIllustration,
  getOrderedBuiltinIllustrations,
} from '../assets/illustrations';
import {
  CompositionPresetPreview,
  StarShapePreview,
} from '../assets/shapePreviews';
import type { PreviewJumpTarget } from '../preview/previewProtocol';
import {
  CONSTELLATION_ANIMATIONS,
  COSMIC_PALETTES,
  EDITOR_SHAPE_TEMPLATES,
  ENVELOPE_COLOR_SWATCHES,
  ENVELOPE_SEAL_SYMBOLS,
  GLOW_COLORS,
  HOLIDAY_BACKDROPS,
  OCCASION_PRESETS,
  SEAL_COLOR_SWATCHES,
  applyCardThemeToProject,
  applyEditorShapeTemplate,
  computeNextStarSpawnPosition,
  findTreeCrownStarId,
  formatRecipientPhrase,
  getCardThemesForOccasion,
  getMusicTracksForOccasion,
  layoutStarsOnTreeSpiral,
  resolveConstellationAnimation,
  resolveEnvelopeSealSymbol,
  resolveEnvelopeSettings,
  resolveHolidayBackdrop,
  resolveMusicTrackName,
  resolveStarGlowHex,
} from '../scene/paletteConfig';
import {
  ORDERED_SHAPE_IDS,
  SHAPE_DISPLAY_META,
  getDefaultIllustrationForShape,
  getShapeDefaultMessage,
  getShapeNameSuggestions,
  getStarMessageSuggestions,
  pickUnusedShapeName,
} from '../scene/starSuggestions';
import { saveImageBlob } from '../services/database';
import { processUploadedImage } from '../services/imageProcessor';
import { resolveProjectMusicForPreview } from '../services/musicEngine';
import type {
  AgeMode,
  ConstellationProject,
  ConstellationStar,
  GlowColorId,
  MusicTrackId,
  OccasionId,
  StarShapeId,
} from '../types/project';
import { Constellation3D, type Constellation3DHandle } from './Constellation3D';
import { ExportModal } from './ExportModal';
import { LivePreviewStage } from './LivePreviewStage';
import { StarIllustrationView } from './StarIllustrationView';

interface KidWizardEditorProps {
  project: ConstellationProject;
  authorName?: string;
  saveState: 'saved' | 'saving';
  onUpdateProject: (updater: (prev: ConstellationProject) => ConstellationProject) => void;
  onBackToProjects: () => void;
  onSwitchAgeMode: (mode: AgeMode) => void;
}

export type KidWizardStepId =
  | 'occasion'
  | 'shape'
  | 'sky'
  | 'star_count'
  | 'stars'
  | 'envelope'
  | 'card_theme'
  | 'final_music'
  | 'finale';

type StarSubStepId = 'look' | 'wish' | 'picture';
type StageViewMode = 'phone' | '3d';
type PhonePhaseTarget = 'sealed' | 'starStory' | 'constellation';

interface KidWizardStepMeta {
  id: KidWizardStepId;
  num: number;
  shortLabel: string;
  heading: string;
  explanation: string;
  timeHint: string;
  defaultView: StageViewMode;
  phonePhase?: PhonePhaseTarget;
}

const STAR_SUB_STEPS: Array<{
  id: StarSubStepId;
  num: number;
  label: string;
  heading: (k: number, n: number) => string;
  explanation: string;
  view: StageViewMode;
  phonePhase?: PhonePhaseTarget;
}> = [
  {
    id: 'look',
    num: 1,
    label: 'Вид',
    heading: (k, n) => `Звезда ${k} из ${n}: фигурка и цвет`,
    explanation: 'Выбери 3D-фигурку и цвет свечения — изменения сразу видны на небе слева.',
    view: '3d',
  },
  {
    id: 'wish',
    num: 2,
    label: 'Пожелание',
    heading: (k, n) => `Звезда ${k} из ${n}: пожелание`,
    explanation: 'Напиши добрые слова или нажми на идею — текст сразу обновится на телефоне слева.',
    view: 'phone',
    phonePhase: 'starStory',
  },
  {
    id: 'picture',
    num: 3,
    label: 'Картинка',
    heading: (k, n) => `Звезда ${k} из ${n}: картинка`,
    explanation: 'Выбери готовый рисунок или загрузи своё фото — оно появится на открытке слева.',
    view: 'phone',
    phonePhase: 'starStory',
  },
];

const KID_WIZARD_STEPS: KidWizardStepMeta[] = [
  {
    id: 'occasion',
    num: 1,
    shortLabel: 'Повод',
    heading: 'Для кого и какой праздник?',
    explanation: 'Выбери повод и напиши имя — изменения сразу появятся на конверте слева.',
    timeHint: '3–4 мин',
    defaultView: 'phone',
    phonePhase: 'sealed',
  },
  {
    id: 'shape',
    num: 2,
    shortLabel: 'Форма',
    heading: 'Выбери фигуру созвездия',
    explanation: 'Нажми на любую фигуру — звёзды сами выстроятся на 3D-небе слева.',
    timeHint: '2–3 мин',
    defaultView: '3d',
  },
  {
    id: 'sky',
    num: 3,
    shortLabel: 'Небо и движение',
    heading: 'Выбери небо и движение звёзд',
    explanation: 'Подбери фон и живое движение. Цвет каждой звезды ты настроишь внутри шага «Звёзды».',
    timeHint: '3 мин',
    defaultView: '3d',
  },
  {
    id: 'star_count',
    num: 4,
    shortLabel: 'Сколько звёзд',
    heading: 'Сколько звёзд будет в подарке?',
    explanation: 'Выбери от 5 до 10 звёзд — созвездие слева сразу перестроится. Затем заполним каждую по очереди.',
    timeHint: '1 мин',
    defaultView: '3d',
  },
  {
    id: 'stars',
    num: 5,
    shortLabel: 'Звёзды',
    heading: 'Украшаем каждую звезду',
    explanation: 'Пройдём по порядку: вид, пожелание и картинка для каждой звезды.',
    timeHint: '12–18 мин',
    defaultView: '3d',
  },
  {
    id: 'envelope',
    num: 6,
    shortLabel: 'Конверт',
    heading: 'Раскрась конверт и печать',
    explanation: 'Слева виден настоящий конверт на телефоне — нажимай на цвета и смотри сразу.',
    timeHint: '3 мин',
    defaultView: 'phone',
    phonePhase: 'sealed',
  },
  {
    id: 'card_theme',
    num: 7,
    shortLabel: 'Стиль открыток',
    heading: 'Выбери оформление открыток',
    explanation: 'Нажми на стиль — фон, рамка и шрифт сразу поменяются на телефоне слева.',
    timeHint: '2 мин',
    defaultView: 'phone',
    phonePhase: 'starStory',
  },
  {
    id: 'final_music',
    num: 8,
    shortLabel: 'Письмо и музыка',
    heading: 'Финальное письмо и мелодия',
    explanation: 'Напиши последние слова, подпишись и выбери музыку для подарка.',
    timeHint: '4 мин',
    defaultView: 'phone',
    phonePhase: 'constellation',
  },
  {
    id: 'finale',
    num: 9,
    shortLabel: 'Готово!',
    heading: 'Подарок готов! Проверь и скачай',
    explanation: 'Открой конверт на телефоне слева, чтобы всё проверить, и скачай файл.',
    timeHint: '3 мин',
    defaultView: 'phone',
    phonePhase: 'sealed',
  },
];

const KID_MIN_STARS = 5;
const KID_MAX_STARS = 10;

const KID_QUICK_RECIPIENTS = [
  'мамы',
  'папы',
  'бабушки',
  'дедушки',
  'лучшего друга',
  'подруги',
  'учителя',
  'всей семьи',
];

const KID_STAR_STORY_PROMPTS: Array<{ topic: string; prompt: string }> = [
  { topic: 'Воспоминание', prompt: 'Вспомни классный день или прогулку вместе.' },
  { topic: 'Комплимент', prompt: 'Напиши, что у этого человека получается лучше всего.' },
  { topic: 'Спасибо', prompt: 'Поблагодари за заботу, помощь или добрый совет.' },
  { topic: 'Добрая мечта', prompt: 'Какое светлое желание ты хочешь подарить?' },
  { topic: 'Улыбка', prompt: 'Пожелай чего-то весёлого, чтобы сразу улыбнулись!' },
  { topic: 'Общее дело', prompt: 'Вспомни любимую игру, книгу или вкусняшку вместе.' },
  { topic: 'Сюрприз', prompt: 'Придумай маленькое пожелание-сюрприз.' },
  { topic: 'Уют', prompt: 'Пожелай спокойных вечеров и хорошего настроения.' },
  { topic: 'Смелость', prompt: 'Пожелай смелых идей и радостных открытий.' },
  { topic: 'Напутствие', prompt: 'Напиши тёплые слова, которые приятно перечитать.' },
];

const KID_FINAL_IDEAS_BY_OCCASION: Record<OccasionId, string[]> = {
  new_year: [
    'Пусть в новом году сбудется каждое желание, а рядом будут тепло и чудеса!',
    'С Новым годом! Желаю подарков, весёлых каникул и радостных улыбок!',
    'Пусть каждый день нового года приносит маленькое чудо и настроение!',
  ],
  mothers_day: [
    'Мама, ты — самое яркое солнце в моей вселенной! Спасибо за твою любовь.',
    'Спасибо за добрые объятия и поддержку. Очень сильно тебя люблю!',
    'Пусть у тебя всегда будет повод улыбаться и отдыхать каждый день!',
  ],
  birthday: [
    'С днём рождения! Сияй ярко, верь в мечты и открывай новые галактики!',
    'С праздником! Желаю приключений, верных друзей и исполнения желаний!',
    'Пусть этот год будет полон смеха, сюрпризов и классных побед!',
  ],
  teachers_day: [
    'Спасибо за знания, терпение и веру в нас! Вы зажигаете настоящие звёзды.',
    'С Днём учителя! Желаем вдохновения, радости и дружных учеников!',
    'Благодарим за интересные уроки, доброту и мудрые советы!',
  ],
  custom: [
    'Это маленькое созвездие создано для тебя — помни, как ярко ты светишь!',
    'Спасибо за тепло, дружбу и яркие моменты вместе. Пусть всё радует!',
    'Пусть добрые мечты сбываются легко и приносят настоящее счастье!',
  ],
};

function renderSealSymbolIcon(symbolId: string) {
  switch (symbolId) {
    case 'snowflake':
      return <Snowflake className="w-4 h-4 shrink-0" />;
    case 'tree':
      return <TreePine className="w-4 h-4 shrink-0" />;
    case 'heart':
      return <Heart className="w-4 h-4 shrink-0" />;
    case 'sparkle':
      return <Sparkles className="w-4 h-4 shrink-0" />;
    case 'crown':
      return <Crown className="w-4 h-4 shrink-0" />;
    case 'star':
    default:
      return <Star className="w-4 h-4 shrink-0" />;
  }
}

export function ensureExportSafeProject(
  project: ConstellationProject,
): ConstellationProject {
  const preset =
    OCCASION_PRESETS.find((p) => p.id === project.occasion) ?? OCCASION_PRESETS[0];
  const safeTitle = project.title.trim() || preset.defaultTitle;
  const safeRecipient = project.recipientName.trim() || preset.defaultRecipient;
  const safeFinal = project.finalMessage.trim() || preset.defaultFinalMessage;
  const safeStars = project.stars.map((star, idx) => {
    const fallbackTitle =
      preset.starterStars[idx]?.title || `Звезда ${idx + 1}`;
    const fallbackMessage =
      preset.starterStars[idx]?.message ||
      getShapeDefaultMessage(star.shape, project.occasion, safeRecipient);
    return {
      ...star,
      title: star.title.trim() || fallbackTitle,
      message: star.message.trim() || fallbackMessage,
      isDraft: false,
    };
  });

  return {
    ...project,
    title: safeTitle,
    recipientName: safeRecipient,
    finalMessage: safeFinal,
    stars: safeStars,
  };
}

function KidTaskBlock({
  num,
  title,
  hint,
  action,
  children,
}: {
  num: number;
  title: string;
  hint: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold text-white leading-snug">
            {num}. {title}
          </h3>
          <p className="text-[13px] text-gl-text-secondary leading-snug mt-0.5">
            {hint}
          </p>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export function KidWizardEditor({
  project,
  authorName,
  saveState,
  onUpdateProject,
  onBackToProjects,
  onSwitchAgeMode,
}: KidWizardEditorProps) {
  const sceneRef = useRef<Constellation3DHandle | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const jumpNonceRef = useRef(1);

  const undoStackRef = useRef<ConstellationProject[]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const lastMutationAtRef = useRef(0);
  const isUndoingRef = useRef(false);
  const projectRef = useRef(project);
  projectRef.current = project;

  const [activeStep, setActiveStep] = useState<KidWizardStepId>('occasion');
  const [visitedSteps, setVisitedSteps] = useState<Set<KidWizardStepId>>(
    () => new Set<KidWizardStepId>(['occasion']),
  );
  const [stageView, setStageView] = useState<StageViewMode>('phone');
  const [phoneJump, setPhoneJump] = useState<PreviewJumpTarget>({
    nonce: 1,
    phase: 'sealed',
    starIndex: 0,
  });
  const [previewSessionKey, setPreviewSessionKey] = useState(1);

  const [selectedStarId, setSelectedStarId] = useState<string>(
    project.stars[0]?.id ?? '',
  );
  const [activeStarSubStep, setActiveStarSubStep] = useState<StarSubStepId>('look');
  const [completedStarIds, setCompletedStarIds] = useState<Set<string>>(() => new Set());
  const [mobilePane, setMobilePane] = useState<'panel' | 'scene'>('panel');
  const [showExport, setShowExport] = useState(false);

  const [skyTab, setSkyTab] = useState<'holiday' | 'cosmic'>(
    project.occasion === 'new_year' ? 'holiday' : 'cosmic',
  );
  const [titlePage, setTitlePage] = useState(0);
  const [wishPage, setWishPage] = useState(0);
  const [finalIdeaPage, setFinalIdeaPage] = useState(0);

  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [starLimitNote, setStarLimitNote] = useState<string | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<MusicTrackId | null>(null);
  const [audioLoadingId, setAudioLoadingId] = useState<MusicTrackId | null>(null);

  useEffect(() => {
    undoStackRef.current = [];
    setUndoCount(0);
    lastMutationAtRef.current = 0;
  }, [project.id]);

  const stopAudioPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
    setPlayingTrackId(null);
    setAudioLoadingId(null);
  };

  useEffect(() => {
    return () => {
      stopAudioPreview();
    };
  }, []);

  useEffect(() => {
    if (activeStep !== 'final_music') {
      stopAudioPreview();
    }
  }, [activeStep]);

  const activeStarIndex = Math.max(
    0,
    project.stars.findIndex((s) => s.id === selectedStarId),
  );
  const activeStar = project.stars[activeStarIndex] ?? project.stars[0];

  const triggerPhoneJump = (phase: PhonePhaseTarget, starIndex = activeStarIndex) => {
    jumpNonceRef.current += 1;
    setPhoneJump({
      nonce: jumpNonceRef.current,
      phase,
      starIndex: Math.max(0, Math.min(Math.max(0, project.stars.length - 1), starIndex)),
    });
  };

  const commitProjectUpdate = (
    updater: (prev: ConstellationProject) => ConstellationProject,
    immediate = false,
  ) => {
    const now = Date.now();
    if (!isUndoingRef.current && (immediate || now - lastMutationAtRef.current > 850)) {
      undoStackRef.current = [...undoStackRef.current.slice(-11), projectRef.current];
      setUndoCount(undoStackRef.current.length);
    }
    lastMutationAtRef.current = now;
    onUpdateProject(updater);
  };

  const handleUndo = () => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const previous = stack[stack.length - 1];
    undoStackRef.current = stack.slice(0, -1);
    setUndoCount(undoStackRef.current.length);
    isUndoingRef.current = true;
    onUpdateProject(() => previous);
    if (!previous.stars.some((s) => s.id === selectedStarId) && previous.stars[0]) {
      setSelectedStarId(previous.stars[0].id);
    }
    window.setTimeout(() => {
      isUndoingRef.current = false;
    }, 0);
  };

  const activeStepIndex = KID_WIZARD_STEPS.findIndex((s) => s.id === activeStep);
  const currentStepMeta = KID_WIZARD_STEPS[activeStepIndex] ?? KID_WIZARD_STEPS[0];
  const prevStep =
    activeStepIndex > 0 ? KID_WIZARD_STEPS[activeStepIndex - 1] : null;
  const nextStep =
    activeStepIndex >= 0 && activeStepIndex < KID_WIZARD_STEPS.length - 1
      ? KID_WIZARD_STEPS[activeStepIndex + 1]
      : null;

  const activeSubStepMeta =
    STAR_SUB_STEPS.find((s) => s.id === activeStarSubStep) ?? STAR_SUB_STEPS[0];

  const syncStageForStarSubStep = (subStep: StarSubStepId, starIdx: number) => {
    const subMeta = STAR_SUB_STEPS.find((s) => s.id === subStep) ?? STAR_SUB_STEPS[0];
    setStageView(subMeta.view);
    if (subMeta.phonePhase) {
      triggerPhoneJump(subMeta.phonePhase, starIdx);
    }
  };

  const goToStar = (starIndex: number, subStep: StarSubStepId = 'look') => {
    const safeIdx = Math.max(0, Math.min(Math.max(0, project.stars.length - 1), starIndex));
    const targetStar = project.stars[safeIdx];
    setActiveStep('stars');
    setVisitedSteps((prev) => {
      const next = new Set(prev);
      next.add('stars');
      return next;
    });
    if (targetStar) {
      setSelectedStarId(targetStar.id);
    }
    setActiveStarSubStep(subStep);
    setPhotoError(null);
    setStarLimitNote(null);
    setTitlePage(0);
    setWishPage(0);
    syncStageForStarSubStep(subStep, safeIdx);
  };

  const changeStarSubStep = (subStep: StarSubStepId) => {
    setActiveStarSubStep(subStep);
    setPhotoError(null);
    syncStageForStarSubStep(subStep, activeStarIndex);
  };

  const goToStep = (
    stepId: KidWizardStepId,
    starIndexOverride?: number,
    subStepOverride?: StarSubStepId,
  ) => {
    if (stepId === 'stars') {
      goToStar(starIndexOverride ?? activeStarIndex, subStepOverride ?? activeStarSubStep);
      return;
    }
    const meta = KID_WIZARD_STEPS.find((s) => s.id === stepId) ?? KID_WIZARD_STEPS[0];
    setActiveStep(stepId);
    setVisitedSteps((prev) => {
      const next = new Set(prev);
      next.add(stepId);
      return next;
    });
    setStarLimitNote(null);
    setStageView(meta.defaultView);
    if (meta.phonePhase) {
      triggerPhoneJump(meta.phonePhase, starIndexOverride ?? activeStarIndex);
    }
    if (stepId === 'sky') {
      setSkyTab(project.occasion === 'new_year' ? 'holiday' : 'cosmic');
    }
  };

  const selectStar = (starId: string) => {
    const nextIdx = Math.max(0, project.stars.findIndex((s) => s.id === starId));
    setSelectedStarId(starId);
    setPhotoError(null);
    setStarLimitNote(null);
    setTitlePage(0);
    setWishPage(0);
    if (
      stageView === 'phone' &&
      ((activeStep === 'stars' && activeStarSubStep !== 'look') || activeStep === 'card_theme')
    ) {
      triggerPhoneJump('starStory', nextIdx);
    }
  };

  const handleSelectStarOnScene = (starId: string) => {
    selectStar(starId);
    if (activeStep === 'stars') {
      setMobilePane('panel');
    }
  };

  const handleSelectOccasion = (occasionId: OccasionId) => {
    const nextPreset =
      OCCASION_PRESETS.find((p) => p.id === occasionId) ?? OCCASION_PRESETS[0];
    commitProjectUpdate((prev) => {
      const prevPreset = OCCASION_PRESETS.find((p) => p.id === prev.occasion);
      const isDefaultTitle =
        !prev.title.trim() ||
        OCCASION_PRESETS.some((p) => p.defaultTitle === prev.title.trim());
      const isDefaultFinal =
        !prev.finalMessage.trim() ||
        OCCASION_PRESETS.some((p) => p.defaultFinalMessage === prev.finalMessage.trim());
      const isDefaultRecipient =
        !prev.recipientName.trim() ||
        prev.recipientName.trim() === prevPreset?.defaultRecipient;

      const nextCardTheme =
        occasionId === 'new_year'
          ? 'ny_gold'
          : prev.cardTheme && prev.cardTheme.startsWith('ny_')
            ? 'cosmic_card'
            : prev.cardTheme;

      return {
        ...prev,
        occasion: occasionId,
        occasionLabel: nextPreset.label,
        title: isDefaultTitle ? nextPreset.defaultTitle : prev.title,
        recipientName: isDefaultRecipient ? nextPreset.defaultRecipient : prev.recipientName,
        finalMessage: isDefaultFinal ? nextPreset.defaultFinalMessage : prev.finalMessage,
        holidayBackdrop: occasionId === 'new_year' ? (prev.holidayBackdrop ?? 'bokeh') : undefined,
        cardTheme: nextCardTheme,
      };
    }, true);
    setSkyTab(occasionId === 'new_year' ? 'holiday' : 'cosmic');
    setFinalIdeaPage(0);
  };

  const handleApplyShapeTemplate = (templateId: string) => {
    commitProjectUpdate((prev) => {
      const patch = applyEditorShapeTemplate(prev, templateId, true);
      const tpl = EDITOR_SHAPE_TEMPLATES.find((t) => t.id === templateId);
      return {
        ...prev,
        ...patch,
        ...(tpl ? { paletteId: tpl.paletteId, globalGlowColor: tpl.globalGlowColor } : {}),
      };
    }, true);
    window.setTimeout(() => {
      sceneRef.current?.playShapeReveal();
    }, 80);
  };

  const handleUpdateActiveStar = (patch: Partial<ConstellationStar>) => {
    if (!activeStar) return;
    commitProjectUpdate((prev) => ({
      ...prev,
      stars: prev.stars.map((s) =>
        s.id === activeStar.id ? { ...s, ...patch, isDraft: false } : s,
      ),
    }));
  };

  const handleAddKidStar = () => {
    if (project.stars.length >= KID_MAX_STARS) {
      setStarLimitNote(`Максимум ${KID_MAX_STARS} звёзд — так открытка остаётся аккуратной и её легко доделать.`);
      return;
    }
    setStarLimitNote(null);
    const idx = project.stars.length;
    const isHoliday =
      project.occasion === 'new_year' ||
      project.composition === 'tree' ||
      project.composition === 'snowflake';
    const position = computeNextStarSpawnPosition(project.stars, idx);
    const candidateShapes: StarShapeId[] = isHoliday
      ? ['snowflake', 'ornament', 'gift', 'bell', 'lantern', 'candy', 'spark']
      : ['star', 'heart', 'flower', 'moon', 'comet', 'planet', 'spark'];

    const usageCounts = new Map<StarShapeId, number>();
    for (const s of project.stars) {
      usageCounts.set(s.shape, (usageCounts.get(s.shape) ?? 0) + 1);
    }
    const nextShape = candidateShapes.reduce((best, cand) =>
      (usageCounts.get(cand) ?? 0) < (usageCounts.get(best) ?? 0) ? cand : best,
    );

    const occupiedTitles = project.stars.map((s) => s.title);
    const nextTitle = pickUnusedShapeName(
      nextShape,
      project.occasion,
      project.recipientName,
      occupiedTitles,
    );
    const nextMessage = getShapeDefaultMessage(
      nextShape,
      project.occasion,
      project.recipientName,
    );
    const nextIllustrationId = getDefaultIllustrationForShape(
      nextShape,
      project.occasion,
    );

    const newStar: ConstellationStar = {
      id: `star_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      order: idx,
      title: nextTitle,
      message: nextMessage,
      illustration: { type: 'builtin', id: nextIllustrationId },
      shape: nextShape,
      glowColor: 'inherit',
      position,
      isDraft: false,
    };

    commitProjectUpdate((prev) => {
      if (prev.composition === 'tree') {
        const crownId = findTreeCrownStarId(prev.stars) ?? undefined;
        const nextStars = layoutStarsOnTreeSpiral([...prev.stars, newStar], crownId);
        return { ...prev, stars: nextStars };
      }
      return { ...prev, stars: [...prev.stars, newStar] };
    }, true);

    setStageView('3d');
  };

  const handleDecreaseStarCount = () => {
    if (project.stars.length <= KID_MIN_STARS) {
      setStarLimitNote(`Минимум ${KID_MIN_STARS} звёзд — чтобы созвездие получилось красивым.`);
      return;
    }
    setStarLimitNote(null);
    const lastStar = project.stars[project.stars.length - 1];
    if (!lastStar) return;
    const remaining = project.stars.slice(0, -1);
    const fallbackStar = remaining[remaining.length - 1] ?? remaining[0];

    commitProjectUpdate((prev) => {
      const filtered = prev.stars
        .slice(0, -1)
        .map((s, idx) => ({ ...s, order: idx }));
      const nextConnections = prev.connections.filter(
        (c) => c.from !== lastStar.id && c.to !== lastStar.id,
      );
      const nextStars =
        prev.composition === 'tree'
          ? layoutStarsOnTreeSpiral(filtered, findTreeCrownStarId(filtered) ?? undefined)
          : filtered;
      return { ...prev, stars: nextStars, connections: nextConnections };
    }, true);

    setCompletedStarIds((prev) => {
      if (!prev.has(lastStar.id)) return prev;
      const next = new Set(prev);
      next.delete(lastStar.id);
      return next;
    });

    if (selectedStarId === lastStar.id && fallbackStar) {
      setSelectedStarId(fallbackStar.id);
    }
    setStageView('3d');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeStar) return;

    setPhotoError(null);
    setPhotoUploading(true);
    try {
      const processed = await processUploadedImage(file);
      const imageId = `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      await saveImageBlob(imageId, project.id, processed.blob);
      handleUpdateActiveStar({
        illustration: { type: 'custom', id: imageId },
        imageSettings: undefined,
      });
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Не удалось загрузить картинку.',
      );
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleToggleMusicAudition = async (trackId: MusicTrackId) => {
    if (trackId === 'none') {
      stopAudioPreview();
      return;
    }
    if (playingTrackId === trackId) {
      stopAudioPreview();
      return;
    }

    stopAudioPreview();
    setAudioLoadingId(trackId);
    try {
      const resolved = await resolveProjectMusicForPreview({
        musicTrackId: trackId,
        customMusicId: project.customMusicId,
        customMusicName: project.customMusicName,
      });
      if (!resolved) {
        setAudioLoadingId(null);
        return;
      }
      if (resolved.revokeOnDispose) {
        audioObjectUrlRef.current = resolved.url;
      }
      const audio = new Audio(resolved.url);
      audio.loop = true;
      audio.volume = 0.55;
      audioRef.current = audio;
      await audio.play();
      setPlayingTrackId(trackId);
    } catch {
      stopAudioPreview();
    } finally {
      setAudioLoadingId(null);
    }
  };

  const handleSwitchStageView = (mode: StageViewMode) => {
    setStageView(mode);
    if (mode === 'phone') {
      const phase =
        activeStep === 'stars'
          ? 'starStory'
          : (currentStepMeta.phonePhase ?? 'sealed');
      triggerPhoneJump(phase, activeStarIndex);
    }
  };

  const handleReplayFromStart = () => {
    setStageView('phone');
    triggerPhoneJump('sealed', 0);
    setPreviewSessionKey((k) => k + 1);
  };

  const exportSafeProject = useMemo(
    () => ensureExportSafeProject(project),
    [project],
  );

  const activePreset =
    OCCASION_PRESETS.find((p) => p.id === project.occasion) ?? OCCASION_PRESETS[0];
  const resolvedBackdrop = resolveHolidayBackdrop(project);
  const resolvedAnimation = resolveConstellationAnimation(project);
  const envelopeSettings = resolveEnvelopeSettings(project);
  const cardThemes = getCardThemesForOccasion(project.occasion);
  const orderedIllustrations = useMemo(
    () => getOrderedBuiltinIllustrations(project.occasion),
    [project.occasion],
  );

  const storyPrompt =
    KID_STAR_STORY_PROMPTS[activeStarIndex % KID_STAR_STORY_PROMPTS.length];

  const allTitleSuggestions = activeStar
    ? getShapeNameSuggestions(
        activeStar.shape,
        project.occasion,
        project.recipientName,
      )
    : [];
  const visibleTitleSuggestions = allTitleSuggestions.slice(
    (titlePage % Math.max(1, Math.ceil(allTitleSuggestions.length / 3))) * 3,
    (titlePage % Math.max(1, Math.ceil(allTitleSuggestions.length / 3))) * 3 + 3,
  );

  const allMessageSuggestions = activeStar
    ? getStarMessageSuggestions(
        project.occasion,
        project.recipientName,
        activeStar.shape,
      )
    : [];
  const wishTotalPages = Math.max(1, Math.ceil(allMessageSuggestions.length / 2));
  const safeWishPage = wishPage % wishTotalPages;
  const visibleMessageSuggestions = allMessageSuggestions.slice(
    safeWishPage * 2,
    safeWishPage * 2 + 2,
  );

  const finalIdeas =
    KID_FINAL_IDEAS_BY_OCCASION[project.occasion] ??
    KID_FINAL_IDEAS_BY_OCCASION.custom;
  const visibleFinalIdea = finalIdeas[finalIdeaPage % finalIdeas.length];

  const occasionTitleIdeas = [
    activePreset.defaultTitle,
    project.recipientName.trim()
      ? `Созвездие ${formatRecipientPhrase(project.recipientName).toLowerCase()}`
      : 'Моё волшебное созвездие',
    'Звёздный подарок от души',
  ];

  const envelopeColor = envelopeSettings.envelopeColor ?? ENVELOPE_COLOR_SWATCHES[0].hex;
  const sealColor = envelopeSettings.sealColor ?? SEAL_COLOR_SWATCHES[0].hex;
  const sealSymbol = resolveEnvelopeSealSymbol(envelopeSettings.sealSymbol);

  const phoneStageCaption = (() => {
    if (stageView === '3d') {
      if (activeStep === 'stars') {
        return `3D-созвездие · Звезда ${activeStarIndex + 1} из ${project.stars.length}`;
      }
      if (activeStep === 'star_count') {
        return `3D-созвездие · ${project.stars.length} звёзд`;
      }
      return '3D-созвездие';
    }
    if (phoneJump.phase === 'sealed') return 'Телефон · Конверт';
    if (phoneJump.phase === 'constellation') return 'Телефон · Финальное письмо';
    return `Телефон · Открытка звезды ${activeStarIndex + 1}`;
  })();

  const renderGuidedStarStrip = () => (
    <div
      data-testid="kid-guided-star-strip"
      className="pb-3 mb-3 border-b border-white/10 space-y-2.5"
    >
      {/* Clickable star numbers row */}
      <div className="flex flex-wrap items-center gap-1.5">
        {project.stars.map((star, idx) => {
          const isCurrent = star.id === activeStar?.id;
          const isDone = completedStarIds.has(star.id);
          const glow = GLOW_COLORS[resolveStarGlowHex(star, project.globalGlowColor)];
          return (
            <button
              key={star.id}
              type="button"
              data-testid={`kid-star-pill-${idx}`}
              data-selected={isCurrent}
              aria-current={isCurrent ? 'true' : undefined}
              onClick={() => selectStar(star.id)}
              title={`Звезда ${idx + 1}${star.title.trim() ? `: ${star.title.trim()}` : ''}`}
              className={`min-h-[38px] min-w-[38px] px-2.5 rounded-xl border inline-flex items-center justify-center gap-1 text-xs font-bold tabular-nums transition-all cursor-pointer ${
                isCurrent
                  ? 'border-violet-300/80 bg-violet-500/25 text-white shadow-[0_0_12px_-4px_rgba(139,92,246,0.6)]'
                  : isDone
                    ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-100 hover:bg-emerald-500/20'
                    : 'border-white/12 bg-white/[0.04] text-gl-text-secondary hover:bg-white/[0.09] hover:text-white'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ background: glow.hex }}
              />
              <span>{idx + 1}</span>
              {isDone && !isCurrent && (
                <Check className="w-3 h-3 text-emerald-300 shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {/* 3 Sub-step segmented tabs */}
      <div
        role="tablist"
        aria-label="Этапы настройки звезды"
        className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-gl-input border border-white/10"
      >
        {STAR_SUB_STEPS.map((sub) => {
          const isCurrent = activeStarSubStep === sub.id;
          return (
            <button
              key={sub.id}
              type="button"
              role="tab"
              data-testid={`kid-star-subtab-${sub.id}`}
              aria-selected={isCurrent}
              data-selected={isCurrent}
              onClick={() => changeStarSubStep(sub.id)}
              className="gl-tab !min-h-[38px] !px-2 text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <span className="tabular-nums opacity-75">{sub.num}.</span>
              <span>{sub.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      data-testid="kid-wizard-editor"
      data-palette={project.paletteId}
      className="gl-h-screen w-screen overflow-hidden bg-transparent text-gl-text flex flex-col"
    >
      {/* Compact Single-Row Top Header */}
      <header className="relative z-30 shrink-0 border-b gl-glass-header gl-safe-top">
        <div className="min-h-[52px] px-3 sm:px-4 py-1.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-3 gap-y-1.5">
          {/* Left: Back + Title */}
          <div className="order-1 flex items-center gap-2 min-w-0 shrink-0 max-w-[58%] lg:max-w-[230px]">
            <button
              type="button"
              onClick={onBackToProjects}
              title="К списку проектов"
              className="gl-btn-secondary !min-h-[36px] !px-2.5 !py-1 text-xs sm:text-sm whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Проекты</span>
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-sm font-bold text-white truncate">
                {project.title.trim() || activePreset.defaultTitle}
              </h1>
              <p className="text-[11px] text-gl-text-muted hidden 2xl:block">
                {saveState === 'saving' ? 'Сохраняем...' : 'Сохранено'}
              </p>
            </div>
          </div>

          {/* Center: 10 Compact Clickable Steps (Never Disabled) */}
          <nav
            data-testid="kid-wizard-stepper"
            aria-label="Шаги создания открытки"
            className="order-3 lg:order-2 w-full lg:w-auto lg:flex-1 lg:min-w-0 border-t border-white/[0.08] pt-1.5 pb-0.5 lg:border-t-0 lg:p-0 overflow-x-auto"
          >
            <div className="flex items-center justify-start md:justify-center gap-1 min-w-max mx-auto">
              {KID_WIZARD_STEPS.map((step) => {
                const isCurrent = activeStep === step.id;
                const wasVisited = visitedSteps.has(step.id) && !isCurrent;
                return (
                  <button
                    key={step.id}
                    type="button"
                    data-testid={`kid-step-tab-${step.id}`}
                    data-selected={isCurrent}
                    aria-current={isCurrent ? 'step' : undefined}
                    title={`${step.num}. ${step.shortLabel}`}
                    onClick={() => goToStep(step.id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                      isCurrent
                        ? 'border-violet-300/80 bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-[0_0_16px_-4px_rgba(139,92,246,0.7)]'
                        : wasVisited
                          ? 'border-emerald-400/30 bg-emerald-500/12 text-emerald-100 hover:bg-emerald-500/20'
                          : 'border-white/15 bg-white/[0.04] text-gl-text-secondary hover:bg-white/[0.1] hover:text-white'
                    }`}
                  >
                    <span>{step.num}</span>
                    {isCurrent && <span>{step.shortLabel}</span>}
                    {wasVisited && <Check className="w-3 h-3 text-emerald-300 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Right: Undo + Mode Switcher + Download */}
          <div className="order-2 lg:order-3 flex items-center gap-1.5 shrink-0">
            {undoCount > 0 && (
              <button
                type="button"
                data-testid="kid-undo-btn"
                onClick={handleUndo}
                title="Отменить последнее действие"
                className="gl-btn-secondary !min-h-[36px] !px-2.5 !py-1 text-xs whitespace-nowrap shrink-0"
              >
                <Undo2 className="w-4 h-4 shrink-0" />
                <span className="hidden xl:inline">Назад на шаг</span>
              </button>
            )}

            <button
              type="button"
              data-testid="switch-to-adult-mode"
              onClick={() => onSwitchAgeMode('adult')}
              title="Перейти во взрослую студию 13+"
              className="gl-btn-secondary !min-h-[36px] !px-2.5 !py-1 text-xs whitespace-nowrap shrink-0"
            >
              <Compass className="w-4 h-4 text-sky-300 shrink-0" />
              <span>13+</span>
            </button>

            <button
              type="button"
              data-testid="kid-header-download-btn"
              onClick={() => setShowExport(true)}
              className="gl-btn-primary !min-h-[36px] !px-3 !py-1 text-xs sm:text-sm whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Скачать</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace: Left Auto-Synced Phone/3D Preview + Right Zero-Scroll Step */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row relative overflow-hidden">
        {/* LEFT PANE */}
        <main
          data-testid="kid-visual-stage"
          className={`${
            mobilePane === 'scene' ? 'flex' : 'hidden'
          } md:flex flex-1 min-w-0 min-h-0 relative flex-col bg-transparent`}
        >
          {/* Compact Left Stage Toolbar */}
          <div className="shrink-0 border-b border-white/10 bg-black/25 backdrop-blur-md px-3 py-1.5 flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-semibold text-white truncate">
              {phoneStageCaption}
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              {activeStep === 'finale' && (
                <button
                  type="button"
                  onClick={handleReplayFromStart}
                  className="gl-btn-secondary !min-h-[32px] !px-2.5 !py-1 text-xs whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>С начала</span>
                </button>
              )}

              <div
                role="group"
                aria-label="Переключатель вида слева"
                className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-gl-input border border-white/10"
              >
                <button
                  type="button"
                  data-testid="kid-stage-view-phone"
                  data-selected={stageView === 'phone'}
                  onClick={() => handleSwitchStageView('phone')}
                  className="gl-tab !min-h-[30px] !px-2.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Smartphone className="w-3.5 h-3.5 shrink-0" />
                  <span>Телефон</span>
                </button>
                <button
                  type="button"
                  data-testid="kid-stage-view-3d"
                  data-selected={stageView === '3d'}
                  onClick={() => handleSwitchStageView('3d')}
                  className="gl-tab !min-h-[30px] !px-2.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Orbit className="w-3.5 h-3.5 shrink-0" />
                  <span>3D-звёзды</span>
                </button>
              </div>
            </div>
          </div>

          {stageView === 'phone' ? (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden px-2 py-1">
              <LivePreviewStage
                project={exportSafeProject}
                device="phone"
                editMode={false}
                jumpTo={phoneJump}
                sessionKey={previewSessionKey}
                frameTestId="kid-phone-preview-frame"
              />
              <div className="shrink-0 py-1 text-center text-xs text-gl-text-muted">
                {phoneJump.phase === 'sealed'
                  ? 'Так конверт выглядит на телефоне получателя — цвета и надписи меняются сразу'
                  : phoneJump.phase === 'constellation'
                    ? 'Финальное письмо на телефоне — текст и подпись обновляются сразу'
                    : `Живая открытка звезды ${activeStarIndex + 1} на телефоне`}
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 relative w-full h-full overflow-hidden">
              <Constellation3D
                ref={sceneRef}
                paletteId={project.paletteId}
                holidayBackdrop={resolvedBackdrop}
                occasion={project.occasion}
                globalGlowColor={project.globalGlowColor}
                stars={project.stars}
                connections={project.connections}
                selectedStarId={activeStar?.id ?? null}
                interactionMode="orbit"
                finaleActive={activeStep === 'shape'}
                constellationAnimation={resolvedAnimation}
                composition={project.composition ?? 'free'}
                lowPerformance={typeof window !== 'undefined' && window.innerWidth < 768}
                onSelectStar={handleSelectStarOnScene}
              />

              <div className="pointer-events-none absolute top-3 left-3 right-3 z-10 flex justify-center">
                <div className="gl-hud !rounded-2xl px-3.5 py-1.5 text-xs text-gl-text-secondary text-center">
                  Покрути созвездие мышкой или пальцем · Нажми на любую звезду
                </div>
              </div>

              <div className="pointer-events-auto gl-hud absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 !rounded-2xl p-1 max-w-[95%]">
                {activeStep === 'shape' && (
                  <button
                    type="button"
                    onClick={() => sceneRef.current?.playShapeReveal()}
                    className="gl-btn-primary !min-h-[36px] !px-3.5 text-xs whitespace-nowrap"
                  >
                    <Wand2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Магия появления</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => sceneRef.current?.resetCamera()}
                  className="gl-btn-secondary !bg-transparent !border-transparent hover:!bg-white/[0.08] !min-h-[36px] !px-3 text-xs whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Вернуть вид</span>
                </button>
              </div>
            </div>
          )}
        </main>

        {/* RIGHT PANE: Zero-Scroll Guided Step Panel (<= 3 tasks per step) */}
        <aside
          data-testid="kid-step-panel"
          className={`${
            mobilePane === 'panel' ? 'flex' : 'hidden'
          } md:flex w-full md:w-[460px] lg:w-[500px] xl:w-[540px] shrink-0 flex-col md:border-l gl-glass-panel min-h-0 flex-1 md:flex-none overflow-hidden`}
        >
          {/* Step Header Banner */}
          <div className="shrink-0 px-5 py-3.5 border-b border-white/10 bg-black/20 space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-amber-200/95 tabular-nums">
              <span>
                Шаг {currentStepMeta.num} из {KID_WIZARD_STEPS.length}
              </span>
              <span className="text-gl-text-muted font-medium">
                {activeStep === 'stars'
                  ? `Звезда ${activeStarIndex + 1} из ${project.stars.length} · Подшаг ${activeSubStepMeta.num} из 3`
                  : currentStepMeta.timeHint}
              </span>
            </div>
            <h2 className="gl-title-display font-display text-xl sm:text-[22px] font-bold text-white leading-tight [text-wrap:balance]">
              {activeStep === 'stars'
                ? activeSubStepMeta.heading(activeStarIndex + 1, project.stars.length)
                : currentStepMeta.heading}
            </h2>
            <p className="text-sm text-gl-text-secondary leading-snug">
              {activeStep === 'stars'
                ? activeSubStepMeta.explanation
                : currentStepMeta.explanation}
            </p>
          </div>

          {/* Step Body — Designed to fit cleanly without scrolling */}
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3.5 overscroll-contain">
            {/* STEP 1: OCCASION (3 tasks) */}
            {activeStep === 'occasion' && (
              <div data-testid="kid-step-occasion" className="space-y-4">
                <KidTaskBlock
                  num={1}
                  title="Какой сегодня праздник?"
                  hint="Нажми на кнопку с нужным праздником."
                >
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {OCCASION_PRESETS.map((preset) => {
                      const active = preset.id === project.occasion;
                      const pal = COSMIC_PALETTES[preset.defaultPalette];
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          data-selected={active}
                          onClick={() => handleSelectOccasion(preset.id)}
                          className="gl-choice flex items-center gap-2 px-3 py-2 min-h-[42px] text-sm font-semibold text-left"
                        >
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-white/35"
                            style={{ background: pal.nebulaPrimary }}
                          />
                          <span className="truncate">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </KidTaskBlock>

                <KidTaskBlock
                  num={2}
                  title="Для кого этот подарок?"
                  hint="Напиши имя или нажми на готовую кнопку — оно появится на конверте слева."
                >
                  <div className="space-y-2">
                    <input
                      type="text"
                      maxLength={40}
                      value={project.recipientName}
                      onChange={(e) =>
                        commitProjectUpdate((prev) => ({
                          ...prev,
                          recipientName: e.target.value,
                        }))
                      }
                      placeholder={`Например: ${activePreset.defaultRecipient}`}
                      className="gl-input !min-h-[44px] !text-sm sm:!text-[15px]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {KID_QUICK_RECIPIENTS.map((name) => (
                        <button
                          key={name}
                          type="button"
                          data-selected={project.recipientName.trim().toLowerCase() === name}
                          onClick={() =>
                            commitProjectUpdate(
                              (prev) => ({ ...prev, recipientName: name }),
                              true,
                            )
                          }
                          className="gl-choice px-2.5 py-1.5 !min-h-[34px] text-xs font-medium"
                        >
                          Для {name}
                        </button>
                      ))}
                    </div>
                  </div>
                </KidTaskBlock>

                <KidTaskBlock
                  num={3}
                  title="Как назовём открытку?"
                  hint="Придумай короткое название или нажми на готовый вариант ниже."
                >
                  <div className="space-y-2">
                    <input
                      type="text"
                      maxLength={50}
                      value={project.title}
                      onChange={(e) =>
                        commitProjectUpdate((prev) => ({
                          ...prev,
                          title: e.target.value,
                        }))
                      }
                      placeholder={activePreset.defaultTitle}
                      className="gl-input !min-h-[44px] !text-sm sm:!text-[15px]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {occasionTitleIdeas.map((idea) => (
                        <button
                          key={idea}
                          type="button"
                          data-selected={project.title.trim() === idea}
                          onClick={() =>
                            commitProjectUpdate(
                              (prev) => ({ ...prev, title: idea }),
                              true,
                            )
                          }
                          className="gl-choice px-2.5 py-1.5 !min-h-[34px] text-xs font-medium text-left"
                        >
                          {idea}
                        </button>
                      ))}
                    </div>
                  </div>
                </KidTaskBlock>
              </div>
            )}

            {/* STEP 2: SHAPE (2 tasks) */}
            {activeStep === 'shape' && (
              <div data-testid="kid-step-shape" className="space-y-5">
                <KidTaskBlock
                  num={1}
                  title="Выбери фигуру из звёзд"
                  hint="Нажми на карточку — звёзды слева сразу соберутся в эту форму."
                >
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {EDITOR_SHAPE_TEMPLATES.map((tpl) => {
                      const active =
                        project.composition === tpl.composition &&
                        (tpl.id !== 'gold_tree' || project.paletteId === 'galaxy');
                      const pal = COSMIC_PALETTES[tpl.paletteId];
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          data-testid={`kid-shape-${tpl.id}`}
                          data-selected={active}
                          onClick={() => handleApplyShapeTemplate(tpl.id)}
                          className="gl-choice p-3 flex flex-col items-center justify-center gap-2 text-center min-h-[112px]"
                        >
                          <div
                            className="w-14 h-11 rounded-xl border border-white/15 flex items-center justify-center shrink-0"
                            style={{ background: pal.cssGradient }}
                          >
                            <CompositionPresetPreview
                              preset={tpl.composition}
                              variant={tpl.holidayVariant}
                              color={tpl.accentHex}
                              className="w-10 h-8"
                            />
                          </div>
                          <div>
                            <div className="text-sm font-bold text-white leading-tight">
                              {tpl.name}
                            </div>
                            <div className="text-[11px] text-gl-text-muted mt-0.5 leading-tight">
                              {tpl.hint}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </KidTaskBlock>

                <KidTaskBlock
                  num={2}
                  title="Посмотри, как зажигается форма"
                  hint="Нажми кнопку, чтобы звёзды красиво вспыхнули по очереди."
                >
                  <button
                    type="button"
                    onClick={() => {
                      setStageView('3d');
                      sceneRef.current?.playShapeReveal();
                    }}
                    className="gl-btn-secondary w-full !min-h-[48px] text-sm sm:text-[15px]"
                  >
                    <Wand2 className="w-4 h-4 text-amber-200 shrink-0" />
                    <span>Показать магию появления звёзд</span>
                  </button>
                </KidTaskBlock>
              </div>
            )}

            {/* STEP 3: SKY & MOVEMENT (2 tasks — per-star glow color is tuned on Step 4) */}
            {activeStep === 'sky' && (
              <div data-testid="kid-step-sky" className="space-y-4">
                <KidTaskBlock
                  num={1}
                  title="Выбери небо за звёздами"
                  hint="Нажми на понравившийся фон — небо слева сразу изменится."
                  action={
                    project.occasion === 'new_year' ? (
                      <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-gl-input border border-white/10">
                        <button
                          type="button"
                          data-selected={skyTab === 'holiday'}
                          onClick={() => setSkyTab('holiday')}
                          className="gl-tab !min-h-[28px] !px-2 text-[11px]"
                        >
                          Зима
                        </button>
                        <button
                          type="button"
                          data-selected={skyTab === 'cosmic'}
                          onClick={() => setSkyTab('cosmic')}
                          className="gl-tab !min-h-[28px] !px-2 text-[11px]"
                        >
                          Космос
                        </button>
                      </div>
                    ) : undefined
                  }
                >
                  {project.occasion === 'new_year' && skyTab === 'holiday' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {HOLIDAY_BACKDROPS.map((bg) => {
                        const active = resolvedBackdrop === bg.id;
                        return (
                          <button
                            key={bg.id}
                            type="button"
                            data-selected={active}
                            onClick={() =>
                              commitProjectUpdate(
                                (prev) => ({ ...prev, holidayBackdrop: bg.id }),
                                true,
                              )
                            }
                            className="gl-choice p-2.5 min-h-[50px] flex items-center gap-2 text-left"
                          >
                            <span
                              className="w-7 h-7 rounded-lg border border-white/25 shrink-0"
                              style={{ background: bg.cssGradient }}
                            />
                            <span className="text-xs font-semibold text-white leading-tight">
                              {bg.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {Object.values(COSMIC_PALETTES).map((pal) => {
                        const active = project.paletteId === pal.id;
                        return (
                          <button
                            key={pal.id}
                            type="button"
                            data-selected={active}
                            onClick={() =>
                              commitProjectUpdate(
                                (prev) => ({ ...prev, paletteId: pal.id }),
                                true,
                              )
                            }
                            className="gl-choice p-2.5 min-h-[50px] flex items-center gap-2.5 text-left"
                          >
                            <span
                              className="w-8 h-8 rounded-lg border border-white/25 shrink-0"
                              style={{ background: pal.cssGradient }}
                            />
                            <span className="text-xs sm:text-sm font-semibold text-white leading-tight">
                              {pal.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </KidTaskBlock>

                <KidTaskBlock
                  num={2}
                  title="Как звёзды двигаются"
                  hint="Нажми, чтобы выбрать живое движение. Цвет каждой звезды выберешь на следующем шаге."
                >
                  <div className="grid grid-cols-2 gap-2">
                    {CONSTELLATION_ANIMATIONS.map((anim) => {
                      const active = resolvedAnimation === anim.id;
                      return (
                        <button
                          key={anim.id}
                          type="button"
                          data-selected={active}
                          onClick={() =>
                            commitProjectUpdate(
                              (prev) => ({ ...prev, constellationAnimation: anim.id }),
                              true,
                            )
                          }
                          className="gl-choice p-2.5 min-h-[54px] text-left space-y-0.5"
                        >
                          <div className="text-xs sm:text-sm font-bold text-white leading-tight">
                            {anim.name}
                          </div>
                          <div className="text-[11px] text-gl-text-muted leading-tight">
                            {anim.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </KidTaskBlock>
              </div>
            )}

            {/* STEP 4: STAR COUNT (upfront choice before filling stars) */}
            {activeStep === 'star_count' && (
              <div data-testid="kid-step-star-count" className="space-y-5">
                <KidTaskBlock
                  num={1}
                  title="Выбери число звёзд"
                  hint="Нажимай «−» или «+» — созвездие на 3D-небе слева сразу обновится."
                >
                  <div className="rounded-xl border border-white/12 bg-white/[0.04] p-5 space-y-4">
                    <div className="flex items-center justify-center gap-5">
                      <button
                        type="button"
                        data-testid="kid-star-count-dec"
                        onClick={handleDecreaseStarCount}
                        aria-label="Убрать одну звезду"
                        className={`gl-btn-secondary !min-h-[56px] !min-w-[56px] !px-0 !rounded-2xl ${
                          project.stars.length <= KID_MIN_STARS ? 'opacity-60' : ''
                        }`}
                      >
                        <Minus className="w-6 h-6" />
                      </button>

                      <div className="min-w-[92px] text-center">
                        <div
                          data-testid="kid-star-count-value"
                          className="font-display text-5xl font-extrabold text-white tabular-nums leading-none"
                        >
                          {project.stars.length}
                        </div>
                        <div className="text-xs font-medium text-gl-text-muted mt-1.5 tabular-nums">
                          от {KID_MIN_STARS} до {KID_MAX_STARS} звёзд
                        </div>
                      </div>

                      <button
                        type="button"
                        data-testid="kid-star-count-inc"
                        onClick={handleAddKidStar}
                        aria-label="Добавить одну звезду"
                        className={`gl-btn-secondary !min-h-[56px] !min-w-[56px] !px-0 !rounded-2xl ${
                          project.stars.length >= KID_MAX_STARS ? 'opacity-60' : ''
                        }`}
                      >
                        <Plus className="w-6 h-6" />
                      </button>
                    </div>

                    <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                      {project.stars.map((star, idx) => {
                        const glow = GLOW_COLORS[resolveStarGlowHex(star, project.globalGlowColor)];
                        return (
                          <span
                            key={star.id}
                            className="inline-flex flex-col items-center gap-0.5"
                          >
                            <Star
                              className="w-5 h-5"
                              style={{ color: glow.hex, fill: glow.hex }}
                            />
                            <span className="text-[11px] font-semibold text-gl-text-muted tabular-nums">
                              {idx + 1}
                            </span>
                          </span>
                        );
                      })}
                    </div>

                    <p className="text-center text-xs sm:text-sm text-gl-text-secondary tabular-nums">
                      Примерно {Math.max(8, project.stars.length * 2)} минут на все пожелания · уже написанный текст не пропадёт
                    </p>

                    {starLimitNote && (
                      <p className="text-center text-xs font-semibold text-amber-200 leading-snug">
                        {starLimitNote}
                      </p>
                    )}
                  </div>
                </KidTaskBlock>

                <KidTaskBlock
                  num={2}
                  title="Как пойдём дальше"
                  hint="Мы пройдём каждую звезду по очереди, чтобы ни одну не забыть."
                >
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 grid grid-cols-3 gap-2 text-center">
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-violet-200 tabular-nums">1. Вид</div>
                      <div className="text-[11px] text-gl-text-muted leading-tight">
                        Фигурка и цвет
                      </div>
                    </div>
                    <div className="space-y-0.5 border-x border-white/10 px-1">
                      <div className="text-xs font-bold text-violet-200 tabular-nums">2. Пожелание</div>
                      <div className="text-[11px] text-gl-text-muted leading-tight">
                        Имя и слова
                      </div>
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-violet-200 tabular-nums">3. Картинка</div>
                      <div className="text-[11px] text-gl-text-muted leading-tight">
                        Рисунок или фото
                      </div>
                    </div>
                  </div>
                </KidTaskBlock>
              </div>
            )}

            {/* STEP 5: GUIDED PER-STAR SEQUENCE (look -> wish -> picture for each star) */}
            {activeStep === 'stars' && activeStar && (
              <div data-testid="kid-step-stars">
                {renderGuidedStarStrip()}

                {activeStarSubStep === 'look' && (
                  <div data-testid="kid-step-star-look" className="space-y-4">
                    <KidTaskBlock
                      num={1}
                      title="Фигурка этой звезды в 3D"
                      hint="Нажми на любую фигурку — она сразу поменяется на небе слева."
                    >
                      <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
                        {ORDERED_SHAPE_IDS.map((shapeId) => {
                          const meta = SHAPE_DISPLAY_META[shapeId];
                          const active = activeStar.shape === shapeId;
                          const glowHex =
                            GLOW_COLORS[resolveStarGlowHex(activeStar, project.globalGlowColor)].hex;
                          return (
                            <button
                              key={shapeId}
                              type="button"
                              data-selected={active}
                              onClick={() => handleUpdateActiveStar({ shape: shapeId })}
                              className="gl-choice p-1.5 min-h-[60px] flex flex-col items-center justify-center gap-1 text-center"
                            >
                              <StarShapePreview
                                shape={shapeId}
                                color={glowHex}
                                className="w-6 h-6"
                              />
                              <span className="text-[11px] font-semibold text-white leading-tight line-clamp-1">
                                {meta.shortLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </KidTaskBlock>

                    <KidTaskBlock
                      num={2}
                      title="Цвет свечения этой звезды"
                      hint="Нажми на цвет, чтобы сделать эту звезду особенной."
                    >
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          data-selected={activeStar.glowColor === 'inherit'}
                          onClick={() => handleUpdateActiveStar({ glowColor: 'inherit' })}
                          className="gl-choice px-2 py-2 min-h-[42px] text-xs font-semibold"
                        >
                          Как у всех
                        </button>
                        {(Object.values(GLOW_COLORS) as Array<{
                          id: GlowColorId;
                          name: string;
                          hex: string;
                        }>).map((glow) => (
                          <button
                            key={glow.id}
                            type="button"
                            data-selected={activeStar.glowColor === glow.id}
                            onClick={() => handleUpdateActiveStar({ glowColor: glow.id })}
                            className="gl-choice px-2 py-2 min-h-[42px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold"
                          >
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-white/50"
                              style={{ background: glow.hex }}
                            />
                            <span>{glow.name}</span>
                          </button>
                        ))}
                      </div>
                    </KidTaskBlock>
                  </div>
                )}

                {activeStarSubStep === 'wish' && (
                  <div data-testid="kid-step-star-wish" className="space-y-3.5">
                    <p className="text-xs text-amber-100/90 leading-snug">
                      <span className="font-bold">Идея · {storyPrompt.topic}:</span>{' '}
                      {storyPrompt.prompt}
                    </p>

                    <KidTaskBlock
                      num={1}
                      title="Название звезды"
                      hint="Напиши название или нажми на готовый вариант ниже."
                      action={
                        allTitleSuggestions.length > 3 ? (
                          <button
                            type="button"
                            onClick={() => setTitlePage((p) => p + 1)}
                            className="gl-btn-secondary !min-h-[30px] !px-2.5 text-[11px]"
                          >
                            <RefreshCw className="w-3 h-3 shrink-0" />
                            <span>Ещё</span>
                          </button>
                        ) : undefined
                      }
                    >
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          maxLength={40}
                          value={activeStar.title}
                          onChange={(e) => handleUpdateActiveStar({ title: e.target.value })}
                          placeholder={`Звезда ${activeStarIndex + 1}`}
                          className="gl-input !min-h-[44px] !text-sm sm:!text-[15px]"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {visibleTitleSuggestions.map((name) => (
                            <button
                              key={name}
                              type="button"
                              data-selected={activeStar.title.trim() === name}
                              onClick={() => handleUpdateActiveStar({ title: name })}
                              className="gl-choice px-2.5 py-1.5 !min-h-[34px] text-xs font-medium"
                            >
                              {name}
                            </button>
                          ))}
                        </div>
                      </div>
                    </KidTaskBlock>

                    <KidTaskBlock
                      num={2}
                      title="Твоё пожелание"
                      hint="Пиши свои слова или нажми на идею — текст сразу обновится на телефоне слева."
                      action={
                        wishTotalPages > 1 ? (
                          <button
                            type="button"
                            onClick={() => setWishPage((p) => p + 1)}
                            className="gl-btn-secondary !min-h-[30px] !px-2.5 text-[11px]"
                          >
                            <RefreshCw className="w-3 h-3 shrink-0" />
                            <span>Ещё идеи ({safeWishPage + 1}/{wishTotalPages})</span>
                          </button>
                        ) : undefined
                      }
                    >
                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          maxLength={320}
                          value={activeStar.message}
                          onChange={(e) => handleUpdateActiveStar({ message: e.target.value })}
                          placeholder="Напиши доброе пожелание..."
                          className="gl-input !min-h-[76px] !text-sm sm:!text-[15px] leading-snug resize-none"
                        />
                        <div className="space-y-1.5">
                          {visibleMessageSuggestions.map((sug) => (
                            <button
                              key={sug.id}
                              type="button"
                              data-selected={activeStar.message.trim() === sug.text}
                              onClick={() => handleUpdateActiveStar({ message: sug.text })}
                              className="gl-choice w-full px-3 py-2 text-left"
                            >
                              <div className="text-[11px] font-bold text-violet-200 leading-none mb-1">
                                {sug.tag}
                              </div>
                              <div className="text-xs sm:text-[13px] text-white leading-snug">
                                {sug.text}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    </KidTaskBlock>
                  </div>
                )}

                {activeStarSubStep === 'picture' && (
                  <div data-testid="kid-step-star-picture" className="space-y-3.5">
                    <KidTaskBlock
                      num={1}
                      title="Загрузи своё фото (по желанию)"
                      hint="Можно выбрать фото с компьютера или нажать на готовый рисунок ниже."
                      action={
                        <div>
                          <input
                            ref={photoInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handlePhotoUpload}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => photoInputRef.current?.click()}
                            className="gl-btn-secondary !min-h-[38px] !px-3.5 text-xs sm:text-sm whitespace-nowrap"
                          >
                            <ImagePlus className="w-4 h-4 shrink-0" />
                            <span>{photoUploading ? 'Грузим...' : 'Своё фото'}</span>
                          </button>
                        </div>
                      }
                    >
                      <div className="space-y-2">
                        {photoError && <p className="text-xs text-rose-300">{photoError}</p>}
                        {activeStar.illustration.type === 'custom' && (
                          <div className="rounded-xl border border-violet-300/35 bg-violet-500/12 px-3 py-2 flex items-center gap-2.5">
                            <div className="w-10 h-10 rounded-lg overflow-hidden bg-black/30 shrink-0">
                              <StarIllustrationView
                                illustration={activeStar.illustration}
                                alt={activeStar.title || 'Фото звезды'}
                                className="w-full h-full"
                              />
                            </div>
                            <span className="text-xs font-semibold text-white">
                              Выбрано своё фото — оно уже на открытке слева
                            </span>
                          </div>
                        )}
                      </div>
                    </KidTaskBlock>

                    <KidTaskBlock
                      num={2}
                      title="Выбери готовую картинку"
                      hint="Нажми на любую картинку — она сразу появится на телефоне слева."
                    >
                      <div className="grid grid-cols-4 gap-2">
                        {orderedIllustrations.map((illu) => {
                          const active =
                            activeStar.illustration.type === 'builtin' &&
                            activeStar.illustration.id === illu.id;
                          return (
                            <button
                              key={illu.id}
                              type="button"
                              data-selected={active}
                              onClick={() =>
                                handleUpdateActiveStar({
                                  illustration: { type: 'builtin', id: illu.id },
                                  imageSettings: undefined,
                                })
                              }
                              className="gl-choice p-1.5 flex flex-col items-center gap-1 text-center"
                            >
                              <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0">
                                <BuiltinIllustration id={illu.id} className="w-full h-full" />
                              </div>
                              <span className="text-[11px] font-medium text-white leading-tight line-clamp-1">
                                {illu.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </KidTaskBlock>
                  </div>
                )}
              </div>
            )}

            {/* STEP 7: ENVELOPE & SEAL (3 tasks, phone shows sealed envelope live!) */}
            {activeStep === 'envelope' && (
              <div data-testid="kid-step-envelope" className="space-y-4">
                <KidTaskBlock
                  num={1}
                  title="Цвет конверта"
                  hint="Нажми на цвет, который нравится — конверт на телефоне слева сразу перекрасится."
                >
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {ENVELOPE_COLOR_SWATCHES.map((swatch) => {
                      const active = envelopeColor.toUpperCase() === swatch.hex.toUpperCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          data-testid={`kid-envelope-color-${swatch.hex.replace('#', '')}`}
                          data-selected={active}
                          onClick={() =>
                            commitProjectUpdate(
                              (prev) => ({
                                ...prev,
                                envelopeSettings: {
                                  ...prev.envelopeSettings,
                                  envelopeColor: swatch.hex,
                                },
                              }),
                              true,
                            )
                          }
                          className="gl-choice p-2.5 min-h-[48px] flex items-center gap-2 text-left"
                        >
                          <span
                            className="w-6 h-6 rounded-full border border-white/45 shrink-0"
                            style={{ background: swatch.hex }}
                          />
                          <span className="text-xs font-semibold text-white leading-tight">
                            {swatch.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </KidTaskBlock>

                <KidTaskBlock
                  num={2}
                  title="Цвет печати"
                  hint="Нажми на кружок цвета, чтобы поменять восковую печать на конверте."
                >
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {SEAL_COLOR_SWATCHES.map((swatch) => {
                      const active = sealColor.toUpperCase() === swatch.hex.toUpperCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          data-selected={active}
                          onClick={() =>
                            commitProjectUpdate(
                              (prev) => ({
                                ...prev,
                                envelopeSettings: {
                                  ...prev.envelopeSettings,
                                  sealColor: swatch.hex,
                                },
                              }),
                              true,
                            )
                          }
                          className="gl-choice p-2.5 min-h-[46px] flex items-center gap-2 text-left"
                        >
                          <span
                            className="w-5 h-5 rounded-full border border-white/50 shrink-0"
                            style={{ background: swatch.hex }}
                          />
                          <span className="text-xs font-semibold text-white leading-tight">
                            {swatch.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </KidTaskBlock>

                <KidTaskBlock
                  num={3}
                  title="Значок на печати"
                  hint="Нажми на символ — он появится прямо в центре печати на телефоне."
                >
                  <div className="grid grid-cols-3 gap-2">
                    {ENVELOPE_SEAL_SYMBOLS.map((sym) => {
                      const active = sealSymbol === sym.id;
                      return (
                        <button
                          key={sym.id}
                          type="button"
                          data-selected={active}
                          onClick={() =>
                            commitProjectUpdate(
                              (prev) => ({
                                ...prev,
                                envelopeSettings: {
                                  ...prev.envelopeSettings,
                                  sealSymbol: sym.id,
                                },
                              }),
                              true,
                            )
                          }
                          className="gl-choice px-2.5 py-2.5 min-h-[46px] inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold"
                        >
                          {renderSealSymbolIcon(sym.id)}
                          <span>{sym.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </KidTaskBlock>
              </div>
            )}

            {/* STEP 8: CARD THEME (1 task, phone shows star postcard live!) */}
            {activeStep === 'card_theme' && (
              <div data-testid="kid-step-card-theme" className="space-y-4">
                <KidTaskBlock
                  num={1}
                  title="Выбери стиль всех открыток"
                  hint="Нажми на понравившийся стиль — посмотри на телефоне слева, как красиво меняется бумага, рамка и шрифт."
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {cardThemes.map((theme) => {
                      const active = (project.cardTheme ?? cardThemes[0]?.id) === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          data-testid={`kid-theme-${theme.id}`}
                          data-selected={active}
                          onClick={() =>
                            commitProjectUpdate(
                              (prev) => applyCardThemeToProject(prev, theme.id),
                              true,
                            )
                          }
                          className="gl-choice p-3.5 text-left space-y-2"
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-8 h-8 rounded-lg border shrink-0 flex items-center justify-center"
                              style={{
                                background: theme.defaultSurfaceBg,
                                borderColor: theme.borderColor,
                              }}
                            >
                              <Palette
                                className="w-4 h-4"
                                style={{ color: theme.defaultAccentColor }}
                              />
                            </span>
                            <span className="text-sm sm:text-base font-bold text-white leading-tight">
                              {theme.name}
                            </span>
                          </div>
                          <p className="text-xs text-gl-text-muted leading-snug">
                            {theme.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </KidTaskBlock>
              </div>
            )}

            {/* STEP 9: FINAL LETTER & MUSIC (3 tasks, phone shows final letter live!) */}
            {activeStep === 'final_music' && (
              <div data-testid="kid-step-final-music" className="space-y-3.5">
                <KidTaskBlock
                  num={1}
                  title="Главное поздравление в конце"
                  hint="Напиши слова для финального письма слева или нажми на идею ниже."
                  action={
                    <button
                      type="button"
                      onClick={() => setFinalIdeaPage((p) => p + 1)}
                      className="gl-btn-secondary !min-h-[28px] !px-2.5 text-[11px]"
                    >
                      <RefreshCw className="w-3 h-3 shrink-0" />
                      <span>Другая идея</span>
                    </button>
                  }
                >
                  <div className="space-y-1.5">
                    <textarea
                      rows={2}
                      maxLength={360}
                      value={project.finalMessage}
                      onChange={(e) =>
                        commitProjectUpdate((prev) => ({
                          ...prev,
                          finalMessage: e.target.value,
                        }))
                      }
                      placeholder={activePreset.defaultFinalMessage}
                      className="gl-input !min-h-[70px] !text-sm sm:!text-[15px] leading-snug resize-none"
                    />
                    <button
                      type="button"
                      data-selected={project.finalMessage.trim() === visibleFinalIdea}
                      onClick={() =>
                        commitProjectUpdate(
                          (prev) => ({ ...prev, finalMessage: visibleFinalIdea }),
                          true,
                        )
                      }
                      className="gl-choice w-full px-3 py-2 text-left text-xs text-white leading-snug"
                    >
                      <span className="text-violet-200 font-semibold mr-1.5">Идея:</span>
                      {visibleFinalIdea}
                    </button>
                  </div>
                </KidTaskBlock>

                <KidTaskBlock
                  num={2}
                  title="Подпись — от кого подарок?"
                  hint="Напиши своё имя, чтобы получатель увидел подпись внизу письма."
                >
                  <input
                    type="text"
                    maxLength={50}
                    value={project.senderName ?? ''}
                    onChange={(e) =>
                      commitProjectUpdate((prev) => ({
                        ...prev,
                        senderName: e.target.value,
                      }))
                    }
                    placeholder="Например: От Маши, С любовью — Артём"
                    className="gl-input !min-h-[42px] !text-sm sm:!text-[15px]"
                  />
                </KidTaskBlock>

                <KidTaskBlock
                  num={3}
                  title="Музыка в открытке"
                  hint="Нажми на мелодию, чтобы выбрать её, или на «Послушать»."
                >
                  <div className="grid grid-cols-2 gap-2">
                    {getMusicTracksForOccasion(project.occasion, project.musicTrackId).map((track, _idx, arr) => {
                      const active = project.musicTrackId === track.id;
                      const isPlaying = playingTrackId === track.id;
                      const isLoading = audioLoadingId === track.id;
                      const spanFull = track.id === 'none' && arr.length % 2 === 1;
                      return (
                        <div
                          key={track.id}
                          data-selected={active}
                          onClick={() =>
                            commitProjectUpdate(
                              (prev) => ({ ...prev, musicTrackId: track.id }),
                              true,
                            )
                          }
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              commitProjectUpdate(
                                (prev) => ({ ...prev, musicTrackId: track.id }),
                                true,
                              );
                            }
                          }}
                          className={`gl-choice p-2.5 flex flex-col justify-between gap-2 cursor-pointer ${
                            spanFull ? 'col-span-2 min-h-[56px]' : 'min-h-[76px]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white leading-tight">
                              <Music className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                              <span className="truncate">{track.name}</span>
                            </div>
                            <div className="text-[11px] text-gl-text-muted leading-tight mt-0.5 line-clamp-1">
                              {track.mood}
                            </div>
                          </div>

                          {track.id !== 'none' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                commitProjectUpdate(
                                  (prev) => ({ ...prev, musicTrackId: track.id }),
                                  true,
                                );
                                void handleToggleMusicAudition(track.id);
                              }}
                              className="gl-btn-secondary w-full !min-h-[30px] !px-2 text-[11px]"
                            >
                              {isPlaying ? (
                                <>
                                  <Pause className="w-3 h-3 shrink-0" />
                                  <span>Стоп</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3 h-3 shrink-0" />
                                  <span>{isLoading ? '...' : 'Послушать'}</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </KidTaskBlock>
              </div>
            )}

            {/* STEP 10: FINALE & SAFE EXPORT (2 tasks) */}
            {activeStep === 'finale' && (
              <div data-testid="kid-step-finale" className="space-y-4">
                <KidTaskBlock
                  num={1}
                  title="Проверь, что получилось"
                  hint="Нажми на конверт на телефоне слева, чтобы пройти всю открытку от начала до конца."
                >
                  <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/12 p-4 space-y-2 text-sm text-slate-100">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                      <p>
                        <span className="text-gl-text-muted block text-xs">Праздник</span>
                        <span className="font-semibold">{exportSafeProject.occasionLabel}</span>
                      </p>
                      <p>
                        <span className="text-gl-text-muted block text-xs">Получатель</span>
                        <span className="font-semibold">
                          {formatRecipientPhrase(exportSafeProject.recipientName)}
                        </span>
                      </p>
                      <p>
                        <span className="text-gl-text-muted block text-xs">Звёзд с пожеланиями</span>
                        <span className="font-semibold tabular-nums">
                          {exportSafeProject.stars.length}
                        </span>
                      </p>
                      <p>
                        <span className="text-gl-text-muted block text-xs">Музыка</span>
                        <span className="font-semibold">
                          {resolveMusicTrackName(exportSafeProject) ?? 'Без музыки'}
                        </span>
                      </p>
                    </div>
                  </div>
                </KidTaskBlock>

                <KidTaskBlock
                  num={2}
                  title="Скачай готовый подарок"
                  hint="Нажми кнопку ниже и выбери видео MP4 для телефона или 3D-подарок для компьютера."
                >
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-gl-text-secondary">
                      <div className="rounded-xl border border-white/12 bg-white/[0.04] p-3 space-y-1">
                        <div className="text-sm font-bold text-white">Видео MP4</div>
                        <p className="leading-snug">
                          Легко отправить в Telegram или WhatsApp на телефон.
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/12 bg-white/[0.04] p-3 space-y-1">
                        <div className="text-sm font-bold text-white">3D-подарок ZIP</div>
                        <p className="leading-snug">
                          Настоящая 3D-открытка для компьютера, которую можно крутить.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="kid-finale-download-btn"
                      onClick={() => setShowExport(true)}
                      className="gl-btn-primary w-full !min-h-[52px] text-base"
                    >
                      <Download className="w-5 h-5 shrink-0" />
                      <span>Скачать подарок (MP4 или ZIP)</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleReplayFromStart}
                      className="gl-btn-secondary w-full !min-h-[44px] text-sm"
                    >
                      <RotateCcw className="w-4 h-4 shrink-0" />
                      <span>Смотреть открытку с самого начала</span>
                    </button>
                  </div>
                </KidTaskBlock>
              </div>
            )}
          </div>

          {/* Step Footer Navigation: NEVER disabled, auto-advances across every star */}
          {(() => {
            const k = activeStarIndex + 1;
            const n = project.stars.length;

            const handleFooterBack = () => {
              if (activeStep === 'stars') {
                if (activeStarSubStep === 'picture') {
                  changeStarSubStep('wish');
                } else if (activeStarSubStep === 'wish') {
                  changeStarSubStep('look');
                } else if (activeStarIndex > 0) {
                  goToStar(activeStarIndex - 1, 'picture');
                } else {
                  goToStep('star_count');
                }
                return;
              }
              if (activeStep === 'envelope') {
                goToStar(Math.max(0, n - 1), 'picture');
                return;
              }
              if (prevStep) {
                goToStep(prevStep.id);
              } else {
                onBackToProjects();
              }
            };

            const nextLabel = (() => {
              if (activeStep === 'star_count') return 'Дальше: Звезда 1';
              if (activeStep === 'stars') {
                if (activeStarSubStep === 'look') return `Дальше: Пожелание звезды ${k}`;
                if (activeStarSubStep === 'wish') return `Дальше: Картинка звезды ${k}`;
                if (activeStarIndex < n - 1) return `Дальше: Звезда ${k + 1}`;
                return 'Дальше: Конверт';
              }
              return nextStep ? `Дальше: ${nextStep.shortLabel}` : '';
            })();

            const handleFooterNext = () => {
              if (activeStep === 'star_count') {
                goToStar(0, 'look');
                return;
              }
              if (activeStep === 'stars') {
                if (activeStarSubStep === 'look') {
                  changeStarSubStep('wish');
                } else if (activeStarSubStep === 'wish') {
                  changeStarSubStep('picture');
                } else {
                  if (activeStar) {
                    setCompletedStarIds((prev) => {
                      const next = new Set(prev);
                      next.add(activeStar.id);
                      return next;
                    });
                  }
                  if (activeStarIndex < n - 1) {
                    goToStar(activeStarIndex + 1, 'look');
                  } else {
                    goToStep('envelope');
                  }
                }
                return;
              }
              if (nextStep) {
                goToStep(nextStep.id);
              }
            };

            return (
              <div className="shrink-0 border-t border-white/10 bg-black/20 px-4 py-2.5 flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  data-testid="kid-step-back-btn"
                  onClick={handleFooterBack}
                  className="gl-btn-secondary !min-h-[44px] !px-4 text-sm shrink-0"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>{prevStep ? 'Назад' : 'Проекты'}</span>
                </button>

                {nextStep || activeStep === 'stars' ? (
                  <button
                    type="button"
                    data-testid="kid-step-next-btn"
                    onClick={handleFooterNext}
                    className="gl-btn-primary flex-1 !min-h-[44px] !px-4 text-sm sm:text-[15px] font-bold"
                  >
                    <span className="truncate">{nextLabel}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="kid-step-finish-btn"
                    onClick={() => setShowExport(true)}
                    className="gl-btn-primary flex-1 !min-h-[44px] !px-4 text-sm sm:text-[15px] font-bold"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Скачать подарок</span>
                  </button>
                )}
              </div>
            );
          })()}
        </aside>
      </div>

      {/* Mobile Bottom 2-Pane Switcher */}
      <nav
        aria-label="Переключение между шагами и просмотром"
        className="md:hidden shrink-0 border-t gl-glass-panel gl-safe-bottom grid grid-cols-2 p-1.5 gap-1.5"
      >
        <button
          type="button"
          onClick={() => setMobilePane('panel')}
          data-selected={mobilePane === 'panel'}
          className="gl-tab !min-h-[44px] flex items-center justify-center gap-2 text-sm"
        >
          <SlidersHorizontal className="w-4 h-4 shrink-0" />
          <span className="tabular-nums">
            {activeStep === 'stars'
              ? `Звезда ${activeStarIndex + 1}/${project.stars.length}`
              : `Шаг ${currentStepMeta.num}`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMobilePane('scene')}
          data-selected={mobilePane === 'scene'}
          className="gl-tab !min-h-[44px] flex items-center justify-center gap-2 text-sm"
        >
          {stageView === 'phone' ? (
            <>
              <Mail className="w-4 h-4 shrink-0" />
              <span>Телефон</span>
            </>
          ) : (
            <>
              <Orbit className="w-4 h-4 shrink-0" />
              <span>3D-звёзды</span>
            </>
          )}
        </button>
      </nav>

      {showExport && (
        <ExportModal
          project={exportSafeProject}
          authorName={authorName}
          onClose={() => setShowExport(false)}
          onSelectStar={(starId) => {
            const nextIdx = Math.max(0, project.stars.findIndex((s) => s.id === starId));
            goToStar(nextIdx, 'wish');
            setShowExport(false);
            setMobilePane('panel');
          }}
        />
      )}
    </div>
  );
}
