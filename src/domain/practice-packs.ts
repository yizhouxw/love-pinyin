import type { LearningAudio } from './learning-api';
import type { DailyReading } from './daily-reading';
import type { WordPracticeContent } from './word-practice';

export type PracticeSource = 'original' | 'household';

type PracticePack = {
  daily: DailyReading;
  words: WordPracticeContent;
  audioPrefix: string;
  lessons: LearningAudio['lessons'];
};

export type StandardAudioSource = {
  attribution: string;
  license: string;
  licenseUrl: string;
  url: string;
};

export type PracticePacks = {
  selected?: PracticeSource;
  original: PracticePack;
  household?: PracticePack;
  spellingSyllables?: string[];
  standardSources: StandardAudioSource[];
};

export function dailyForPractice(packs: PracticePacks, source: PracticeSource): DailyReading {
  const daily = (packs[source] ?? packs.original).daily;
  const family = packs.household?.daily;
  if (!family || source === 'household') return daily;
  return {
    ...daily,
    days: daily.days.map((day) => {
      const supplement = family.days.find((source) => source.id === day.id);
      return {
        ...day,
        sections: [
          ...day.sections,
          ...(supplement?.sections.filter(
            (section) => section.kind === 'words' || section.kind === 'sentences',
          ) ?? []),
        ],
      };
    }),
  };
}

export function readingLesson(packs: PracticePacks, id: string | undefined, extension = false) {
  const lessons = packs.original.words.lessons;
  const matching = lessons.find((l) => l.id === id);
  const textbook = packs.household?.words.lessons;
  const firstText = textbook?.find((l) => l.passages.length);
  const lesson = matching ?? lessons.find((l) => l.id === firstText?.id) ?? lessons[0]!;
  const expanded = extension && Boolean(matching);
  const family = textbook?.find((l) => l.id === lesson.id && l.passages.length);
  return { lesson: !expanded && family ? family : lesson, family, original: expanded || !family };
}
