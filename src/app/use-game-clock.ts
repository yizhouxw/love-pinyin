import { onPlaybackInterruption } from '../platform/audio/interruption';
import { useCallback, useEffect, useRef, useState } from 'react';
import { gameCatalog, type GameClock } from '../domain/games';
import { isNativeApp } from '../platform/ios-app';
import { api } from '../platform/api-client';

// The shop and the four scenes share this page's lease. A late pause reply must
// never revoke a new authorization, including when switching between views.
let pendingPause: Promise<GameClock> | null = null;
function releaseLease() {
  if (pendingPause) return pendingPause;
  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    gameCatalog.policy.requestTimeoutSeconds * 1000,
  );
  pendingPause = api('/games/pause', { method: 'POST', signal: controller.signal })
    .then((clock) => clock as GameClock)
    .finally(() => {
      window.clearTimeout(timeout);
      pendingPause = null;
    });
  return pendingPause;
}

/** A monotonic local deadline may only shorten the server's short authorization. */
export function useGameClock(enabled: boolean, stopVoice: () => void, manualStart = false) {
  const [clock, setClock] = useState<GameClock | null>(null);
  const [paused, setPaused] = useState(true);
  const [ready, setReady] = useState(false);
  const [reason, setReason] = useState('');
  const deadline = useRef(0);
  const expiryReason = useRef('GAME_PAUSED');
  const request = useRef<AbortController | null>(null);
  const stop = useRef(stopVoice);
  useEffect(() => {
    stop.current = stopVoice;
  }, [stopVoice]);

  // Local pause and dialogs keep the scene mounted. Release the lease immediately
  // and require a new one before actions or movement can resume.
  const suspend = useCallback((release = true) => {
    request.current?.abort();
    request.current = null;
    deadline.current = 0;
    setReady(false);
    if (release) void releaseLease().catch(() => undefined);
  }, []);
  const pause = useCallback(
    (message: string, release = true) => {
      suspend(release);
      setPaused(true);
      setReason(message);
      stop.current();
    },
    [suspend],
  );
  const sync = useCallback(
    async (activate: boolean) => {
      if (request.current || document.hidden) return;
      const controller = new AbortController();
      request.current = controller;
      let timeout: number | undefined;
      try {
        if (activate) await pendingPause?.catch(() => undefined);
        if (request.current !== controller) return;
        const started = performance.now();
        timeout = window.setTimeout(
          () => controller.abort(),
          gameCatalog.policy.requestTimeoutSeconds * 1000,
        );
        // Scenes wait for an explicit start. A pause checks the household limit
        // without billing the start screen or keeping a guest/native lease alive.
        const next = activate
          ? ((await api('/games/heartbeat', {
              method: 'POST',
              signal: controller.signal,
            })) as GameClock)
          : await releaseLease();
        if (request.current !== controller) return;
        setClock(next);
        const until = started + next.leaseSeconds * 1000;
        if (next.reason || (activate && until <= performance.now()))
          pause(next.reason ?? 'GAME_PAUSED');
        else {
          expiryReason.current =
            next.remainingSeconds <= next.leaseSeconds + 0.05
              ? next.dailyMinutes * 60 - next.dailySeconds <=
                next.sessionMinutes * 60 - next.sessionSeconds
                ? 'GAME_DAILY_LIMIT'
                : 'GAME_SESSION_LIMIT'
              : 'GAME_PAUSED';
          deadline.current = activate ? until : 0;
          setReady(activate);
          setPaused(false);
          setReason('');
        }
      } catch (error) {
        // WebKit also rejects an in-flight renewal just before pagehide.
        // Do not chain a second network request into the closing document.
        if (request.current === controller)
          pause(
            controller.signal.aborted
              ? 'MAC_UNREACHABLE'
              : error instanceof Error
                ? error.message
                : 'MAC_UNREACHABLE',
            isNativeApp(),
          );
      } finally {
        window.clearTimeout(timeout);
        if (request.current === controller) request.current = null;
      }
    },
    [pause],
  );
  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    queueMicrotask(() => {
      if (disposed) return;
      setReady(false);
      setPaused(true);
      setReason('');
      void sync(!manualStart);
    });
    const renew = window.setInterval(() => {
      if (deadline.current && !document.hidden) void sync(true);
    }, gameCatalog.policy.heartbeatSeconds * 1000);
    const check = window.setInterval(() => {
      if (deadline.current && performance.now() >= deadline.current) pause(expiryReason.current);
    }, 100);
    // A closing WebKit document can no longer issue a same-origin fetch.
    // Stop renewals and let its bounded grant expire. Explicit pause still releases immediately.
    const unsubscribe = onPlaybackInterruption(() => pause('GAME_PAUSED', isNativeApp()));
    return () => {
      disposed = true;
      request.current?.abort();
      request.current = null;
      deadline.current = 0;
      window.clearInterval(renew);
      window.clearInterval(check);
      unsubscribe();
      void releaseLease().catch(() => undefined);
    };
  }, [enabled, manualStart, pause, sync]);
  return {
    clock,
    paused: enabled && paused,
    ready: enabled && ready,
    reason,
    resume: () => sync(!manualStart),
    activate: () => sync(true),
    pause,
    suspend,
  };
}
