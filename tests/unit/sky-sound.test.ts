import { afterEach, expect, it, vi } from 'vitest';
import { Speaker } from '../../src/sky/ports';
import { sound, voice } from '../../src/sky/course';

function nativeSpeaker() {
  const postMessage = vi.fn<(message: object) => Promise<boolean>>().mockResolvedValue(true);
  vi.stubGlobal('window', {
    __lovePinyinIOS: true,
    webkit: { messageHandlers: { learning: { postMessage } } },
  });
  const speaker = new Speaker();
  speaker.unlock();
  expect(postMessage).not.toHaveBeenCalled();
  return { speaker, postMessage };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('waits for native completion between guidance and standard audio, independently of effects', async () => {
  const { speaker, postMessage } = nativeSpeaker();
  const intro = voice('sky_firstflight');
  speaker.effect('start');
  let finish!: (ok: boolean) => void;
  postMessage.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  const playing = speaker.play([intro, sound('a')]);
  expect(postMessage.mock.calls).toEqual([
    [{ version: 1, operation: 'skyEffect', event: 'start' }],
    [{ version: 1, operation: 'skyPlay', clip: intro }],
  ]);
  finish(true);
  await playing;
  expect(postMessage).toHaveBeenLastCalledWith({
    version: 1,
    operation: 'skyPlay',
    clip: 'audio/original-audio-final-a',
  });
});

it('discards the remaining queue even if completion raced with a pause and replay', async () => {
  const { speaker, postMessage } = nativeSpeaker();
  const stale = speaker.play([sound('a'), sound('o')]);
  speaker.stop();
  await Promise.all([stale, speaker.play([sound('e')])]);
  expect(postMessage.mock.calls).toEqual([
    [{ version: 1, operation: 'skyPlay', clip: sound('a') }],
    [{ version: 1, operation: 'skyStop' }],
    [{ version: 1, operation: 'skyPlay', clip: sound('e') }],
  ]);
});

it('reports native interruption to the flight and allows a fresh attempt', async () => {
  const { speaker, postMessage } = nativeSpeaker();
  postMessage.mockRejectedValueOnce(new Error('AUDIO_INTERRUPTED'));
  await expect(speaker.play([sound('a'), sound('o')])).rejects.toThrow('AUDIO_INTERRUPTED');
  await speaker.play([sound('a')]);
  expect(postMessage).toHaveBeenCalledTimes(2);
});

it('stops a prompt when the native player cannot confirm that a clip finished', async () => {
  const { speaker, postMessage } = nativeSpeaker();
  postMessage.mockResolvedValueOnce(false);
  await expect(speaker.play([voice('sky_chase'), sound('o')])).rejects.toThrow('Audio unavailable');
  expect(postMessage).toHaveBeenCalledTimes(1);
});
