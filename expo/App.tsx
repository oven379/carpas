import { SafeAreaProvider } from 'react-native-safe-area-context'
import { CarpasProvider } from './src/data/CarpasProvider'
import { NativeApp } from './src/ui/NativeApp'

export default function App() {
  return <SafeAreaProvider><CarpasProvider><NativeApp /></CarpasProvider></SafeAreaProvider>
}
