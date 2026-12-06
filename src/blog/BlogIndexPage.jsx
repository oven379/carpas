import { Link } from 'react-router-dom'
import { Seo } from '../seo/Seo.jsx'
import { buildBreadcrumbJsonLd } from '../seo/marketingJsonLd.js'
import { LandingNav } from '../about-landing/LandingNav.tsx'
import { LandingFooter } from '../about-landing/LandingFooter.tsx'
import { blogPosts } from './posts.jsx'
import '../about-landing/AboutLanding.css'
import './Blog.css'

const title = 'Блог карпас — покупка, обслуживание и история автомобиля'
const description =
  'Покупка и продажа машин с пробегом, первое ТО, история обслуживания, сервисные книжки по маркам, уход за авто и CRM для сервисов.'

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
  } catch {
    return iso
  }
}

export default function BlogIndexPage() {
  const jsonLd = [
    buildBreadcrumbJsonLd([
      { name: 'Главная', path: '/' },
      { name: 'Блог', path: '/blog' },
    ]),
  ]

  return (
    <div className="aboutLanding">
      <Seo title={title} description={description} canonicalPath="/blog" jsonLd={jsonLd} />
      <LandingNav />

      <div className="al-main">
        <div className="al-shell">
          <section className="blogHead">
            <div className="al-eyebrow">
              <span className="al-eyebrow__text">Блог</span>
            </div>
            <h1 className="al-hero__h1">Блог карпас</h1>
            <p className="al-hero__sub">
              Покупка и продажа автомобиля с пробегом, обслуживание, сервисные книжки по маркам и уход за автомобилем.
            </p>
          </section>

          <section className="blogList">
            {[...blogPosts].sort((a, b) => b.datePublished.localeCompare(a.datePublished)).map((post) => (
              <article className="blogCard" key={post.slug}>
                <Link to={`/blog/${post.slug}`} className="blogCard__link">
                  <h2 className="blogCard__title">{post.title}</h2>
                  <p className="blogCard__desc">{post.description}</p>
                  <span className="blogCard__meta">
                    {formatDate(post.datePublished)} · Читать
                  </span>
                </Link>
              </article>
            ))}
          </section>

          <LandingFooter />
        </div>
      </div>
    </div>
  )
}
