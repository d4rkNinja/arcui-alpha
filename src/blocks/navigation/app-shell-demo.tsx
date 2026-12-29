'use client'
import { AppShell } from './app-shell'
import styles from './app-shell-demo.module.css'

/** The preview: the sample workspace as a fixed-height app, so scrolling stays inside the frame. */
export function AppShellDemo() {
  return <AppShell height="full" className={styles.demo} />
}
