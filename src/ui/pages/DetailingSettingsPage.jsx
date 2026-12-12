import { Plus, Trash2, X } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BackNav,
  Button,
  Card,
  CityComboBox,
  ComboBox,
  Field,
  IconButton,
  Input,
  PhoneRuInput,
  PageLoadSpinner,
  Pill,
  Textarea,
} from '../components.jsx'
import { useRepo, refreshAllClientData } from '../useRepo.js'
import { useDetailing } from '../useDetailing.js'
import { useLogout } from '../useLogout.js'
import { publicDetailingPath } from '../serviceLinkUi.js'
import MediaBannerAvatarBlock from '../MediaBannerAvatarBlock.jsx'
import {
  DETAILING_ITEM_SET,
  DETAILING_SERVICES,
  MAINTENANCE_ITEM_SET,
  MAINTENANCE_SERVICES,
  OFFERED_SERVICE_MAX_LEN,
  dedupeOfferedStrings,
} from '../../lib/serviceCatalogs.js'
import { formatHttpErrorMessage } from '../../api/http.js'
import { createBlurFixRuFreeText } from '../../lib/fixQwertyLayoutToRussian.js'
import { BUSINESS_TYPES } from '../../lib/businessTypes.js'
import {
  BANNER_UPLOAD_SPEC_LINE,
  DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN,
  DETAILING_WORKING_HOURS_MAX_LEN,
  formatPhoneRuInput,
} from '../../lib/format.js'

/** Локальное превью до сохранения: не подменять значением с сервера при фоновом GET /me. */
function isPendingLocalMediaDraft(s) {
  const v = String(s || '').trim()
  if (!v) return false
  const low = v.toLowerCase()
  return low.startsWith('data:') || low.startsWith('blob:')
}

function ServiceGroupSelectAllCheckbox({ items, selectedList, onToggleGroup, groupLabel }) {
  const selectedCount = items.filter((x) => selectedList.includes(x)).length
  const all = items.length > 0 && selectedCount === items.length
  const some = selectedCount > 0 && !all
  const inputRef = useRef(null)
  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = some
  }, [some, all, items.length])
  return (
    <label
      className="svc__selectAllLabel"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      title={all ? 'Снять все в категории' : 'Выбрать все в категории'}
    >
      <input
        ref={inputRef}
        type="checkbox"
        className="svc__selectAllInput"
        checked={all}
        onChange={(e) => {
          e.stopPropagation()
          onToggleGroup(items, e.target.checked)
        }}
        onClick={(e) => e.stopPropagation()}
        aria-label={`Выбрать все: ${groupLabel}`}
      />
    </label>
  )
}

