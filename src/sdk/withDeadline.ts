// SDK getters can hang forever (or throw synchronously) instead of
// rejecting, so each call gets a deadline and degrades to null. Shared by
// lookup history (ADR-0011) and reading-companion notes (ADR-0013): a
// missing piece of context is stored as NULL, never an error.

import type {APIResponse, Logger} from './types';
import {unwrap} from './unwrap';

export const callWithDeadline = async <T>(
  tag: string,
  name: string,
  call: () => Promise<APIResponse<T>>,
  timeoutMs: number,
  logger: Pick<Logger, 'log'>,
): Promise<T | null> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timed out')), timeoutMs);
  });
  try {
    return await Promise.race([
      Promise.resolve().then(call).then(r => unwrap(r, name)),
      deadline,
    ]);
  } catch (e) {
    logger.log(`[${tag}] ${name} unavailable: ${(e as Error).message}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
};
