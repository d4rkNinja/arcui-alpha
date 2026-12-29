/** Demo scene: browsing workspace templates, with optional rotation. */
import { Badge } from '../../components/data-display/badge/badge'
import { Carousel } from '../../components/data-display/carousel/carousel'
import { templates } from '../../components/data-display/carousel/carousel-art'
import s from './carousel.module.css'

export function CarouselDemo() {
  return (
    <div className={s.scene}>
      <header className={s.head}>
        <h2 className={s.title}>Start from a template</h2>
        <p className={s.sub}>Five sample layouts for a new workspace</p>
      </header>
      <Carousel label="Workspace templates" slideSize="min(72cqw, calc(var(--unit) * 110))" defaultIndex={1} interval={4200}>
        {templates.map((t) => (
          <figure key={t.name} className={s.slide}>
            <img className={s.art} src={t.art} alt={`${t.name} template preview`} draggable={false} />
            <figcaption className={s.caption}>
              <span className={s.row}><strong>{t.name}</strong><Badge size="sm">{t.meta}</Badge></span>
              <span className={s.note}>{t.note}</span>
            </figcaption>
          </figure>
        ))}
      </Carousel>
    </div>
  )
}