export default function DetailingSettingsPage() {
  const nav = useNavigate()
  const logout = useLogout()
  const r = useRepo()
  const { detailingId, mode, detailing, loading, applyDetailingSnapshot } = useDetailing()
  const [customOfferInput, setCustomOfferInput] = useState('')
  const [showCategoryErrors, setShowCategoryErrors] = useState(false)
  const nextCustomFieldId = useRef(0)

  const [draft, setDraft] = useState(() => ({
    name: '',
    businessType: 'detailing',
    servicesOffered: [],
    customServiceCategories: [],
    phone: '',
    city: '',
    address: '',
    inn: '',
    legalName: '',
    masterName: '',
    warrantyText: '',
    workOrderEnabled: false,
    description: '',
    workingHours: '',
    website: '',
    telegram: '',
    instagram: '',
    logo: '',
    cover: '',
  }))
  /** Только смена аккаунта (id), не каждый новый объект с GET /me — иначе фоновый refetch затирает черновик (режим работы и др.). */
  const detailingHydrateId = detailing ? String(detailing.id) : ''
  useEffect(() => {
    if (!detailing) return
    setDraft({
      name: detailing.name || '',
      businessType: detailing.businessType || 'detailing',
      servicesOffered: Array.isArray(detailing.servicesOffered) ? detailing.servicesOffered : [],
      customServiceCategories: Array.isArray(detailing.customServiceCategories)
        ? detailing.customServiceCategories.map((category, index) => ({
          id: String(index),
          title: category.title || '',
          services: (category.services || []).map((title, serviceIndex) => ({
            id: `${index}-${serviceIndex}`,
            title,
          })),
        }))
        : [],
      phone: formatPhoneRuInput(detailing.phone || ''),
      city: detailing.city || '',
      address: detailing.address || '',
      inn: detailing.inn || '',
      legalName: detailing.legalName || '',
      masterName: detailing.masterName || '',
      warrantyText: detailing.warrantyText || '',
      workOrderEnabled: Boolean(detailing.workOrderEnabled),
      description: detailing.description || '',
      workingHours: String(detailing.workingHours ?? detailing.working_hours ?? '').trim() || '',
      website: detailing.website || '',
      telegram: detailing.telegram || '',
      instagram: detailing.instagram || '',
      logo: detailing.logo || '',
      cover: detailing.cover || '',
    })
  }, [detailingHydrateId]) // eslint-disable-line react-hooks/exhaustive-deps -- только id: иначе любой refetch /me затирает форму

  /** Логотип/обложка с API после PATCH или фонового GET /me — не затираем несохранённый data: из превью загрузки. */
  useEffect(() => {
    if (!detailing) return
    const logo = detailing.logo || ''
    const cover = detailing.cover || ''
    setDraft((d) => {
      const nextLogo = isPendingLocalMediaDraft(d.logo) ? d.logo : logo
      const nextCover = isPendingLocalMediaDraft(d.cover) ? d.cover : cover
      if (d.logo === nextLogo && d.cover === nextCover) return d
      return { ...d, logo: nextLogo, cover: nextCover }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- достаточно id и строк URL; весь `detailing` лишние циклы
  }, [detailingHydrateId, detailing?.cover, detailing?.logo])

  const catalogOfferSet = useMemo(() => new Set([...DETAILING_ITEM_SET, ...MAINTENANCE_ITEM_SET]), [])

  if (mode !== 'detailing' || !detailingId) return <Navigate to="/garage" replace />
  if (loading) {
    return (
      <div className="container muted pageLoadSpinner--centerBlock" style={{ padding: '24px 0' }}>
        <PageLoadSpinner />
      </div>
    )
  }
  if (!detailing) return <Navigate to="/garage" replace />
  const publicPath = publicDetailingPath(detailing ? { ...detailing, id: detailingId } : { id: detailingId })

  function toggleService(item) {
    const v = String(item || '').trim()
    if (!v) return
    setDraft((d) => {
      const cur = Array.isArray(d.servicesOffered) ? d.servicesOffered : []
      const has = cur.includes(v)
      const next = has ? cur.filter((x) => x !== v) : [...cur, v]
      return { ...d, servicesOffered: next }
    })
  }

  function addCustomOfferedLine() {
    const s = String(customOfferInput || '')
      .trim()
      .slice(0, DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN)
    if (!s) return
    setDraft((d) => {
      const cur = Array.isArray(d.servicesOffered) ? d.servicesOffered : []
      return { ...d, servicesOffered: dedupeOfferedStrings([...cur, s], OFFERED_SERVICE_MAX_LEN) }
    })
    setCustomOfferInput('')
  }

  function removeOfferedLine(label) {
    const v = String(label || '').trim()
    if (!v) return
    setDraft((d) => ({
      ...d,
      servicesOffered: (Array.isArray(d.servicesOffered) ? d.servicesOffered : []).filter((x) => x !== v),
    }))
  }

  const customOffersOnly = (Array.isArray(draft.servicesOffered) ? draft.servicesOffered : []).filter(
    (s) => !catalogOfferSet.has(s),
  )

  function focusCustomCategoryControl(id) {
    requestAnimationFrame(() => document.getElementById(id)?.focus())
  }

  function newCustomField() {
    nextCustomFieldId.current += 1
    return { id: `new-${nextCustomFieldId.current}`, title: '' }
  }

  function addCustomCategory() {
    const category = { ...newCustomField(), services: [newCustomField()] }
    setDraft((d) => ({
      ...d,
      customServiceCategories: [...d.customServiceCategories, category],
    }))
    focusCustomCategoryControl(`det-category-${category.id}`)
  }

  function removeCustomCategory(id) {
    setDraft((d) => ({
      ...d,
      customServiceCategories: d.customServiceCategories.filter((category) => category.id !== id),
    }))
    focusCustomCategoryControl('det-add-category')
  }

  function updateCustomCategory(id, update) {
    setDraft((d) => ({
      ...d,
      customServiceCategories: d.customServiceCategories.map((category) =>
        category.id === id ? update(category) : category,
      ),
    }))
  }

  function addServiceToCategory(categoryId) {
    const service = newCustomField()
    updateCustomCategory(categoryId, (category) => ({
      ...category,
      services: [...category.services, service],
    }))
    focusCustomCategoryControl(`det-service-${service.id}`)
  }

  function updateCategoryService(categoryId, serviceId, title) {
    updateCustomCategory(categoryId, (category) => ({
      ...category,
      services: category.services.map((service) => service.id === serviceId ? { ...service, title } : service),
    }))
  }

  function removeServiceFromCategory(category, serviceIndex) {
    const serviceId = category.services[serviceIndex].id
    const nextService = category.services[serviceIndex + 1] ?? category.services[serviceIndex - 1]
    updateCustomCategory(category.id, (current) => ({
      ...current,
      services: current.services.filter((service) => service.id !== serviceId),
    }))
    focusCustomCategoryControl(nextService ? `det-service-${nextService.id}` : `det-add-service-${category.id}`)
  }


  return (
    <div className="container">
      <div className="row spread gap">
        <div>
          <div className="breadcrumbs">
            <span>Кабинет</span>
            <span> / </span>
            <span>Компания</span>
          </div>
          <div id="detailing-settings-intro" className="row gap wrap" style={{ alignItems: 'center' }}>
            <BackNav
              fallbackTo={detailing.profileCompleted === false ? '/auth' : '/detailing'}
              title={detailing.profileCompleted === false ? 'К выбору входа' : 'Назад'}
            />
            <h1 className="h1" style={{ margin: 0 }}>
              Настройки компании
            </h1>
          </div>
          {detailing.profileCompleted === false ? (
            <p className="muted small">
              Для первого входа укажите название, телефон, город, адрес, режим работы и хотя бы одну услугу.
            </p>
          ) : null}
        </div>
        <div className="row gap wrap" style={{ alignItems: 'center' }}>
          <Link className="btn" data-variant="outline" to={publicPath}>
            Предпросмотр
          </Link>
        </div>
      </div>

      <Card className="card pad detailingSettings__card">
        <section className="detailingSettings__section" aria-labelledby="company-media-title">
          <h2 className="h2" id="company-media-title">Логотип и баннер</h2>
          <MediaBannerAvatarBlock
            variant="detailing"
            avatarLabel="Логотип"
            bannerLabel="Баннер"
            bannerUrl={draft.cover}
            avatarUrl={draft.logo}
            onBannerUrl={(url) => setDraft((d) => ({ ...d, cover: url }))}
            onAvatarUrl={(url) => setDraft((d) => ({ ...d, logo: url }))}
            placeholderEmail={String(detailing?.email || '').trim()}
            placeholderFallback={String(draft.name || detailing.name || '').trim()}
            avatarEmptyHint="Загрузить логотип"
            bannerEmptyHint="Загрузить баннер"
            bannerSpecHint={BANNER_UPLOAD_SPEC_LINE}
            showPhotoUploadHints={false}
            avatarRemoveLabel="Убрать логотип"
            bannerRemoveLabel="Убрать обложку"
          />
        </section>

        <div className="formGrid detailingSettings__fields">
          <h2 className="h2 field--full">Данные компании</h2>
          <Field label="Название" insetLabel>
            <Input
              className="input"
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              autoComplete="organization"
            />
          </Field>
          <Field label="Тип бизнеса">
            <select
              className="input"
              value={draft.businessType || 'detailing'}
              onChange={(e) => setDraft((d) => ({ ...d, businessType: e.target.value }))}
            >
              {BUSINESS_TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Телефон" insetLabel>
            <PhoneRuInput
              value={draft.phone}
              onChange={(e) => setDraft((d) => ({ ...d, phone: formatPhoneRuInput(e.target.value) }))}
              onBlur={() => setDraft((d) => ({ ...d, phone: formatPhoneRuInput(d.phone) }))}
              placeholder="999 999 00 00"
              autoComplete="tel"
            />
          </Field>
          <div className="field serviceHint__fieldWrap" id="detailing-settings-city">
            <Field
              label="Город" insetLabel
            >
              <CityComboBox value={draft.city} maxItems={20} onChange={(v) => setDraft((d) => ({ ...d, city: v }))} />
            </Field>
          </div>
          <Field
            label="Адрес" insetLabel
            hint={detailing.profileCompleted === false ? 'Обязательно при первой настройке' : undefined}
          >
            <Input
              className="input"
              value={draft.address}
              onChange={(e) => setDraft((d) => ({ ...d, address: e.target.value }))}
              onBlur={createBlurFixRuFreeText((next) => setDraft((d) => ({ ...d, address: next })))}
              autoComplete="street-address"
            />
          </Field>
          <Field
            className="field--full"
            label="Режим работы"
            hint={detailing.profileCompleted === false ? 'Обязательно при первой настройке' : undefined}
          >
            <Textarea
              className="textarea"
              rows={2}
              maxLength={DETAILING_WORKING_HOURS_MAX_LEN}
              value={draft.workingHours}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  workingHours: String(e.target.value).slice(0, DETAILING_WORKING_HOURS_MAX_LEN),
                }))
              }
              onBlur={createBlurFixRuFreeText((next) =>
                setDraft((d) => ({
                  ...d,
                  workingHours: String(next).slice(0, DETAILING_WORKING_HOURS_MAX_LEN),
                })),
              )}
            />
          </Field>
          <Field className="field--full" label="Описание">
            <Textarea
              className="textarea"
              rows={4}
              value={draft.description}
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
              onBlur={createBlurFixRuFreeText((next) => setDraft((d) => ({ ...d, description: next })))}
            />
          </Field>
          <Field label="Сайт">
            <Input
              className="input"
              value={draft.website}
              onChange={(e) => setDraft((d) => ({ ...d, website: e.target.value }))}
              inputMode="url"
            />
          </Field>
          <Field label="Telegram">
            <Input
              className="input"
              value={draft.telegram}
              onChange={(e) => setDraft((d) => ({ ...d, telegram: e.target.value }))}
            />
          </Field>
          <Field label="Instagram">
            <Input
              className="input"
              value={draft.instagram}
              onChange={(e) => setDraft((d) => ({ ...d, instagram: e.target.value }))}
            />
          </Field>
          <h2 className="h2 field--full detailingSettings__sectionHeading">Услуги</h2>
          <div className="field field--full">
            <div className="detailingCustomOfferRow">
              <Input
                className="input"
                value={customOfferInput}
                maxLength={DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN}
                onChange={(e) =>
                  setCustomOfferInput(
                    String(e.target.value).slice(0, DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN),
                  )
                }
                onBlur={createBlurFixRuFreeText((next) =>
                  setCustomOfferInput(String(next).slice(0, DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN)),
                )}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addCustomOfferedLine()
                  }
                }}
                placeholder="Название своей услуги"
                aria-label="Название своей услуги"
                aria-describedby="detailing-custom-offer-hint"
                autoComplete="off"
              />
              <button
                type="button"
                className="btn detailingCustomOfferAddBtn"
                data-variant="outline"
                aria-label="Добавить услугу"
                onClick={addCustomOfferedLine}
              >
                +
              </button>
            </div>
            <p className="field__hint" id="detailing-custom-offer-hint">
              До {DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN} символов.
            </p>
            {customOffersOnly.length ? (
              <div className="row gap wrap" style={{ marginTop: 10 }}>
                {customOffersOnly.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="pill"
                    data-tone="neutral"
                    title="Убрать из списка"
                    onClick={() => removeOfferedLine(s)}
                  >
                    {s}
                    <span aria-hidden="true"> ×</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <section className="field field--full detCustomCategories" aria-labelledby="det-custom-categories">
            <h3 id="det-custom-categories" className="field__label detCustomCategories__title">Свои категории услуг</h3>
            {draft.customServiceCategories.map((category, categoryIndex) => (
              <div
                key={category.id}
                className="detCustomCat"
                role="group"
                aria-label={category.title.trim() || `Категория ${categoryIndex + 1}`}
              >
                <div className="detCustomCat__row">
                  <Field
                    label="Название категории"
                    insetLabel
                    error={showCategoryErrors && !category.title.trim() && category.services.some((service) => service.title.trim())
                      ? 'Укажите название категории, чтобы сохранить её услуги.'
                      : undefined}
                  >
                    <Input
                      id={`det-category-${category.id}`}
                      value={category.title}
                      maxLength={60}
                      onChange={(e) => {
                        const title = e.target.value
                        updateCustomCategory(category.id, (current) => ({ ...current, title }))
                      }}
                    />
                  </Field>
                  <IconButton
                    variant="danger"
                    label="Удалить категорию"
                    onClick={() => removeCustomCategory(category.id)}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </IconButton>
                </div>
                {category.services.map((service, index) => (
                  <div className="detCustomCat__row" key={service.id}>
                    <Field label="Название услуги" insetLabel>
                      <Input
                        id={`det-service-${service.id}`}
                        aria-label={`Название услуги ${index + 1}`}
                        value={service.title}
                        maxLength={DETAILING_CUSTOM_OFFER_INPUT_MAX_LEN}
                        onChange={(e) => updateCategoryService(category.id, service.id, e.target.value)}
                      />
                    </Field>
                    <IconButton label={`Удалить услугу ${index + 1}`} onClick={() => removeServiceFromCategory(category, index)}>
                      <X size={16} aria-hidden="true" />
                    </IconButton>
                  </div>
                ))}
                <Button
                  id={`det-add-service-${category.id}`}
                  className="detCustomCat__add"
                  variant="text"
                  onClick={() => addServiceToCategory(category.id)}
                >
                  <Plus size={18} aria-hidden="true" />
                  Добавить услугу
                </Button>
              </div>
            ))}
            <Button
              id="det-add-category"
              className="detCustomCat__add"
              variant="secondary"
              onClick={addCustomCategory}
            >
              <Plus size={18} aria-hidden="true" />
              Добавить категорию
            </Button>
          </section>

          <div className="field field--full serviceHint__fieldWrap" id="detailing-settings-services">
            <div className="field__top serviceHint__fieldTop">
              <span className="field__label">Каталог услуг</span>
            </div>
            <p className="muted small" style={{ margin: '0 0 8px' }}>
              Детейлинг
            </p>
            <div className="svc svc--compact">
              {DETAILING_SERVICES.map((g) => {
                const items = Array.isArray(g.items) ? g.items : []
                const selected = items.filter((x) => draft.servicesOffered.includes(x)).length
                return (
                  <details key={`d-${g.group}`} className="svc__group" open={selected > 0}>
                    <summary className="svc__title">
                      <span>{g.group}</span>
                      <span className="svc__count">{selected ? `${selected}/${items.length}` : `${items.length}`}</span>
                    </summary>
                    <div className="svc__grid">
                      {items.map((it) => {
                        const checked = draft.servicesOffered.includes(it)
                        return (
                          <label key={it} className="svc__item">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleService(it)}
                            />
                            <span>{it}</span>
                          </label>
                        )
                      })}
                    </div>
                  </details>
                )
              })}
            </div>
            <p className="muted small" style={{ margin: '14px 0 8px' }}>
              ТО и ремонт
            </p>
            <div className="svc svc--compact">
              {MAINTENANCE_SERVICES.map((g) => {
                const items = Array.isArray(g.items) ? g.items : []
                const selected = items.filter((x) => draft.servicesOffered.includes(x)).length
                return (
                  <details key={`m-${g.group}`} className="svc__group" open={selected > 0}>
                    <summary className="svc__title">
                      <span>{g.group}</span>
                      <span className="svc__count">{selected ? `${selected}/${items.length}` : `${items.length}`}</span>
                    </summary>
                    <div className="svc__grid">
                      {items.map((it) => {
                        const checked = draft.servicesOffered.includes(it)
                        return (
                          <label key={it} className="svc__item">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleService(it)}
                            />
                            <span>{it}</span>
                          </label>
                        )
                      })}
                    </div>
                  </details>
                )
              })}
            </div>
          </div>
          <h2 className="h2 field--full detailingSettings__sectionHeading">Документы сервиса</h2>
          <div className="field field--full">
            <label className="detailingSettings__checkRow" htmlFor="detailing-settings-work-order">
              <input
                id="detailing-settings-work-order"
                type="checkbox"
                className="detailingSettings__checkInput"
                checked={draft.workOrderEnabled}
                onChange={(e) => setDraft((d) => ({ ...d, workOrderEnabled: e.target.checked }))}
              />
              <span>
                <span className="field__label">Заказ-наряд</span>
                <span className="muted small" style={{ display: 'block' }}>
                  Поля заказ-наряда в визите (мастер-приёмщик, причина обращения, работы и запчасти с ценами, гарантия) и печать ЗН в PDF
                </span>
              </span>
            </label>
          </div>
          {draft.workOrderEnabled ? (
            <>
              <Field label="ИНН / ОГРНИП">
                <Input
                  className="input"
                  value={draft.inn}
                  maxLength={30}
                  onChange={(e) => setDraft((d) => ({ ...d, inn: e.target.value }))}
                />
              </Field>
              <Field label="Юридическое название" hint="ИП / ООО — выводится в шапке заказ-наряда">
                <Input
                  className="input"
                  value={draft.legalName}
                  maxLength={255}
                  onChange={(e) => setDraft((d) => ({ ...d, legalName: e.target.value }))}
                  onBlur={createBlurFixRuFreeText((next) => setDraft((d) => ({ ...d, legalName: next })))}
                />
              </Field>
              <Field label="Мастер-приёмщик (по умолчанию)">
                <Input
                  className="input"
                  value={draft.masterName}
                  maxLength={255}
                  onChange={(e) => setDraft((d) => ({ ...d, masterName: e.target.value }))}
                  onBlur={createBlurFixRuFreeText((next) => setDraft((d) => ({ ...d, masterName: next })))}
                />
              </Field>
              <Field className="field--full" label="Гарантийные обязательства">
                <Textarea
                  className="textarea"
                  rows={4}
                  value={draft.warrantyText}
                  maxLength={5000}
                  onChange={(e) => setDraft((d) => ({ ...d, warrantyText: e.target.value }))}
                  onBlur={createBlurFixRuFreeText((next) => setDraft((d) => ({ ...d, warrantyText: next })))}
                />
              </Field>
            </>
          ) : null}
        </div>

        <div className="formActions topBorder detailingSettings__actions">
          <button type="button" className="btn" data-variant="ghost" onClick={logout}>
            Выйти
          </button>
          <Button
            className="btn"
            variant="primary"
            onClick={async () => {
              const firstSetup = detailing.profileCompleted === false
              if (!String(draft.name || '').trim()) {
                alert('Укажите название')
                return
              }
              if (!String(draft.phone || '').trim()) {
                alert('Укажите телефон')
                return
              }
              if (!String(draft.city || '').trim()) {
                alert('Укажите город')
                return
              }
              if (firstSetup) {
                if (!String(draft.address || '').trim()) {
                  alert('Укажите адрес — клиенты увидят его на вашей публичной странице')
                  return
                }
                if (!String(draft.workingHours || '').trim()) {
                  alert('Укажите режим работы')
                  return
                }
              }
              if (!Array.isArray(draft.servicesOffered) || draft.servicesOffered.length === 0) {
                alert('Выберите хотя бы одну услугу')
                return
              }
              const unnamedCategory = draft.customServiceCategories.find(
                (category) => !category.title.trim() && category.services.some((service) => service.title.trim()),
              )
              if (unnamedCategory) {
                setShowCategoryErrors(true)
                focusCustomCategoryControl(`det-category-${unnamedCategory.id}`)
                return
              }
              try {
                const customServiceCategories = draft.customServiceCategories
                  .filter((category) => category.title.trim())
                  .map(({ title, services }) => ({
                    title: title.trim(),
                    services: [...new Set(services.map((service) => service.title.trim()).filter(Boolean))],
                  }))
                const res = await r.updateDetailingMe({ ...draft, customServiceCategories, profileCompleted: true })
                if (res?.detailing) {
                  applyDetailingSnapshot(res.detailing)
                  const next = res.detailing
                  setDraft((d) => ({
                    ...d,
                    logo: next.logo || '',
                    cover: next.cover || '',
                  }))
                }
                refreshAllClientData()
                nav('/detailing', { replace: true })
              } catch (e) {
                alert(formatHttpErrorMessage(e))
              }
            }}
          >
            {detailing.profileCompleted === false ? 'Сохранить и перейти в кабинет' : 'Сохранить'}
          </Button>
        </div>
      </Card>
    </div>
  )
}

