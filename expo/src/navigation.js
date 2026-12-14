import { useRouter } from 'expo-router'
import { useCallback } from 'react'
import { useSession } from './session'

/**
 * «Назад», который не падает, если экран открыт первым (ссылкой, из пуша, после перезапуска):
 * тогда вместо возврата открываем `fallback`.
 */
export function useGoBack(fallback) {
  const router = useRouter()
  const key = JSON.stringify(fallback)
  return useCallback(() => {
    if (router.canGoBack()) router.back()
    else router.replace(JSON.parse(key))
  }, [router, key])
}

/** Открывает нативный вход, убрав экраны гаража из стека. */
export function resetToLogin(router) {
  if (router.canDismiss()) router.dismissAll()
  router.replace('/login')
}

/**
 * Экран не для этой роли (CRM у владельца, гараж у сервиса — по ссылке или пушу):
 * сессию не трогаем, открываем домашний экран роли — его выбирает `app/index.js`.
 */
export function useRoleHome() {
  const router = useRouter()
  return useCallback(() => {
    if (router.canDismiss()) router.dismissAll()
    router.replace('/')
  }, [router])
}

/** Выход или истёкшая сессия (401): чистим сессию и открываем вход. */
export function useToLogin() {
  const router = useRouter()
  const { clearSession } = useSession()
  return useCallback(() => {
    clearSession()
    resetToLogin(router)
  }, [clearSession, router])
}
