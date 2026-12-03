import { Link } from 'react-router-dom'
import { carDocFileBadgeLabel, carDocHasImageThumbnail } from '../lib/carDocDisplay.js'
import { resolvePublicMediaUrl } from '../lib/mediaUrl.js'

export function CarDocumentCards({ docs, onOpenImage, addDocumentUrl }) {
  if (!docs.length) return (
    <div className="carDocuments__empty">
      <span className="muted">Пока нет документов.</span>
      {addDocumentUrl ? <Link className="btn carDocuments__add" data-variant="ghost" to={addDocumentUrl}>Добавить документ</Link> : null}
    </div>
  )
  return (
    <div className="carDocuments__grid">
      {docs.map((doc) => {
        const image = carDocHasImageThumbnail(doc)
        const title = String(doc.title || '').trim() || 'Документ'
        const content = <>
          <span className="carDocumentCard__preview">
            {image ? <img src={resolvePublicMediaUrl(doc.url)} alt="" loading="lazy" /> : <span className="carDocumentCard__fileType">{carDocFileBadgeLabel(doc)}</span>}
          </span>
          <span className="carDocumentCard__body">
            <span className="carDocumentCard__title">{title}</span>
            <span className="carDocumentCard__meta muted small">{image ? 'Изображение' : carDocFileBadgeLabel(doc)}</span>
            <span className="carDocumentCard__open">Открыть</span>
          </span>
        </>
        return image ? (
          <button key={doc.id} type="button" className="carDocumentCard" aria-label={`Открыть документ: ${title}`} onClick={() => onOpenImage(doc)}>{content}</button>
        ) : (
          <a key={doc.id} className="carDocumentCard" href={resolvePublicMediaUrl(doc.url)} target="_blank" rel="noreferrer" aria-label={`Открыть документ: ${title}`}>{content}</a>
        )
      })}
    </div>
  )
}
