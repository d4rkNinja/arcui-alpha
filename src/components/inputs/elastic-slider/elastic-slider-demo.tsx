'use client'
import { useState } from 'react'
import { Volume, Volume1, Volume2, VolumeX } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { Switch } from '../switch/switch'
import { ElasticSlider } from './elastic-slider'
import styles from './elastic-slider-demo.module.css'

/** Call audio: a free slider, one with detents, and one that the mute switch disables. */
export function ElasticSliderDemo() {
  const [volume, setVolume] = useState(64)
  const [muted, setMuted] = useState(true)
  const Level = volume === 0 ? VolumeX : volume < 34 ? Volume : volume < 67 ? Volume1 : Volume2

  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <h2 className={styles.title}>Call audio</h2>
        <ElasticSlider label="Speaker volume" value={volume} onValueChange={setVolume} format={(n) => `${n}%`} showValue startIcon={<Level size={iconSize.lg} aria-hidden="true" />} />
        <ElasticSlider label="Playback speed" defaultValue={1} min={0.5} max={2} step={0.25} marks={[0.5, 1, 1.5, 2].map((v) => ({ value: v, label: `${v}x` }))} format={(n) => `${n}x`} showValue />
        <ElasticSlider label="Microphone gain" defaultValue={30} format={(n) => `${n}%`} showValue disabled={muted} />
        <Switch label="Mute microphone" checked={muted} onCheckedChange={setMuted} />
      </div>
      <p className={styles.note}>Sample controls.</p>
    </div>
  )
}
