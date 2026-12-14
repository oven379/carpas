import { SymbolView as NativeSymbolView } from 'expo-symbols'

/**
 * SF Symbols (iOS) → Material Symbols (Android). На Android `expo-symbols` не знает имён SF Symbols и без
 * соответствия рисует пустое место, поэтому каждое имя, которое используется в приложении, должно быть здесь.
 */
const ANDROID = {
  bell: 'notifications',
  calendar: 'calendar_today',
  'camera.fill': 'photo_camera',
  car: 'directions_car',
  'car.fill': 'directions_car',
  'car.side': 'directions_car',
  checkmark: 'check',
  'checkmark.circle': 'check_circle',
  'chevron.down': 'expand_more',
  'chevron.up': 'expand_less',
  'chevron.left': 'chevron_left',
  'chevron.right': 'chevron_right',
  'chevron.up.chevron.down': 'unfold_more',
  clock: 'schedule',
  doc: 'description',
  'doc.on.doc': 'content_copy',
  'doc.text': 'description',
  'envelope.fill': 'mail',
  'exclamationmark.circle': 'error',
  eye: 'visibility',
  'eye.slash': 'visibility_off',
  garage: 'garage',
  'gauge.with.dots.needle.33percent': 'speed',
  gearshape: 'settings',
  'info.circle': 'info',
  magnifyingglass: 'search',
  pencil: 'edit',
  'phone.fill': 'call',
  photo: 'image',
  'photo.on.rectangle': 'photo_library',
  plus: 'add',
  qrcode: 'qr_code_2',
  'rectangle.portrait.and.arrow.right': 'logout',
  'square.and.arrow.up': 'share',
  trash: 'delete',
  'wrench.and.screwdriver': 'build',
  xmark: 'close',
}

/** `SymbolView` с именами SF Symbols, который рисует иконку и на Android. */
export function SymbolView({ name, ...props }) {
  const resolved = typeof name === 'string' ? { ios: name, android: ANDROID[name] || 'help', web: ANDROID[name] || 'help' } : name
  return <NativeSymbolView name={resolved} {...props} />
}
