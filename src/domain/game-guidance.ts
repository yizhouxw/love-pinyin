import curriculum from '../../content/curriculum.json';
import { ui } from '../../content/narration.json';
import type { Exercise } from './learning-api';
import { plainSyllable } from './pinyin-spelling';
import { pinyinTone } from './pinyin-presentation';
import type { Scene } from './scene-game';

type Clip = { id: string; kind: 'private' | 'standard' | 'daily' };

const sounds = curriculum.audioRequirements.filter((sound) => sound.kind !== 'instruction');
const byLabel = new Map(sounds.map((sound) => [sound.transcript, sound.id]));
const targets = new Map(sounds.map((sound) => [sound.id, sound.transcript]));
const concepts = new Map(curriculum.exercises.map((q) => [q.id, q.primaryKnowledgeId]));

function instruction(key: keyof typeof ui): Clip {
  return { kind: 'private', id: `ui-${key}` };
}

function clueKey(question: Exercise, target: string): keyof typeof ui {
  if (question.type === 'tone-choice') {
    const tone = pinyinTone(target);
    if (tone === 1 || tone === 2 || tone === 3 || tone === 4) return `game_tone_${tone}`;
  }
  const concept = concepts.get(question.id);
  if (concept === 'rule-front-back-nasal') return 'game_nasal';
  if (concept === 'rule-retroflex') return 'game_retroflex';
  if (concept?.startsWith('k-whole-')) return 'game_whole';
  if (question.type === 'blend-choice' || concept?.startsWith('k-initial-')) return 'game_initial';
  if (concept?.startsWith('k-final-')) {
    return curriculum.inventory.finals.includes(plainSyllable(target))
      ? 'game_final'
      : 'game_ending';
  }
  return 'game_listen';
}

// The distractors without a classroom recording use the bundled, same-tone spelling bank.
function comparisonClip(label: string): Clip | undefined {
  const id = byLabel.get(label);
  if (id) return { kind: 'standard', id };
  const tone = pinyinTone(label);
  if (!tone) return;
  const key = plainSyllable(label).replaceAll('ü', 'v') + tone;
  return { kind: 'daily', id: `spelling-${key}` };
}

export function gameGuidance(scene: Scene, question: Exercise, selectedOptionId?: string) {
  const target = targets.get(question.audioRef ?? '') ?? '';
  const key = clueKey(question, target);
  const actionKey = `game_find_${scene}` as const;
  const goal: Clip | undefined = question.audioRef
    ? { id: question.audioRef, kind: 'standard' }
    : undefined;
  const clue = [instruction(key), ...(goal ? [goal] : [])];
  const action = [instruction(actionKey)];
  const selected = question.options.find((option) => option.id === selectedOptionId);
  const choice = selected && selected.label !== target ? comparisonClip(selected.label) : undefined;
  return {
    clue,
    action,
    hint: [...clue, ...action],
    clueText: ui[key].text,
    text: ui[key].text + ui[actionKey].text,
    compare:
      choice && goal ? [instruction('game_chosen'), choice, instruction('game_target'), goal] : [],
  };
}
