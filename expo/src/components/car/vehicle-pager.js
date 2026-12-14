import { useEffect, useRef, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { colors } from '../../theme'
import { IconButton } from '../ui'

/**
 * Авто клиента листаются свайпом — как переключатель `carLight__vehicleSwitcher` сайта:
 * стрелки по краям фото, по кругу. `renderPage(item, { current, arrows })` рисует страницу,
 * стрелки кладутся поверх фото; `onChange(index)` — когда страница остановилась.
 */
export function VehiclePager({ items, index, onChange, renderPage }) {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  const shown = useRef(index)

  useEffect(() => {
    if (!width || shown.current === index) return
    shown.current = index
    ref.current?.scrollTo({ x: index * width, animated: false })
  }, [index, width])

  const go = (direction) => {
    const next = (index + direction + items.length) % items.length
    shown.current = next
    ref.current?.scrollTo({ x: next * width, animated: true })
    onChange(next)
  }

  const arrows = (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 8, right: 8, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
    >
      <IconButton icon="chevron.left" background={colors.surface} accessibilityLabel="Предыдущий автомобиль" onPress={() => go(-1)} />
      <IconButton icon="chevron.right" background={colors.surface} accessibilityLabel="Следующий автомобиль" onPress={() => go(1)} />
    </View>
  )

  return (
    // Страницы во всю ширину экрана: соседнее авто въезжает из-за края, как на сайте.
    <View accessibilityLabel="Автомобили клиента" style={{ marginHorizontal: -12 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        <ScrollView
          ref={ref}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: index * width, y: 0 }}
          onMomentumScrollEnd={(e) => {
            const next = Math.round(e.nativeEvent.contentOffset.x / width)
            if (next === shown.current || !items[next]) return
            shown.current = next
            onChange(next)
          }}
        >
          {items.map((item, i) => (
            <View key={item.id} style={{ width, paddingHorizontal: 12 }}>
              {renderPage(item, { current: i === index, arrows })}
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
  )
}
