import { SafeAreaProvider } from 'react-native-safe-area-context'
import { CarpasProvider } from './src/data/CarpasProvider'
import { WorkspaceProvider } from './src/data/WorkspaceProvider'
import { NativeApp } from './src/ui/NativeApp'

export default function App() {
  return <SafeAreaProvider><CarpasProvider><WorkspaceProvider><NativeApp /></WorkspaceProvider></CarpasProvider></SafeAreaProvider>
}
