'use client';

import { useSyncExternalStore } from 'react';
import { isTesterBrowser } from './tester-browser';

const subscribe = () => () => {};

/** Private tester mode in client components (false on the server and during hydration, then the cookie). */
export function useTesterMode(): boolean {
  return useSyncExternalStore(subscribe, isTesterBrowser, () => false);
}
