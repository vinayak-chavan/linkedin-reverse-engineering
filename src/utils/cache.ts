import NodeCache from 'node-cache';
import { config } from '../config/env';

const cache = new NodeCache({
  stdTTL: config.cache.ttlSeconds,
  checkperiod: Math.max(60, Math.floor(config.cache.ttlSeconds / 4)),
  useClones: false,
});

export function getCached<T>(key: string): T | undefined {
  return cache.get<T>(key);
}

export function setCached<T>(key: string, value: T): void {
  cache.set(key, value);
}

export const profileCache = { get: getCached, set: setCached };
