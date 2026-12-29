import { RequestPath } from './request-path'
import styles from './request-path.module.css'

/** A sample name lookup for a product web app. */
export function RequestPathDemo() {
  return (
    <div className={styles.demoScene}>
      <RequestPath />
    </div>
  )
}
