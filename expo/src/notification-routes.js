/**
 * Куда ведёт уведомление — общий для списка уведомлений и нажатия на пуш.
 * `audience` — кому оно: 'owner' (гараж) или 'detailing' (CRM сервиса).
 */
export function notificationHref(kind, data = {}, audience = 'owner') {
  const carId = String(data?.carId || '').trim()
  const eventId = String(data?.eventId || '').trim()

  if (audience === 'detailing') {
    // Запись клиента и время связаться — профиль клиента в CRM (ищется и по id авто).
    if ((kind === 'crm_next_contact' || kind === 'owner_booking_request') && carId) {
      return { pathname: '/crm/client', params: { id: carId } }
    }
    return '/notifications'
  }

  if (kind === 'service_reminder' && carId) return { pathname: '/car/[id]', params: { id: carId } }
  if (kind === 'car_ready' && carId) return { pathname: '/car/[id]', params: { id: carId } }
  if ((kind === 'service_visit_added' || kind === 'owner_booking_request_sent') && carId) {
    return eventId ? { pathname: '/visit/[eventId]', params: { eventId, carId } } : { pathname: '/car/[id]', params: { id: carId } }
  }
  if (kind === 'detailing_car_add_request') return '/requests'
  return null
}
