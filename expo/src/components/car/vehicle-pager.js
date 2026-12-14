import { useEffect, useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { colors } from '../../theme'
import { IconButton } from '../ui'

/** Сколько ждать конца анимации `scrollTo`, если iOS не прислал `onMomentumScrollEnd`. */
const SETTLE_FALLBACK_MS = 450

/**
 * Авто клиента листаются свайпом — как переключатель `carLight__vehicleSwitcher` сайта:
 * стрелки по краям фото, по кругу. `renderPage(item, { arrows })` рисует страницу,
 * стрелки кладутся поверх фото; `onChange(index)` — когда страница остановилась.
 *
 * Круг без рывка: по краям лежат копии соседних авто ([последнее, …все…, первое]).
 * С последнего авто листаем вперёд на копию первого и после остановки незаметно встаём на настоящее первое.
 * Смещение задаётся только при первом показе: если менять его пропсом, iOS обрывает анимацию.
 */
export function VehiclePager({ items, index, onChange, renderPage }) {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  const count = items.length
  const loop = count > 1
  const pages = loop ? [items[count - 1], ...items, items[0]] : items
  const toPage = (i) => (loop ? i + 1 : i)

  const shown = useRef(index) // авто, о котором уже сообщили через onChange
  const page = useRef(toPage(index)) // страница, к которой едем или на которой стоим
  const initialX = useRef(null)
  const fallback = useRef(null)
  if (width && initialX.current === null) initialX.current = toPage(index) * width

  // Индекс сменили снаружи (не этим пейджером) — встаём на место без анимации.
  useEffect(() => {
    if (!width || index === shown.current) return
    shown.current = index
    page.current = toPage(index)
    ref.current?.scrollTo({ x: page.current * width, animated: false })
  }, [index, width])

  useEffect(() => () => clearTimeout(fallback.current), [])

  const settle = (x) => {
    clearTimeout(fallback.current)
    if (!width) return
    let pos = Math.round(x / width)
    if (loop && (pos === 0 || pos === count + 1)) {
      // Стоим на копии — переносимся на настоящую страницу того же авто.
      pos = pos === 0 ? count : 1
      ref.current?.scrollTo({ x: pos * width, animated: false })
    }
    page.current = pos
    const real = loop ? pos - 1 : pos
    if (real === shown.current || !items[real]) return
    shown.current = real
    onChange(real)
  }

  const go = (direction) => {
    if (!width) return
    // Пока предыдущая анимация не закончилась, page уже указывает на цель — следующее нажатие едет дальше.
    let target = page.current + direction
    if (!loop) target = (target + count) % count
    target = Math.max(0, Math.min(pages.length - 1, target))
    page.current = target
    ref.current?.scrollTo({ x: target * width, animated: true })
    clearTimeout(fallback.current)
    fallback.current = setTimeout(() => settle(target * width), SETTLE_FALLBACK_MS)
  }

  const arrows = loop ? (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 8, right: 8, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
    >
      <IconButton icon="chevron.left" background={colors.surface} accessibilityLabel="Предыдущий автомобиль" onPress={() => go(-1)} />
      <IconButton icon="chevron.right" background={colors.surface} accessibilityLabel="Следующий автомобиль" onPress={() => go(1)} />
    </View>
  ) : null

  return (
    // Страницы во всю ширину экрана: соседнее авто въезжает из-за края, как на сайте.
    <View accessibilityLabel="Автомобили клиента" style={{ marginHorizontal: -12 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        <ScrollView
          ref={ref}
          horizontal
          pagingEnabled
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: initialX.current, y: 0 }}
          onScrollBeginDrag={() => clearTimeout(fallback.current)}
          onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.x)}
        >
          {pages.map((item, i) => (
            <View
              key={loop && (i === 0 || i === pages.length - 1) ? `clone-${i}-${item.id}` : String(item.id)}
              style={{ width, paddingHorizontal: 12 }}
              accessibilityElementsHidden={loop && (i === 0 || i === pages.length - 1)}
              importantForAccessibility={loop && (i === 0 || i === pages.length - 1) ? 'no-hide-descendants' : 'auto'}
            >
              {renderPage(item, { arrows })}
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
  )
}
