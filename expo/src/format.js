/** `12 345 км` с обычными пробелами, как `fmtKm` на сайте. */
export function fmtKm(n) {
  const v = Number.isFinite(Number(n)) ? Math.max(0, Math.round(Number(n))) : 0
  return `${String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} км`
}

/** Российский номер для показа, как `displayRuPhone` на сайте: +7 999 765 43 21. */
export function displayRuPhone(raw) {
  let d = String(raw ?? '').replace(/\D/g, '')
  if (!d) return ''
  if (d.startsWith('8')) d = `7${d.slice(1)}`
  if (d.startsWith('7')) d = d.slice(1)
  d = d.slice(0, 10)
  if (!d) return ''
  const parts = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 8), d.slice(8, 10)].filter(Boolean)
  return `+7 ${parts.join(' ')}`
}
