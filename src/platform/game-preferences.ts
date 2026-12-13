import type { Level, Speed } from '../domain/scene-game';
import { gameCatalog } from '../domain/games';
import { readDevice, savePreference } from './device-preferences';
export type ScenePreference = {
  difficulty: Level | 'auto';
  speed: Speed | 'auto';
  taskCount: number;
};

export function readScenePreference(id: string): ScenePreference {
  try {
    const value: unknown = JSON.parse(readDevice(`scene.${id}`, `love-pinyin.scene.${id}`) ?? '{}');
    if (
      value &&
      typeof value === 'object' &&
      'difficulty' in value &&
      'speed' in value &&
      typeof value.difficulty === 'string' &&
      typeof value.speed === 'string' &&
      ['auto', ...Object.keys(gameCatalog.levels)].includes(value.difficulty) &&
      ['auto', ...Object.keys(gameCatalog.speeds)].includes(value.speed)
    ) {
      const result = {
        difficulty: value.difficulty,
        speed: value.speed,
        taskCount:
          'taskCount' in value &&
          typeof value.taskCount === 'number' &&
          Number.isInteger(value.taskCount) &&
          value.taskCount >= gameCatalog.play.minTasks &&
          value.taskCount <= gameCatalog.play.maxTasks
            ? value.taskCount
            : gameCatalog.play.defaultTasks,
      } as ScenePreference;
      return result;
    }
  } catch {
    /* Browser may refuse local persistence; the game remains usable. */
  }
  return { difficulty: 'auto', speed: 'auto', taskCount: gameCatalog.play.defaultTasks };
}
export function saveScenePreference(id: string, preference: ScenePreference) {
  savePreference(`scene.${id}`, `love-pinyin.scene.${id}`, JSON.stringify(preference));
}

export type SceneDisplay = { enlarged: boolean; assist: boolean };
export function readSceneDisplay(id: string): SceneDisplay {
  try {
    const value = JSON.parse(sessionStorage.getItem(`love-pinyin.scene-view.${id}`) ?? '{}');
    return {
      enlarged: value.enlarged === true,
      assist: typeof value.assist === 'boolean' ? value.assist : false,
    };
  } catch {
    return { enlarged: false, assist: false };
  }
}
export function saveSceneDisplay(id: string, value: SceneDisplay) {
  try {
    sessionStorage.setItem(`love-pinyin.scene-view.${id}`, JSON.stringify(value));
  } catch {
    /* Optional view preference. */
  }
}
