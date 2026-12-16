import { comparablePhoneDigitsRu, fmtPlateFull, normPlateBase, normPlateRegion, normVin } from './format.js'

/** Все авто строки CRM: текущее, остальные авто клиента и бывшие. */
export function crmRowCars(row) {
  return [row?.car, ...(row?.cars || []), ...(row?.formerCars || [])].filter(Boolean)
}

/** Госномер одной строкой латиницей без пробелов: «Н 021 ОМ 797» и «h021om797» → «H021OM797». */
function plateKey(raw) {
  let out = ''
  for (const ch of String(raw || '')) {
    if (/[\s\-_.]/.test(ch)) continue
    const c = normPlateBase(ch, { maxLen: 1 })
    if (!c) return ''
    out += c
  }
  return out
}

/** Все цифры строки без пересчёта кода страны: «+7 (999) 333-22-11» → «79993332211». */
const rawDigits = (s) => String(s || '').replace(/\D/g, '')

/**
 * Поиск по строке клиента CRM (сайт и приложение): имя, почта, марка и модель — подстрокой;
 * госномер — кириллицей или латиницей, с пробелами или без, частью или целиком;
 * телефон — любой частью цифр, в любом виде («999333», «8 999 333», «+7(999)333»); VIN — частью.
 */
export function matchesCrmQuery(row, query) {
  const q = String(query || '').trim().toLowerCase()
  if (!q) return true
  const cl = row?.client || {}
  const cars = crmRowCars(row)

  const text = [cl.name, cl.phone, cl.email, ...cars.flatMap((c) => [c.make, c.model, c.vin, fmtPlateFull(c.plate, c.plateRegion)])]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  if (text.includes(q)) return true

  // Госномер: только если запрос целиком из «номерных» символов и в нём есть цифра — иначе «мерс» совпал бы с номерами.
  const qPlate = plateKey(q)
  if (qPlate.length >= 2 && /\d/.test(qPlate)) {
    const hit = cars.some((c) => {
      const key = `${normPlateBase(c.plate, { maxLen: 6 })}${normPlateRegion(c.plateRegion, { maxLen: 3 })}`
      return key && key.includes(qPlate)
    })
    if (hit) return true
  }

  // Телефон: запрос из цифр и знаков номера, от трёх цифр.
  const qDigits = rawDigits(q)
  if (qDigits.length >= 3 && /^[\d\s+()\-.]+$/.test(q)) {
    const phones = [cl.phone, ...cars.flatMap((c) => [c.clientPhone, c.ownerPhone, c.ownerAccountPhone])].filter(Boolean)
    const variants = new Set([qDigits, comparablePhoneDigitsRu(q)])
    // «8999…» и «7999…» — тот же номер, что «999…».
    if (/^[78]/.test(qDigits) && qDigits.length > 3) variants.add(qDigits.slice(1))
    const hit = phones.some((p) => {
      const all = rawDigits(p)
      const national = comparablePhoneDigitsRu(p)
      return [...variants].some((v) => v && (all.includes(v) || national.includes(v)))
    })
    if (hit) return true
  }

  const vin = normVin(q)
  return Boolean(vin.length >= 3 && cars.some((c) => normVin(c.vin).includes(vin)))
}
