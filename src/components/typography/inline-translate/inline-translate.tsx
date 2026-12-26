'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { kit, Panel, Pill } from '../../kit/kit'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'

const sample: Record<string, string[]> = {
  en: ['The release is ready for review.', 'Please check the notes before Friday.'],
  es: ['La versión está lista para revisión.', 'Revisa las notas antes del viernes.'],
  fr: ['La version est prête à être relue.', 'Merci de vérifier les notes avant vendredi.'],
}

/** Translate a message sentence by sentence in place. Ships with fixed sample translations. */
export function InlineTranslate({ translations = sample, source = 'en' }: { translations?: Record<string, string[]>; source?: string }) {
  const [lang, setLang] = useState(source)
  const [count, setCount] = useState(99)
  const original = translations[source]
  useInterval(() => setCount(count + 1), count < original.length ? 450 : null)
  return (
    <Panel title="Message" actions={<Pill>{lang === source ? 'Original' : 'Translated'}</Pill>}>
      <SegmentedControl label="Language" value={lang} onValueChange={(v) => { setLang(v); setCount(v === source ? 99 : 0) }} options={Object.keys(translations).map((k) => ({ value: k, label: k.toUpperCase() }))} />
      <div lang={lang}>
        {original.map((line, i) => (
          <motion.p key={`${i}-${i < count ? lang : source}`} className={i < count ? undefined : kit.muted} initial={{ opacity: 0.2, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>{i < count ? translations[lang][i] : line}</motion.p>
        ))}
      </div>
    </Panel>
  )
}
