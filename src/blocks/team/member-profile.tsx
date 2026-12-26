'use client'
import { useState } from 'react'
import { AnimatedList, kit, Panel, Row, Swap, Step } from '../../components/kit/kit'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { Textarea } from '../../components/inputs/textarea/textarea'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Drawer, DrawerContent, DrawerTrigger } from '../../components/overlays/drawer/drawer'
import { StatRow } from '../dashboards/stat-row'

/** A profile with stats, tabs and an edit drawer that writes back into the page. */
export function MemberProfile() {
  const [profile, setProfile] = useState({ name: 'Ana Ruiz', bio: 'Design lead. Writes about systems and motion.' })
  const [draft, setDraft] = useState(profile)
  const [tab, setTab] = useState('activity')
  const [open, setOpen] = useState(false)
  const lists: Record<string, string[]> = { activity: ['Reviewed the token pull request', 'Published the motion guide'], projects: ['Design system', 'Docs refresh'] }
  return (
    <Panel>
      <div aria-hidden="true" style={{ height: 'var(--space-24)', borderRadius: 'var(--radius-control)', background: 'var(--arc-gradient)' }} />
      <Row between wrap>
        <Row><Avatar name={profile.name} size="xl" /><span><h3 className={kit.title}><Swap id={profile.name}>{profile.name}</Swap></h3><p className={kit.muted}>{profile.bio}</p></span></Row>
        <Drawer open={open} onOpenChange={(o) => { setOpen(o); if (o) setDraft(profile) }}>
          <DrawerTrigger asChild><Button variant="secondary">Edit profile</Button></DrawerTrigger>
          <DrawerContent title="Edit profile">
            <form className={kit.stack} onSubmit={(e) => { e.preventDefault(); if (draft.name.trim()) { setProfile(draft); setOpen(false) } }}>
              <Input label="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              <Textarea label="Bio" value={draft.bio} onChange={(e) => setDraft({ ...draft, bio: e.target.value })} />
              <Button type="submit">Save</Button>
            </form>
          </DrawerContent>
        </Drawer>
      </Row>
      <StatRow stats={[{ label: 'Projects', value: 12 }, { label: 'Reviews', value: 148 }, { label: 'Streak', value: 9, suffix: ' days' }]} />
      <SegmentedControl label="Section" value={tab} onValueChange={setTab} options={[{ value: 'activity', label: 'Activity' }, { value: 'projects', label: 'Projects' }]} />
      <Step id={tab}><AnimatedList items={lists[tab]} getKey={(x) => x}>{(x) => <div className={kit.item}>{x}</div>}</AnimatedList></Step>
    </Panel>
  )
}
