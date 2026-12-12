import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Seo } from '../seo/Seo.jsx'
import { buildBreadcrumbJsonLd } from '../seo/marketingJsonLd.js'
import { LandingNav } from '../about-landing/LandingNav.tsx'
import { LandingFooter } from '../about-landing/LandingFooter.tsx'
import { blogPosts } from './posts.jsx'
import { BLOG_CATEGORIES, getBlogCover } from './blogCovers.js'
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
  const [category, setCategory] = useState('all')
  const visiblePosts = [...blogPosts].sort((a, b) => b.datePublished.localeCompare(a.datePublished)).filter(post => category === 'all' || getBlogCover(post.slug)?.category === category)
  const jsonLd = [
    buildBreadcrumbJsonLd([
      { name: 'Главная', path: '/' },
      { name: 'Блог', path: '/blog/' },
    ]),
  ]

  return (
    <div className="aboutLanding">
      <Seo title={title} description={description} canonicalPath="/blog/" jsonLd={jsonLd} />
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

          <nav className="blogCategories" aria-label="Темы статей">
            {[{ id: 'all', label: 'Все статьи' }, ...BLOG_CATEGORIES].map(item => (
              <button type="button" key={item.id} aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.label}</button>
            ))}
          </nav>
          <section className="blogList">
            {visiblePosts.map((post, index) => (
              <article className="blogCard" key={post.slug}>
                <Link to={`/blog/${post.slug}/`} className="blogCard__link">
                  <img className="blogCard__cover" src={getBlogCover(post.slug).src} alt={getBlogCover(post.slug).alt} width="1200" height="675" loading={index < 2 ? 'eager' : 'lazy'} decoding="async" />
                  <span className="blogCard__category">{BLOG_CATEGORIES.find(item => item.id === getBlogCover(post.slug).category)?.label}</span>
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
