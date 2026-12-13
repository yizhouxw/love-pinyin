import { useEffect, useState } from 'react';
import { gameCatalog, type GameOverview } from '../domain/games';
import type { Curriculum, Progress } from '../domain/learning-api';
import { api } from '../platform/api-client';
import { GameEvidence } from './game-zone';
import { Notice } from './notice';

export function GameSettings({
  progress,
  curriculum,
  busy,
  disabled,
  act,
  refresh,
}: {
  progress: Progress;
  curriculum: Curriculum;
  busy: boolean;
  disabled: boolean;
  act: (work: () => Promise<void>) => Promise<void>;
  refresh: () => Promise<void>;
}) {
  const [single, setSingle] = useState(
    String(progress.settings.gameSessionMinutes ?? gameCatalog.policy.sessionMinutes),
  );
  const [daily, setDaily] = useState(
    String(progress.settings.gameDailyMinutes ?? gameCatalog.policy.dailyMinutes),
  );
  const [saved, setSaved] = useState(false);
  const [data, setData] = useState<GameOverview | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    void api('/games')
      .then((result) => {
        if (alive) setData(result as GameOverview);
      })
      .catch((reason: Error) => {
        if (alive) setError(reason.message);
      });
    return () => {
      alive = false;
    };
  }, [progress.revision]);
  const valid =
    Number.isInteger(Number(single)) &&
    Number(single) >= 1 &&
    Number(single) <= gameCatalog.policy.sessionMaxMinutes &&
    Number.isInteger(Number(daily)) &&
    Number(daily) >= 1 &&
    Number(daily) <= gameCatalog.policy.dailyMaxMinutes;
  return (
    <details className="parent-section">
      <summary>游戏时长与学习效果</summary>
      <p>同一家庭档案共享游戏时间，换游戏或刷新不会重置。休息 10 分钟后再玩算新的一次。</p>
      <form
        className="game-settings"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          void act(async () => {
            await api('/household/settings', {
              method: 'PUT',
              body: JSON.stringify({
                soundEnabled: progress.settings.soundEnabled,
                gameSessionMinutes: Number(single),
                gameDailyMinutes: Number(daily),
              }),
            });
            await refresh();
            setSaved(true);
          });
        }}
      >
        <label>
          每次上限（分钟）
          <input
            aria-label="每次游戏最多分钟"
            type="number"
            min={1}
            max={gameCatalog.policy.sessionMaxMinutes}
            step={1}
            value={single}
            disabled={disabled || busy}
            onChange={(event) => {
              setSingle(event.target.value);
              setSaved(false);
            }}
          />
        </label>
        <label>
          每天上限（分钟）
          <input
            aria-label="每天游戏最多分钟"
            type="number"
            min={1}
            max={gameCatalog.policy.dailyMaxMinutes}
            step={1}
            value={daily}
            disabled={disabled || busy}
            onChange={(event) => {
              setDaily(event.target.value);
              setSaved(false);
            }}
          />
        </label>
        <p>
          每次可设 1～{gameCatalog.policy.sessionMaxMinutes} 分钟，每天可设 1～
          {gameCatalog.policy.dailyMaxMinutes}{' '}
          分钟。到时自动暂停并保留已答题，每天北京时间零点更新。
        </p>
        <button className="game-start" type="submit" disabled={disabled || busy || !valid}>
          保存游戏时长
        </button>
        {saved && <p role="status">游戏时长已保存，下次游戏时间确认时生效。</p>}
      </form>
      <Notice error={error} onReconnect={() => void act(refresh)} />
      {data && (
        <>
          <p>今天已玩 {Math.ceil(data.clock.dailySeconds / 60)} 分钟。</p>
          <GameEvidence data={data} curriculum={curriculum} />
        </>
      )}
    </details>
  );
}
