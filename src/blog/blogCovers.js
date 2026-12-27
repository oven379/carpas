import cover0 from '../assets/home-feature-car-desktop.webp?url'
import cover1 from '../assets/app-screen-history-list-light.webp?url'
import cover2 from '../assets/app-screen-history-owner-light.webp?url'
import cover3 from '../assets/app-screen-new-visit-light.webp?url'
import cover4 from '../assets/home-road-banner.webp?url'
import cover5 from '../assets/home-process-honda.webp?url'
import cover6 from '../assets/app-screen-history-service-light.webp?url'
import cover7 from '../assets/home-process-bmw.webp?url'
import cover8 from '../assets/home-mountain-honda.webp?url'
import cover9 from '../assets/garage-welcome-mercedes.webp?url'
import cover10 from '../assets/crm-panel-light.webp?url'
import cover11 from '../assets/product-overview-light.webp?url'
import cover12 from '../assets/partner-nnd.png?url'
import cover13 from '../assets/home-road-honda.webp?url'
import cover14 from '../assets/home-app-showcase-honda.webp?url'
import cover15 from '../assets/partner-landing-light.webp?url'
import cover16 from '../assets/light-pilot-car-screen.webp?url'
import cover17 from '../assets/light-pilot-automotive.webp?url'

export const BLOG_CATEGORIES = [
  {
    "id": "used",
    "label": "Покупка и продажа"
  },
  {
    "id": "maintenance",
    "label": "ТО и ремонт"
  },
  {
    "id": "brands",
    "label": "Марки автомобилей"
  },
  {
    "id": "detailing",
    "label": "Уход за автомобилем"
  },
  {
    "id": "business",
    "label": "Для бизнеса"
  },
  {
    "id": "news",
    "label": "Новости и партнёры"
  }
]

