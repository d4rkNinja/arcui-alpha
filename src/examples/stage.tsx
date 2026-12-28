/** Layout helpers for demos: the centred column, the white card and the control rows every preview uses. */
import type { CSSProperties, ReactNode } from 'react'
import { cx } from '../utilities/cx'
import s from './stage.module.css'

export type Width = 'sm' | 'md' | 'lg' | 'xl'
type Box = { children: ReactNode; width?: Width; className?: string; style?: CSSProperties }

/** A centred column; children keep their own width. */
export const Center = ({ children, width = 'lg', className, style }: Box) => <div className={cx(s.center, s[width], className)} style={style}>{children}</div>
/** A column whose children fill it. */
export const Column = ({ children, width = 'md', className, style }: Box) => <div className={cx(s.column, s[width], className)} style={style}>{children}</div>
/** The white card demos sit on. */
export const Surface = ({ children, width = 'md', className, style }: Box) => <div className={cx(s.column, s.surface, s[width], className)} style={style}>{children}</div>
export const Row = ({ children, between, className }: { children: ReactNode; between?: boolean; className?: string }) => <div className={cx(s.row, between && s.between, className)}>{children}</div>
export const Title = ({ children, detail }: { children: ReactNode; detail?: ReactNode }) => (
  <div className={s.title}>
    <strong>{children}</strong>
    {detail && <span>{detail}</span>}
  </div>
)
export const Muted = ({ children }: { children: ReactNode }) => <p className={s.muted}>{children}</p>
/** Placeholder lines that stand in for surrounding page content. */
export const Lines = ({ count = 3 }: { count?: number }) => (
  <div className={s.lines} aria-hidden="true">{Array.from({ length: count }, (_, i) => <span key={i} />)}</div>
)
export const Photo = ({ src, alt = '', className }: { src: string; alt?: string; className?: string }) => <img className={cx(s.photo, className)} src={src} alt={alt} draggable={false} />

/** Footer row inside a card, the natural home of its actions. Children with data-push sit at the far end. */
export const Foot = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx(s.foot, className)}>{children}</div>
/** A small caption line with an optional leading icon. */
export const Meta = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx(s.meta, className)}>{children}</div>
/** A window-like frame: title bar plus padded body, for demos that read as a piece of an application. */
export const Window = ({ title, children, width = 'md', className }: { title: ReactNode; children: ReactNode; width?: Width; className?: string }) => (
  <div className={cx(s.window, s[width], className)}>
    <div className={s.windowBar}><strong>{title}</strong></div>
    <div className={s.windowBody}>{children}</div>
  </div>
)
