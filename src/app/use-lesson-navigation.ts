import { useEffect, useMemo, useRef, useState } from 'react';

import { useClassroom } from './use-classroom';

export function useLessonNavigation({
  curriculum,
  progress,
}: Pick<ReturnType<typeof useClassroom>, 'progress' | 'curriculum'>) {
  const [parentOpen, setParentOpen] = useState(false);
  const [parentGateOpen, setParentGateOpen] = useState(false);
  const [lessonViewId, setLessonViewId] = useState<string | null>(null);
  const lessonFromCatalogue = useRef(false);
  const previousLessonView = useRef<string | null>(null);
  function openLesson(id: string, fromCatalogue = false) {
    lessonFromCatalogue.current = fromCatalogue;
    setLessonViewId(id);
  }
  useEffect(() => {
    if (lessonViewId) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.getElementById(`lesson-heading-${lessonViewId}`)?.focus({ preventScroll: true });
    } else if (previousLessonView.current) {
      if (lessonFromCatalogue.current) {
        const catalogue = document.querySelector<HTMLDetailsElement>('.course-browser');
        if (catalogue) catalogue.open = true;
        catalogue
          ?.querySelector<HTMLButtonElement>(`[data-lesson-id="${previousLessonView.current}"]`)
          ?.focus();
      } else document.querySelector<HTMLButtonElement>('.listen-lesson-button')?.focus();
    }
    previousLessonView.current = lessonViewId;
  }, [lessonViewId]);
  const lessons = useMemo(() => curriculum?.lessons ?? [], [curriculum]);
  const lessonById = useMemo(() => new Map(lessons.map((item) => [item.id, item])), [lessons]);
  const currentLesson = progress?.selectedLessonId
    ? lessonById.get(progress.selectedLessonId)
    : undefined;
  return {
    lessons,
    lessonById,
    currentLesson,
    parentOpen,
    setParentOpen,
    parentGateOpen,
    setParentGateOpen,
    lessonViewId,
    setLessonViewId,
    lessonFromCatalogue,
    openLesson,
  };
}
