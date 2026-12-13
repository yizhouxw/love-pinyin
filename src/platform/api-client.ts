import { playPinyin } from './product';
import type { Json } from '../domain/learning-api';
import { suggestedDeviceModel } from './device-info';
import { guestApi, isGuest } from './guest';
import { nativeOperation, isNativeApp } from './ios-app';
import { isMacApp } from './mac-app';

// One short-lease owner per game document, including tabs sharing the same cookies.
let gamePage: string | undefined;
let gameSequence = 0;
let macConnection: Promise<void> | undefined;

async function connectMacApp(): Promise<void> {
  const code = await householdApi('/local/pairing-code', { method: 'POST' });
  await householdApi('/pair', {
    method: 'POST',
    body: JSON.stringify({ code: code.code, label: 'Mac 应用', model: 'Mac' }),
  });
}

export async function api(path: string, options: RequestInit = {}): Promise<Json> {
  if (isNativeApp()) {
    options.signal?.throwIfAborted();
    const result = await nativeOperation<Json>('classroom', {
      method: options.method ?? 'GET',
      path,
      payload: options.body ?? '{}',
    });
    options.signal?.throwIfAborted();
    return result;
  }
  if (isGuest()) {
    try {
      return (await guestApi(path, options)) as Json;
    } catch (error) {
      if (error instanceof TypeError) throw new Error('MAC_UNREACHABLE', { cause: error });
      throw error;
    }
  }
  const result = await householdApi(path, options);
  if (path === '/bootstrap' && isMacApp() && !result.paired) {
    macConnection ??= connectMacApp().finally(() => {
      macConnection = undefined;
    });
    await macConnection;
    return householdApi(path, options);
  }
  return result;
}

export async function householdApi(path: string, options: RequestInit = {}): Promise<Json> {
  const headers = new Headers(options.headers);
  if (
    playPinyin &&
    (path.startsWith('/games/') || path === '/sessions' || path.endsWith('/game-settings'))
  ) {
    gamePage ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    headers.set('X-LP-Game-Page', gamePage);
    // A cancelled heartbeat can still reach the server after a newer pause.
    if (path === '/games/heartbeat' || path === '/games/pause')
      headers.set('X-LP-Game-Sequence', String(++gameSequence));
  }
  if (path === '/sessions/current') headers.set('X-LP-Product', playPinyin ? 'play' : 'learn');
  headers.set('X-LP-Device-Model', encodeURIComponent(suggestedDeviceModel()));
  if (options.body) headers.set('Content-Type', 'application/json');
  const csrf = document.cookie
    .split('; ')
    .find((item) => item.startsWith('lp_csrf='))
    ?.split('=')
    .slice(1)
    .join('=');
  if (csrf && options.method && options.method !== 'GET')
    headers.set('X-LP-CSRF', decodeURIComponent(csrf));
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      ...options,
      headers,
      credentials: 'same-origin',
    });
  } catch {
    options.signal?.throwIfAborted();
    throw new Error('MAC_UNREACHABLE');
  }
  if (response.status === 204) return {};
  const body: Json = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = body.detail as { code?: string } | undefined;
    throw new Error(detail?.code ?? `HTTP_${response.status}`);
  }
  return body;
}
