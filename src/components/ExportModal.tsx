import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  FolderArchive,
  Smartphone,
  X,
} from 'lucide-react';
import { resolveMusicTrackName } from '../scene/paletteConfig';
import {
  buildVideoFileName,
  buildZipFileName,
  resolveExportAuthorName,
} from '../services/exportFileName';
import { exportProjectToMp4, type VideoExportProgress } from '../services/videoExporter';
import { exportProjectToZip } from '../services/zipExporter';
import {
  canExportProject,
  isStarFilled,
  type ConstellationProject,
} from '../types/project';

interface ExportModalProps {
  project: ConstellationProject;
  authorName?: string;
  onClose: () => void;
  onSelectStar: (starId: string) => void;
}

export function ExportModal({
  project,
  authorName,
  onClose,
  onSelectStar,
}: ExportModalProps) {
  const [exportingZip, setExportingZip] = useState(false);
  const [exportingVideo, setExportingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState<VideoExportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doneZipFile, setDoneZipFile] = useState<string | null>(null);
  const [doneVideoFile, setDoneVideoFile] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const totalStars = project.stars.length;
  const hasEnoughStars = totalStars >= 5;
  const unfilledStars = project.stars
    .map((s, idx) => ({ star: s, idx }))
    .filter((item) => !isStarFilled(item.star));
  const starsCheckOk = hasEnoughStars && unfilledStars.length === 0;
  const hasTitle = project.title.trim().length > 0;
  const hasFinal = project.finalMessage.trim().length > 0;
  const ready = canExportProject(project);
  const busy = exportingZip || exportingVideo;
  const effectiveAuthorName = resolveExportAuthorName(project, authorName);
  const previewVideoFileName = buildVideoFileName(project, authorName);
  const previewZipFileName = buildZipFileName(project, authorName);

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleCloseModal = () => {
    abortControllerRef.current?.abort();
    onClose();
  };

  const handleDownloadZip = async () => {
    setExportingZip(true);
    setError(null);
    try {
      const { blob, filename } = await exportProjectToZip(project, { authorName });
      triggerDownload(blob, filename);
      setDoneZipFile(filename);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось собрать ZIP-архив.',
      );
    } finally {
      setExportingZip(false);
    }
  };

  const handleDownloadVideo = async () => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setExportingVideo(true);
    setError(null);
    setDoneVideoFile(null);
    setVideoProgress({ progress: 0.01, stageLabel: 'Подготовка рендера...' });

    try {
      const result = await exportProjectToMp4(
        project,
        (info) => setVideoProgress(info),
        controller.signal,
        { authorName },
      );
      triggerDownload(result.blob, result.filename);
      setDoneVideoFile(result.filename);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Не удалось создать видео MP4.',
      );
    } finally {
      abortControllerRef.current = null;
      setExportingVideo(false);
      setVideoProgress(null);
    }
  };

  const handleCancelVideo = () => {
    abortControllerRef.current?.abort();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) handleCloseModal();
      }}
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#06040a]/82"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto gl-card p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-gl-text">
              Скачать готовый подарок
            </h2>
            <p className="text-xs text-gl-text-muted mt-1">
              Выбери видео MP4 для телефона или интерактивный 3D-архив для компьютера
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="Закрыть окно экспорта"
            className="gl-btn-icon !min-w-[36px] !min-h-[36px]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Readiness Checklist */}
        <div className="rounded-xl border border-white/10 bg-gl-input p-3.5 sm:p-4 space-y-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2">
            {hasTitle ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span className={hasTitle ? 'text-slate-200' : 'text-amber-200'}>
              Название созвездия указано
            </span>
          </div>

          <div className="flex items-center gap-2">
            {starsCheckOk ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span
              className={starsCheckOk ? 'text-slate-200' : 'text-amber-200'}
            >
              {hasEnoughStars
                ? `Заполнены все звёзды (${totalStars - unfilledStars.length}/${totalStars})`
                : `Добавьте минимум 5 звёзд (${totalStars}/5)`}
            </span>
          </div>

          {unfilledStars.length > 0 && (
            <div className="pl-6 space-y-2 pt-0.5">
              <p className="text-xs text-amber-200/90">
                Заполни название и текст у оставшихся звёзд, чтобы открыть скачивание.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {unfilledStars.map(({ star, idx }) => (
                  <button
                    key={star.id}
                    type="button"
                    onClick={() => {
                      onSelectStar(star.id);
                      handleCloseModal();
                    }}
                    className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-100 hover:bg-amber-500/25 cursor-pointer"
                  >
                    Заполнить звезду {idx + 1}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            {hasFinal ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span className={hasFinal ? 'text-slate-200' : 'text-amber-200'}>
              Финальное поздравление написано
            </span>
          </div>
        </div>

        {/* Option 1: Vertical 720p Phone MP4 Video */}
        <div className="rounded-2xl border border-violet-400/30 bg-gradient-to-br from-violet-500/14 via-purple-500/10 to-pink-500/10 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Smartphone className="w-4 h-4 text-violet-300 shrink-0" />
                <span>Видео для телефона (MP4 · 720×1280)</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Живой рендер 3D-сцены: открытие конверта, все звёзды с пожеланиями,
                финальная анимация{project.musicTrackId !== 'none' ? ' и музыка' : ''}.
                Удобно отправить прямо в Telegram или WhatsApp.
              </p>
              {effectiveAuthorName && (
                <p className="text-[11px] text-violet-200/90 break-all">
                  Файл: <span className="font-medium">{previewVideoFileName}</span>
                </p>
              )}
            </div>
          </div>

          {exportingVideo && videoProgress && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-violet-100">
                <span>{videoProgress.stageLabel}</span>
                <span className="tabular-nums font-semibold">
                  {Math.round(videoProgress.progress * 100)}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-pink-500 via-violet-500 to-sky-400 transition-[width] duration-150"
                  style={{ width: `${Math.max(4, Math.round(videoProgress.progress * 100))}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            {exportingVideo ? (
              <button
                type="button"
                onClick={handleCancelVideo}
                className="gl-btn-secondary px-4 text-xs"
              >
                Отменить рендер
              </button>
            ) : (
              <button
                type="button"
                data-testid="export-mp4-btn"
                onClick={handleDownloadVideo}
                disabled={!ready || busy}
                className="gl-btn-primary w-full sm:w-auto px-5"
              >
                <Film className="w-4 h-4" />
                <span>Скачать видео MP4</span>
              </button>
            )}
          </div>
        </div>

        {/* Option 2: Interactive Offline 3D ZIP */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <FolderArchive className="w-4 h-4 text-sky-300 shrink-0" />
            <span>Интерактивный 3D-подарок (ZIP для компьютера)</span>
          </div>
          <div className="space-y-1 text-xs text-slate-300">
            <p>• index.html — сам 3D-подарок (можно крутить звёзды и нажимать на них)</p>
            <p>• assets/images/ — картинки и фото звёзд</p>
            {project.musicTrackId !== 'none' && (
              <p>• assets/music/ — {resolveMusicTrackName(project)}</p>
            )}
            <p>• ИНСТРУКЦИЯ.txt — подсказка, как открыть подарок</p>
          </div>
          <p className="text-[11px] text-sky-200/85 leading-relaxed">
            Удобнее всего открывать на компьютере: сохрани архив, распакуй папку и
            запусти index.html.
          </p>
          {effectiveAuthorName && (
            <p className="text-[11px] text-sky-200/90 break-all">
              Архив: <span className="font-medium">{previewZipFileName}</span>
            </p>
          )}
          <div className="flex justify-end pt-0.5">
            <button
              type="button"
              data-testid="export-zip-btn"
              onClick={handleDownloadZip}
              disabled={!ready || busy}
              className="gl-btn-secondary w-full sm:w-auto px-4 text-white border-white/20 hover:border-white/35"
            >
              <Download className="w-4 h-4" />
              <span>{exportingZip ? 'Собираем архив...' : 'Скачать ZIP-подарок'}</span>
            </button>
          </div>
        </div>

        {error && <p className="text-xs text-rose-300">{error}</p>}

        {doneVideoFile && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-3 text-xs text-emerald-100 leading-relaxed">
            Видео <span className="font-semibold">{doneVideoFile}</span> готово и
            скачано! Его можно сразу отправлять в мессенджерах на телефоне.
          </div>
        )}

        {doneZipFile && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-3 text-xs text-emerald-100 leading-relaxed">
            Подарок <span className="font-semibold">{doneZipFile}</span> скачан!
            Открой скачанный архив на компьютере, извлеки всю папку целиком и
            запусти файл index.html.
          </div>
        )}
      </div>
    </div>
  );
}
