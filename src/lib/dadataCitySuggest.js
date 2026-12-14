import { fetchDadataCitySuggestions as fetchWithToken } from './dadataCity.js'

export function getDadataSuggestToken() {
  return String(import.meta.env.VITE_DADATA_TOKEN || '').trim()
}

/**
 * Подсказки по городам и НП РФ для сайта: ключ из VITE_DADATA_TOKEN.
 * @param {string} query
 * @param {{ signal?: AbortSignal }} [opts]
 * @returns {Promise<string[]>}
 */
export function fetchDadataCitySuggestions(query, { signal } = {}) {
  return fetchWithToken(query, {
    signal,
    token: getDadataSuggestToken(),
    onWarn: import.meta.env.DEV ? (msg) => console.warn(msg) : undefined,
  })
}
