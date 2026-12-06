import { useRef, useState } from 'react'
import { getApiBaseUrl } from '../../api/client.js'
import { LandingNav } from '../../about-landing/LandingNav.tsx'
import { GOALS, reachGoal } from '../../lib/metrika.js'
import { Seo } from '../../seo/Seo.jsx'
import '../../about-landing/AboutLanding.css'
import './ConsultationPage.css'

export default function ConsultationPage() {
  const dialog = useRef(null)
  const pending = useRef(false)
  const [status, setStatus] = useState('idle')

  function openForm() {
    setStatus('idle')
    dialog.current.showModal()
  }

  async function submit(event) {
    event.preventDefault()
    if (pending.current) return
    const form = event.currentTarget
    const data = new FormData(form)
    pending.current = true
    setStatus('sending')
    try {
      const response = await fetch(getApiBaseUrl() + '/partner/consultations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name: data.get('name'), phone: data.get('phone'),
          consent: data.has('consent'), consent_version: '2026-12-06',
        }),
      })
      if (response.status === 422) return setStatus('invalid')
      if (response.status === 429) return setStatus('limited')
      if (response.status !== 201 || !(await response.json()).id) throw new Error('consultation')
      reachGoal(GOALS.consultationSubmit)
      form.reset()
      setStatus('success')
    } catch {
      setStatus('error')
    } finally {
      pending.current = false
    }
  }

  const button = <button className="al-btnPrimarySolid" onClick={openForm}>Получить консультацию</button>
  return (
    <div className="aboutLanding consultationLanding">
      <Seo title="карпас — консультация для бизнеса" noindex />
      <LandingNav />
      <main className="al-main"><div className="al-shell">
        <section className="al-hero">
          <div className="al-eyebrow"><span className="al-eyebrow__text">карпас для бизнеса</span></div>
          <h1 className="al-hero__h1">CRM для детейлинга и СТО с бортжурналом для клиента</h1>
          <p className="al-hero__sub">Вы сохраняете работы и фотографии в карточке визита. Владелец привязанного автомобиля видит в бортжурнале, когда он у вас был и что вы сделали.</p>
          {button}<p className="al-heroNote">Первый месяц бесплатно. Далее — 3 000 ₽ в месяц.</p>
        </section>
        <section className="al-hero"><h2>«А можно посмотреть, каким был кузов до полировки?»</h2><p>Добавьте два снимка — до и после работы. Даже через несколько месяцев клиент сможет открыть этот визит и сравнить результат.</p></section>
        <section className="al-hero"><h2>«В прошлый раз мы у вас только масло меняли?»</h2><p>Перед повторным визитом мастер открывает историю автомобиля и сразу видит, какие работы выполнили в сервисе и когда.</p></section>
        <section className="al-hero"><h2>Покажем, как оформить первый визит в карпас</h2><p>На онлайн-встрече добавим работы и фотографии, а затем покажем запись глазами клиента.</p>{button}</section>
      </div></main>
      <dialog className="consultationDialog" ref={dialog} aria-labelledby="consult-title"
        onCancel={event => { if (pending.current) event.preventDefault() }}>
        <button type="button" className="consultationClose" aria-label="Закрыть" disabled={status === 'sending'} onClick={() => dialog.current.close()}>×</button>
        <h2 id="consult-title">Консультация по карпас</h2>
        {status === 'success' ? <p role="status">Заявка принята. Мы позвоним вам, чтобы договориться о времени показа.</p> :
          <form onSubmit={submit}>
            <p>Оставьте номер. Мы позвоним и договоримся об удобном времени для показа.</p>
            <label>Как к вам обращаться?<input name="name" autoComplete="given-name" maxLength={100} required /></label>
            <label>Номер телефона<input name="phone" type="tel" autoComplete="tel" maxLength={30} required /></label>
            <label><input name="consent" type="checkbox" required /> Я даю согласие на обработку моего имени и номера телефона, чтобы со мной связались по заявке на консультацию.</label>
            <details><summary>Прочитать согласие</summary><p>Я разрешаю ИП Куликову Александру Ростиславовичу получить, записать, хранить и использовать мои имя и номер телефона для обработки этой заявки и связи со мной по поводу консультации. Согласие действует до исполнения заявки или до его отзыва. Отозвать согласие можно письмом на info@carpasss.ru.</p></details>
            <a href="/policy" target="_blank" rel="noreferrer">Политика конфиденциальности</a>
            {status === 'error' && <p role="alert">Не удалось подтвердить отправку. Проверьте соединение и попробуйте ещё раз.</p>}
            {status === 'invalid' && <p role="alert">Проверьте имя и телефон. В номере должно быть от 10 до 15 цифр.</p>}
            {status === 'limited' && <p role="alert">Слишком много попыток. Попробуйте через 10 минут.</p>}
            <button disabled={status === 'sending'} className="al-btnPrimarySolid">{status === 'sending' ? 'Отправляем…' : 'Заказать звонок'}</button>
          </form>}
      </dialog>
    </div>
  )
}
