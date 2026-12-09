import { Link, useParams } from 'react-router-dom'
import { PartnerAuthLink } from '../about-landing/PartnerAuthLink.tsx'
import { Seo } from '../seo/Seo.jsx'
import { buildBreadcrumbJsonLd } from '../seo/marketingJsonLd.js'
import { buildArticleJsonLd } from './blogJsonLd.js'
import { LandingNav } from '../about-landing/LandingNav.tsx'
import { LandingFooter } from '../about-landing/LandingFooter.tsx'
import { AppDownload } from '../about-landing/AppDownload.tsx'
import { getPostBySlug, relatedPosts } from './posts.jsx'
import { getBlogCover } from './blogCovers.js'
import NotFoundPage from '../ui/pages/NotFoundPage.jsx'
import '../about-landing/AboutLanding.css'
import './Blog.css'
import { GOALS, reachGoal } from '../lib/metrika.js'

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
  } catch {
    return iso
  }
}

export default function BlogArticlePage() {
  const { slug } = useParams()
  const post = getPostBySlug(slug)

  if (!post) return <NotFoundPage />

  const jsonLd = [
    buildBreadcrumbJsonLd([
      { name: 'Главная', path: '/' },
      { name: 'Блог', path: '/blog/' },
      { name: post.title, path: `/blog/${post.slug}/` },
    ]),
    buildArticleJsonLd(post),
  ]

  const others = relatedPosts(post, 3)
  const Body = post.Body
  const cover = getBlogCover(post.slug)

  return (
    <div className="aboutLanding">
      <Seo
        title={`${post.seoTitle || post.title} — карпас`}
        description={post.description}
        canonicalPath={`/blog/${post.slug}/`}
        ogType="article"
        ogImage={post.ogImage || `/og/${post.slug}.jpg`}
        jsonLd={jsonLd}
      />
      <LandingNav />

      <div className="al-main">
        <div className="al-shell">
          <article className="blogArticle">
            <nav className="blogCrumbs" aria-label="Хлебные крошки">
              <Link to="/">Главная</Link> · <Link to="/blog/">Блог</Link>
            </nav>
            <h1 className="blogArticle__title">{post.title}</h1>
            <p className="blogArticle__meta">
              Редакция карпас · <time dateTime={post.datePublished}>{formatDate(post.datePublished)}</time>
              {post.dateModified && <> · Обновлено <time dateTime={post.dateModified}>{formatDate(post.dateModified)}</time></>}
            </p>
            <img className="blogArticle__cover" src={cover.src} alt={cover.alt} width="1200" height="675" fetchPriority="high" decoding="async" />
            <div className="blogArticle__body">
              <Body />
            </div>

            <aside className="blogCta">
              {post.cta === 'business' ? (
                <>
                  <h2 className="blogCta__title">Подключите сервис к карпас</h2>
                  <p className="blogCta__sub">
                    Актуальные условия подключения и возможности CRM — в разделе для бизнеса.
                  </p>
                  <div className="blogCta__row">
                    <PartnerAuthLink
                      to="/auth/partner/apply"
                      className="al-btnPrimarySolid"
                      onClick={() => reachGoal(GOALS.blogCtaBusiness, { article: post.slug })}
                    >
                      Подключить сервис
                    </PartnerAuthLink>
                    <Link to="/business" className="al-btnOutline">
                      Подробнее о CRM
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="blogCta__title">Заведите электронную сервисную книжку</h2>
                  <p className="blogCta__sub">
                    Начните бесплатно: добавьте свои автомобили и сохраняйте визиты, фото и документы в телефоне.
                  </p>
                  <div className="blogCta__row">
                    <Link
                      to={post.ownerRegistration ? "/auth/owner?register=1" : "/auth/owner"}
                      className="al-btnPrimarySolid"
                      onClick={() => reachGoal(GOALS.blogCtaOwner, { article: post.slug })}
                    >
                      Добавить авто
                    </Link>
                    <Link to="/owners" className="al-btnOutline">
                      Как это работает
                    </Link>
                  </div>
                </>
              )}
              {post.cta !== 'business' && (
                <p className="blogCta__sub">
                  Ссылка для покупателя доступна после 6 сохранённых визитов владельца или через 3 месяца после
                  создания первой записи. По ней видны записи владельца и прикреплённые к ним документы;
                  визиты сервиса в публичную историю не входят.
                </p>
              )}
              <AppDownload title="Скачать приложение" />
            </aside>
          </article>

          {others.length > 0 && (
            <section className="blogMore">
              <h2 className="al-sectionTitle">Читайте также</h2>
              <div className="blogList">
                {others.map((p) => (
                  <article className="blogCard" key={p.slug}>
                    <Link to={`/blog/${p.slug}/`} className="blogCard__link">
                      <img className="blogCard__cover" src={getBlogCover(p.slug).src} alt={getBlogCover(p.slug).alt} width="1200" height="675" loading="lazy" decoding="async" />
                      <h3 className="blogCard__title">{p.title}</h3>
                      <p className="blogCard__desc">{p.description}</p>
                      <span className="blogCard__meta">Читать</span>
                    </Link>
                  </article>
                ))}
              </div>
            </section>
          )}

          <LandingFooter />
        </div>
      </div>
    </div>
  )
}