const covers = {
  'chto-zamenit-posle-pokupki-avto-s-probegom': { src: cover0, alt: "Автомобиль — иллюстрация к первому обслуживанию", category: 'used' },
  'avto-bez-servisnoy-knizhki': { src: cover1, alt: "Экран истории обслуживания автомобиля в карпас", category: 'used' },
  'kak-proverit-realnyj-probeg-avto': { src: cover2, alt: "Записи о визитах и пробеге в карпас", category: 'used' },
  'kak-vosstanovit-istoriyu-to': { src: cover3, alt: "Форма добавления записи о визите", category: 'used' },
  'kak-podgotovit-avto-k-prodazhe': { src: cover4, alt: "Автомобиль на дороге — иллюстрация к продаже", category: 'used' },
  'obsluzhivanie-avto-100000-km': { src: cover0, alt: "Автомобиль — иллюстрация к обслуживанию на большом пробеге", category: 'maintenance' },
  'uchet-rashodov-na-avtomobil': { src: cover1, alt: "Список визитов автомобиля в карпас", category: 'maintenance' },
  'istoriya-vosstanovleniya-avtomobilya': { src: cover5, alt: "Honda — иллюстрация к истории восстановления", category: 'maintenance' },
  'kitajskij-avtomobil-posle-garantii': { src: cover6, alt: "История визитов в сервис в приложении", category: 'maintenance' },
  'servisnaya-knizhka-lada': { src: cover16, alt: "Интерфейс карточки автомобиля в карпас; иллюстрация к сервисной истории", category: 'brands' },
  'servisnaya-knizhka-kia': { src: cover16, alt: "Интерфейс карточки автомобиля в карпас; иллюстрация к сервисной истории", category: 'brands' },
  'servisnaya-knizhka-hyundai': { src: cover16, alt: "Интерфейс карточки автомобиля в карпас; иллюстрация к сервисной истории", category: 'brands' },
  'servisnaya-knizhka-volkswagen': { src: cover16, alt: "Интерфейс карточки автомобиля в карпас; иллюстрация к сервисной истории", category: 'brands' },
  'servisnaya-knizhka-bmw': { src: cover7, alt: "Автомобиль BMW", category: 'brands' },
  'servisnaya-knizhka-audi': { src: cover16, alt: "Интерфейс карточки автомобиля в карпас; иллюстрация к сервисной истории", category: 'brands' },
  'servisnaya-knizhka-mercedes-benz': { src: cover9, alt: "Автомобиль Mercedes-Benz", category: 'brands' },
  'servisnaya-knizhka-honda': { src: cover8, alt: "Автомобиль Honda", category: 'brands' },
  'servisnaya-knizhka-toyota': { src: cover16, alt: "Интерфейс карточки автомобиля в карпас; иллюстрация к сервисной истории", category: 'brands' },
  'servisnaya-knizhka-lexus': { src: cover16, alt: "Интерфейс карточки автомобиля в карпас; иллюстрация к сервисной истории", category: 'brands' },
  'elektronnaya-servisnaya-knizhka': { src: cover1, alt: "Электронная история обслуживания в карпас", category: 'maintenance' },
  'programma-dlya-avtoservisa': { src: cover10, alt: "Панель CRM для автосервиса", category: 'business' },
  'kak-vesti-istoriyu-obsluzhivaniya-avto': { src: cover3, alt: "Добавление визита в бортовой журнал", category: 'maintenance' },
  'elektronnaya-servisnaya-knizhka-belgee': { src: cover16, alt: "Интерфейс карточки автомобиля в карпас; иллюстрация к сервисной истории", category: 'brands' },
  'elektronnaya-servisnaya-knizhka-geely': { src: cover16, alt: "Интерфейс карточки автомобиля в карпас; иллюстрация к сервисной истории", category: 'brands' },
  'elektronnaya-servisnaya-knizhka-chery': { src: cover16, alt: "Интерфейс карточки автомобиля в карпас; иллюстрация к сервисной истории", category: 'brands' },
  'chto-takoe-carpas': { src: cover11, alt: "Обзор сервиса карпас", category: 'news' },
  'carpas-tochka-sbora-2026': { src: cover11, alt: "Обзор сервиса карпас — иллюстрация к новости", category: 'news' },
  'noname-detailing-voronezh': { src: cover12, alt: "Страница партнёра NND в карпас", category: 'news' },
  'oklejka-plenkoy-avto-voronezh': { src: cover12, alt: "Страница детейлинг-партнёра NND; иллюстрация к услуге", category: 'detailing' },
  'keramika-avto-voronezh': { src: cover12, alt: "Страница детейлинг-партнёра NND; иллюстрация к услуге", category: 'detailing' },
  'polirovka-kuzova-voronezh': { src: cover12, alt: "Страница детейлинг-партнёра NND; иллюстрация к услуге", category: 'detailing' },
  'himchistka-salona-avto-voronezh': { src: cover12, alt: "Страница детейлинг-партнёра NND; иллюстрация к услуге", category: 'detailing' },
  'kak-prohodit-moyka-detailing-voronezh': { src: cover12, alt: "Страница детейлинг-партнёра NND; иллюстрация к услуге", category: 'detailing' },
  'prigon-avto-cifrovoy-pasport': { src: cover13, alt: "Автомобиль на дороге — иллюстрация к пригону", category: 'used' },
  'kak-proverit-istoriyu-obsluzhivaniya-avto-pered-pokupkoj': { src: cover2, alt: "История визитов владельца автомобиля", category: 'used' },
  'keramika-polirol-vosk-zhidkoe-steklo-chto-vybrat': { src: cover12, alt: "Страница детейлинг-партнёра NND; иллюстрация к услуге", category: 'detailing' },
  'bortovoj-zhurnal-avtomobilya-v-telefone': { src: cover14, alt: "Интерфейс бортового журнала карпас", category: 'maintenance' },
  'istoriya-obsluzhivaniya-i-cena-avto-pri-prodazhe': { src: cover2, alt: "История обслуживания для владельца автомобиля", category: 'used' },
  'carpas-crm-i-gotovyj-lending-dlya-detejlinga': { src: cover15, alt: "Публичная страница сервиса в карпас", category: 'business' },
  'carpas-ne-tolko-crm-istoriya-avtomobilya': { src: cover17, alt: "Автомобиль у современного здания — иллюстрация к статье об истории автомобиля", category: 'business' },
  'crm-dlya-detejlinga': { src: cover10, alt: "CRM для детейлинга: клиенты и автомобили студии", category: 'business' },
  'kak-privlech-klientov-v-avtoservis': { src: cover17, alt: "Автомобиль у современного здания — иллюстрация к статье о клиентах автосервиса", category: 'business' },
  'akt-priemki-avtomobilya-v-avtoservis': { src: cover3, alt: "Форма визита в карпас — иллюстрация к приёмке автомобиля", category: 'business' },
  'kak-otkryt-detejling': { src: cover15, alt: "Публичная страница детейлинг-студии в карпас", category: 'business' },
  'garantiya-na-remont-avtomobilya': { src: cover6, alt: "Визит сервиса в истории автомобиля — иллюстрация к гарантии на ремонт", category: 'maintenance' },
  'chto-proverit-pri-pokupke-avto-s-probegom': { src: cover4, alt: "Автомобиль на дороге — иллюстрация к осмотру перед покупкой", category: 'used' },
  'kak-chasto-menyat-maslo-v-dvigatele': { src: cover5, alt: "Honda — иллюстрация к замене масла", category: 'maintenance' },
  'uhod-za-keramikoj-i-plenkoj-na-avto': { src: cover9, alt: "Автомобиль Mercedes-Benz — иллюстрация к уходу за кузовом", category: 'detailing' },
}

export function getBlogCover(slug) { return covers[slug] }
