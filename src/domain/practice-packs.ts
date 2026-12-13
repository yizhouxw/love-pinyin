import type { LearningAudio } from '../app/learning-voice';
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
