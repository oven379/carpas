import * as Clipboard from 'expo-clipboard'
import QRCode from 'qrcode'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Share, Text, View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { ownerCarApi } from '../../api'
import { siteUrl } from '../../config'
import { colors } from '../../theme'
import { ErrorText, Muted, Sheet } from '../sheet'
import { Button, LinkButton } from '../ui'

/** «Поделиться историей»: публичная ссылка /share/:token, системное меню «Поделиться», отключение ссылки. */
export function ShareSheet({ visible, token, carId, onClose, onToast }) {
  const [state, setState] = useState({ loading: false, error: false, share: null })
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: false }))
    try {
      const shares = await ownerCarApi.shares(token, carId)
      setState({ loading: false, error: false, share: shares.find((s) => !s.revokedAt) || null })
    } catch {
      setState({ loading: false, error: true, share: null })
    }
  }, [token, carId])

  useEffect(() => {
    if (visible) {
      setActionError('')
      load()
    }
  }, [visible, load])

  const { loading, error, share } = state
  const url = share ? siteUrl(`/share/${share.token}`) : ''

  const shareLink = async () => {
    if (busy) return
    setBusy(true)
    setActionError('')
    try {
      const next = share || (await ownerCarApi.createShare(token, carId))
      setState((s) => ({ ...s, share: next }))
      const link = siteUrl(`/share/${next.token}`)
      await Share.share({ message: link, url: link })
    } catch {
      setActionError('Не получилось создать ссылку. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return undefined
    const t = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(t)
  }, [copied])

  // Уведомление экрана скрыто под шторкой, поэтому подтверждение — на самой кнопке.
  const copy = async () => {
    await Clipboard.setStringAsync(url)
    setCopied(true)
  }

  const revoke = async () => {
    if (busy) return
    setBusy(true)
    setActionError('')
    try {
      await ownerCarApi.revokeShare(token, share.token)
      setState((s) => ({ ...s, share: null }))
      onToast?.('Ссылка отключена')
    } catch {
      setActionError('Не получилось отключить ссылку. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet visible={visible} title="Поделиться историей" closeDisabled={busy} onClose={onClose}>
      {loading ? (
        <Muted>Загружаем…</Muted>
      ) : error ? (
        <View style={{ gap: 8 }}>
          <Muted>Не получилось загрузить данные.</Muted>
          <LinkButton title="Попробовать снова" onPress={load} />
        </View>
      ) : (
        <>
          <Muted>
            Ссылка откроет историю автомобиля любому, у кого она есть, например покупателю: даты, пробег, работы и фото. VIN,
            госномер и контакты остаются скрытыми. Отключить ссылку можно в любой момент.
          </Muted>
          {share ? (
            <Text selectable style={{ fontSize: 14, color: colors.textSecondary, fontFamily: 'Menlo' }}>
              {url}
            </Text>
          ) : null}
          <ErrorText>{actionError}</ErrorText>
          <View style={{ gap: 10 }}>
            <Button title={share ? 'Поделиться ссылкой' : 'Создать ссылку и поделиться'} busy={busy} onPress={shareLink} />
            {share ? (
              <Button
                title={copied ? 'Ссылка скопирована' : 'Скопировать ссылку'}
                icon={copied ? 'checkmark' : undefined}
                variant="ghost"
                disabled={busy}
                onPress={copy}
              />
            ) : null}
            {share ? <Button title="Отключить ссылку" variant="danger" disabled={busy} onPress={revoke} /> : null}
          </View>
        </>
      )}
    </Sheet>
  )
}

/** QR-код для сервиса: код действует 15 минут, затем предлагаем новый. */
const OWNER_QR = {
  title: 'QR-код для сервиса',
  hint: 'Покажите код сервису: он отсканирует его и сразу добавит авто к себе, а вы станете его клиентом. Код действует 15 минут.',
  label: 'QR-код авто для сервиса',
}

/** QR владельца для сервиса; `create` и `copy` подменяют его QR сервиса для клиента. */
export function QrSheet({ visible, token, carId, onClose, create, copy = OWNER_QR }) {
  const [state, setState] = useState({ loading: false, error: false, invite: null })
  const [now, setNow] = useState(() => Date.now())

  const load = useCallback(async () => {
    setState({ loading: true, error: false, invite: null })
    try {
      setState({ loading: false, error: false, invite: await (create || ownerCarApi.createQr)(token, carId) })
    } catch {
      setState({ loading: false, error: true, invite: null })
    }
  }, [token, carId, create])

  useEffect(() => {
    if (visible) load()
  }, [visible, load])

  const { loading, error, invite } = state
  useEffect(() => {
    if (!invite) return undefined
    const t = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(t)
  }, [invite])
  const expired = invite ? Date.parse(invite.expiresAt) <= now : false

  const [svg, setSvg] = useState('')
  const value = useMemo(() => (invite ? siteUrl(`/qr/${invite.token}`) : ''), [invite])
  useEffect(() => {
    let alive = true
    setSvg('')
    if (!value) return undefined
    QRCode.toString(value, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
      .then((xml) => alive && setSvg(xml))
      .catch(() => alive && setSvg(''))
    return () => {
      alive = false
    }
  }, [value])

  return (
    <Sheet visible={visible} title={copy.title} onClose={onClose}>
      {loading ? (
        <Muted>Готовим код…</Muted>
      ) : error ? (
        <View style={{ gap: 8 }}>
          <Muted>Не получилось создать код.</Muted>
          <LinkButton title="Попробовать снова" onPress={load} />
        </View>
      ) : invite ? (
        <>
          <Muted>{copy.hint}</Muted>
          {expired ? (
            <View style={{ gap: 10, alignItems: 'flex-start' }}>
              <Muted>Код устарел.</Muted>
              <Button title="Показать новый" onPress={load} />
            </View>
          ) : (
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel={copy.label}
              style={{ alignSelf: 'center', width: 260, height: 260, padding: 12, borderRadius: 16, backgroundColor: '#fff' }}
            >
              {svg ? <SvgXml xml={svg} width="100%" height="100%" /> : null}
            </View>
          )}
        </>
      ) : null}
    </Sheet>
  )
}
