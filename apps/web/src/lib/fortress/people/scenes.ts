import type { FortUnit, UnitSheet } from '@fortress/db-drizzle/fortress-types'

import { isLiving, skillRank } from '../format'
import type { GameTime } from '../time'
import { type Relation, dreamText, personName, relationOf, storyHooks } from './character'
import { stableHash, valuePhrase } from './dossier'
import { skillLabel } from './dossier'
import { type Concern, unitConcerns } from './troubles'
import { firstName, isGrownCitizen, pronouns } from './units'

/*
 * Role play across the fortress: what ties a cast of dwarves together or sets
 * them against each other, where they might meet and how a scene could open,
 * a dwarf to meet each day, and the threads running through the fortress now
 * that could each become a scene. Pure functions over FortUnit and its sheet.
 */

export type TieTone = 'good' | 'bad' | 'neutral'

export type TieKind = 'kin' | 'bond' | 'grudge' | 'shared' | 'friction'

export interface Tie {
  key: string
  a: number
  b: number
  kind: TieKind
  tone: TieTone
  text: string
}

const KIND_ORDER: Record<TieKind, number> = { kin: 0, grudge: 1, bond: 2, friction: 3, shared: 4 }

function sheetOf(unit: FortUnit): UnitSheet | null {
  return unit.sheet && !unit.sheet.error ? unit.sheet : null
}

function listing(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** "Urist holds a grudge against Domas", from Urist's relation to Domas. */
function foePhrase(A: string, B: string, r: Relation): string {
  const bond = (r.detail ?? r.label).toLowerCase()
  if (/grudge|obsession/.test(bond)) return `${A} holds a ${bond} against ${B}`
  if (/rival/.test(bond)) return `${A} sees ${B} as a ${bond}`
  if (bond === 'pure hatred') return `${A} hates ${B} with a pure hatred`
  if (bond === 'hated') return `${A} hates ${B}`
  return `${A} cannot stand ${B}`
}

/** "works" for she and he, "work" for they. */
function verb(unit: FortUnit, word: string): string {
  return pronouns(unit).they === 'they' ? word : `${word}s`
}

/** How `a`'s own sheet records `b`, as a sentence; null when it does not. */
function sideOf(a: FortUnit, b: FortUnit): Omit<Tie, 'key' | 'a' | 'b'> | null {
  const person = sheetOf(a)?.people.find((p) => p.unit === b.id)
  if (!person) return null
  const r = relationOf(person)
  const A = firstName(a)
  const B = firstName(b)
  if (r.group === 'family')
    return { kind: 'kin', tone: 'good', text: `${B} is ${A}’s ${r.label.toLowerCase()}.` }
  if (r.group === 'acquaintances') return null
  const label = r.label.toLowerCase()
  if (r.group === 'foes') return { kind: 'grudge', tone: 'bad', text: `${foePhrase(A, B, r)}.` }
  return {
    kind: 'bond',
    tone: 'good',
    text: `${A} counts ${B} ${label === 'kindred spirit' ? 'a kindred spirit' : `a ${label}`}${r.detail ? `, a ${r.detail}` : ''}.`,
  }
}

function prefs(sheet: UnitSheet | null, kinds: RegExp): Set<string> {
  return new Set((sheet?.preferences ?? []).filter(([k]) => kinds.test(k)).map(([, w]) => w))
}

/** Everything that binds or divides each pair in the cast, kin and grudges first. */
export function castTies(cast: FortUnit[]): Tie[] {
  const out: Tie[] = []
  for (let i = 0; i < cast.length; i++) {
    for (let j = i + 1; j < cast.length; j++) {
      const a = cast[i]
      const b = cast[j]
      const sa = sheetOf(a)
      const sb = sheetOf(b)
      const A = firstName(a)
      const B = firstName(b)
      const pair = `${a.id}-${b.id}`
      const push = (key: string, tie: Omit<Tie, 'key' | 'a' | 'b'>) =>
        out.push({ key: `${pair}:${key}`, a: a.id, b: b.id, ...tie })

      const ab = sideOf(a, b)
      const ba = sideOf(b, a)
      if (ab && ba && ab.kind === 'kin' && ba.kind === 'kin') push('kin', ab)
      else if (ab && ba && ab.kind === ba.kind && ab.kind === 'bond')
        push('bond', { ...ab, text: `${A} and ${B} are friends, and both know it.` })
      else {
        if (ab) push('ab', ab)
        if (ba) push('ba', ba)
      }
      if (ab?.kind === 'bond' && ba?.kind === 'grudge')
        push('uneven', {
          kind: 'friction',
          tone: 'bad',
          text: `${A} likes ${B} far more than ${B} likes ${A}.`,
        })
      else if (ba?.kind === 'bond' && ab?.kind === 'grudge')
        push('uneven', {
          kind: 'friction',
          tone: 'bad',
          text: `${B} likes ${A} far more than ${A} likes ${B}.`,
        })

      if (a.squad && a.squad === b.squad)
        push('squad', { kind: 'shared', tone: 'neutral', text: `Both serve in ${a.squad}.` })

      const gods = (sa?.deities ?? [])
        .map(([name]) => name)
        .filter((g) => sb?.deities.some(([name]) => name === g))
      if (gods.length)
        push('faith', {
          kind: 'shared',
          tone: 'good',
          text: `Both pray to ${listing(gods.slice(0, 2))}.`,
        })

      const mourned = (sa?.people ?? []).filter(
        (p) =>
          !p.alive &&
          p.kind !== 'known' &&
          sb?.people.some((q) => q.hf === p.hf && !q.alive && q.kind !== 'known'),
      )
      if (mourned.length)
        push('loss', {
          kind: 'shared',
          tone: 'neutral',
          text: `Both mourn ${listing(mourned.slice(0, 2).map(personName))}.`,
        })

      const valuesA = new Map(a.values ?? [])
      for (const [value, strength] of b.values ?? []) {
        const other = valuesA.get(value)
        if (other === undefined || Math.abs(other) < 21 || Math.abs(strength) < 21) continue
        if (Math.sign(other) === Math.sign(strength)) continue
        const pa = valuePhrase(a, value, other)
        const pb = valuePhrase(b, value, strength)
        if (pa && pb)
          push(`value:${value}`, { kind: 'friction', tone: 'bad', text: `${A} ${pa}; ${B} ${pb}.` })
        break
      }

      const dreams = (sa?.dreams ?? []).filter(
        (d) => !d[1] && sb?.dreams.some((e) => e[0] === d[0] && !e[1]),
      )
      if (dreams.length)
        push('dream', {
          kind: 'shared',
          tone: 'good',
          text: `Both ${dreamText(dreams[0], a).replace(/\b(his|her|their)\b/, 'their')}.`,
        })

      const likes = [...prefs(sa, /^Like(Food|Creature|Plant|Tree|Item)$/)].filter((w) =>
        prefs(sb, /^Like(Food|Creature|Plant|Tree|Item)$/).has(w),
      )
      if (likes.length)
        push('likes', {
          kind: 'shared',
          tone: 'good',
          text: `Both are fond of ${listing(likes.slice(0, 2))}.`,
        })
      const hates = [...prefs(sa, /^HateCreature$/)].filter((w) =>
        prefs(sb, /^HateCreature$/).has(w),
      )
      if (hates.length)
        push('hates', {
          kind: 'shared',
          tone: 'neutral',
          text: `Neither can stand ${listing(hates.slice(0, 2))}.`,
        })

      const best = (s: UnitSheet | null) => {
        const top = [...(s?.skills ?? [])].sort((x, y) => y[1] - x[1])[0]
        return top && top[1] >= 8 ? top : null
      }
      const ta = best(sa)
      const tb = best(sb)
      if (ta && tb && ta[0] === tb[0])
        push('craft', {
          kind: 'friction',
          tone: 'neutral',
          text: `Both are the fortress’s best at ${skillLabel(ta[0], a)}: rivals, or a master and a match.`,
        })
    }
  }
  return out.sort((x, y) => KIND_ORDER[x.kind] - KIND_ORDER[y.kind])
}

// ---------------------------------------------------------------------------
// Where and how a scene opens

export interface Setting {
  key: string
  label: string
  /** Why it suits this cast, when something in the dump says so. */
  why?: string
}

export function sceneSettings(cast: FortUnit[], ties: Tie[]): Setting[] {
  const out: Setting[] = []
  const shared = (prefix: string) => ties.find((t) => t.key.endsWith(`:${prefix}`))
  const faith = shared('faith')
  const god = faith?.text.match(/pray to ([^.,]+?)(?: and |\.|,)/)?.[1]
  if (faith && god) out.push({ key: 'temple', label: `The temple of ${god}`, why: faith.text })
  if (shared('loss')) out.push({ key: 'graves', label: 'By the graves', why: shared('loss')?.text })
  if (shared('squad'))
    out.push({ key: 'barracks', label: 'The barracks', why: shared('squad')?.text })
  if (shared('craft'))
    out.push({ key: 'workshop', label: 'A shared workshop', why: shared('craft')?.text })
  out.push({ key: 'tavern', label: 'The tavern' }, { key: 'dining', label: 'The dining hall' })
  if (!faith) out.push({ key: 'temple', label: 'The temple' })
  if (cast.some((u) => (sheetOf(u)?.likes_outdoors ?? 0) > 1))
    out.push({ key: 'outside', label: 'Outside, under the sky' })
  if (ties.some((t) => t.kind === 'kin')) out.push({ key: 'home', label: 'At home' })
  out.push({ key: 'corridor', label: 'A chance meeting in a corridor' })
  return out
}

export interface Opener {
  key: string
  text: string
}

/** Ways into a scene with this cast: from their ties, or from one dwarf's loose threads. */
export function sceneOpeners(cast: FortUnit[], ties: Tie[], now: GameTime | null): Opener[] {
  const byId = new Map(cast.map((u) => [u.id, u]))
  const name = (id: number) => {
    const u = byId.get(id)
    return u ? firstName(u) : 'someone'
  }
  if (cast.length === 1) {
    const unit = cast[0]
    return storyHooks(unit, sheetOf(unit), now)
      .slice(0, 5)
      .map((h) => ({ key: h.key, text: h.text }))
  }
  const out: Opener[] = []
  for (const tie of ties) {
    const A = name(tie.a)
    const B = name(tie.b)
    if (tie.kind === 'grudge')
      out.push({
        key: tie.key,
        text: `${A} and ${B} end up at the same table. Who speaks first, and does anyone reach for a mug?`,
      })
    else if (tie.kind === 'kin')
      out.push({
        key: tie.key,
        text: `${A} and ${B} have a moment alone, family to family. What goes unsaid?`,
      })
    else if (tie.kind === 'bond')
      out.push({
        key: tie.key,
        text: `${A} brings ${B} a drink after a long shift. What do they toast to?`,
      })
    else if (tie.key.endsWith(':loss'))
      out.push({
        key: tie.key,
        text: `${A} finds ${B} standing at a grave they both know. Who breaks the silence?`,
      })
    else if (tie.key.endsWith(':faith'))
      out.push({
        key: tie.key,
        text: `${A} and ${B} kneel at the same shrine. One of them prays out loud.`,
      })
    else if (tie.key.includes(':value:'))
      out.push({
        key: tie.key,
        text: `${tie.text} An argument starts over supper. Who gives ground?`,
      })
    else if (tie.key.endsWith(':craft'))
      out.push({
        key: tie.key,
        text: `${A} inspects ${B}’s latest work and says what ${pronouns(byId.get(tie.a) ?? cast[0]).they} really think.`,
      })
    if (out.length >= 5) break
  }
  if (!out.length) {
    const [a, b] = cast
    out.push({
      key: 'strangers',
      text: `${firstName(a)} and ${firstName(b)} have hardly spoken. What finally breaks the ice?`,
    })
  }
  if (cast.length > 2)
    out.push({
      key: 'all',
      text: `All ${cast.length} of them are stuck together while the doors are barred. Who takes charge, and who sulks?`,
    })
  return out
}

// ---------------------------------------------------------------------------
// A dwarf to meet

/** Grown, living citizens in a stable order, the pool a dwarf of the day is drawn from. */
export function meetablePool(units: FortUnit[]): FortUnit[] {
  return units.filter(isGrownCitizen).sort((a, b) => a.id - b.id)
}

/** The same dwarf all game day; `skip` steps to the next. */
export function dwarfOfTheDay(pool: FortUnit[], now: GameTime | null, skip = 0): FortUnit | null {
  if (!pool.length) return null
  const day = now ? now.year * 336 + Math.floor(now.tick / 1200) : 0
  return pool[(stableHash(`day:${day}`) + skip) % pool.length]
}

// ---------------------------------------------------------------------------
// Threads running through the fortress now

export interface Thread {
  key: string
  /** What kind of thread, for its mark. */
  kind: 'trouble' | 'mood' | 'grudge' | 'kindred' | 'loss' | 'longing' | 'life'
  tone: TieTone
  /** One line: what is going on. */
  title: string
  /** The question that makes it a scene. */
  prompt: string
  unitIds: number[]
  /** Set when the thread is a dwarf's trouble with a guide in the game. */
  concern?: { unitId: number; key: string }
}

const MAX_PER_KIND = 4

function worstConcern(unit: FortUnit, now: GameTime | null): Concern | null {
  return (
    unitConcerns(unit, now)
      .filter((c) => c.severity !== 'info' && c.key !== 'mood')
      .sort((a, b) => (a.severity === 'danger' ? -1 : 0) - (b.severity === 'danger' ? -1 : 0))[0] ??
    null
  )
}

/**
 * What is going on among the citizens that could become a scene: moods and
 * troubles first, then grudges and kindred spirits who share the map, then
 * losses and longings. Each thread names its cast.
 */
export function fortThreads(units: FortUnit[], now: GameTime | null, limit = 14): Thread[] {
  const citizens = units.filter((u) => isLiving(u) && u.flags.includes('citizen'))
  const onMap = new Map(citizens.map((u) => [u.id, u]))
  const kinds: Record<Thread['kind'], Thread[]> = {
    mood: [],
    trouble: [],
    grudge: [],
    kindred: [],
    loss: [],
    longing: [],
    life: [],
  }
  const pairs = new Set<string>()
  for (const unit of citizens) {
    const name = firstName(unit)
    const p = pronouns(unit)
    const sheet = sheetOf(unit)
    if (unit.mood) {
      const concern = unitConcerns(unit, now).find((c) => c.key === 'mood')
      kinds.mood.push({
        key: `mood:${unit.id}`,
        kind: 'mood',
        tone: concern?.severity === 'danger' ? 'bad' : 'neutral',
        title: `${name}: ${concern?.label.toLowerCase() ?? `${unit.mood.toLowerCase()} mood`}`,
        prompt: `What does ${name} mutter while ${p.they} ${verb(unit, 'work')}, and who dares bring ${p.them} what ${p.they} ${verb(unit, 'demand')}?`,
        unitIds: [unit.id],
        concern: concern ? { unitId: unit.id, key: 'mood' } : undefined,
      })
    }
    const worst = worstConcern(unit, now)
    if (worst && !unit.mood)
      kinds.trouble.push({
        key: `trouble:${unit.id}:${worst.key}`,
        kind: 'trouble',
        tone: worst.severity === 'danger' ? 'bad' : 'neutral',
        title: `${name}: ${worst.label.charAt(0).toLowerCase()}${worst.label.slice(1)}`,
        prompt:
          worst.key === 'stress'
            ? `Who notices ${name} is not ${p.self}, and what do they say?`
            : worst.key === 'wounds'
              ? `Who sits with ${name} while ${p.they} ${verb(unit, 'heal')}?`
              : `How does ${name} carry it, and who helps?`,
        unitIds: [unit.id],
        concern: { unitId: unit.id, key: worst.key },
      })
    if (!sheet) continue
    for (const person of sheet.people) {
      if (person.unit === null || person.unit === unit.id) continue
      const other = onMap.get(person.unit)
      const r = relationOf(person)
      if (other && r.group !== 'family' && r.group !== 'acquaintances') {
        const pair = [unit.id, other.id].sort((a, b) => a - b).join('-')
        const kind = r.group === 'foes' ? 'grudge' : (person.love ?? 0) >= 100 ? 'kindred' : null
        if (!kind || pairs.has(`${kind}:${pair}`)) continue
        pairs.add(`${kind}:${pair}`)
        const O = firstName(other)
        kinds[kind].push(
          kind === 'grudge'
            ? {
                key: `grudge:${pair}`,
                kind,
                tone: 'bad',
                title: foePhrase(name, O, r),
                prompt: 'Put them at the same table. Who speaks first?',
                unitIds: [unit.id, other.id],
              }
            : {
                key: `kindred:${pair}`,
                kind,
                tone: 'good',
                title: `${name} and ${O} are kindred spirits`,
                prompt: 'What do they share that no one else in the fortress does?',
                unitIds: [unit.id, other.id],
              },
        )
      }
    }
    const lost = sheet.people.find(
      (p) => !p.alive && p.kind !== 'known' && relationOf(p).group === 'family',
    )
    if (lost)
      kinds.loss.push({
        key: `loss:${unit.id}:${lost.hf}`,
        kind: 'loss',
        tone: 'neutral',
        title: `${name} lost ${p.their} ${relationOf(lost).label.toLowerCase()}, ${personName(lost)}`,
        prompt: `How does ${name} carry it, and who knows?`,
        unitIds: [unit.id],
      })
    const lonely = sheet.needs.find(
      (n) => (n[0] === 'BeWithFriends' || n[0] === 'BeWithFamily') && n[1] < -9999,
    )
    const prayer = sheet.needs.find((n) => n[0] === 'PrayOrMeditate' && n[1] < -9999)
    if (lonely)
      kinds.longing.push({
        key: `lonely:${unit.id}`,
        kind: 'longing',
        tone: 'neutral',
        title: `${name} has gone too long without ${lonely[0] === 'BeWithFamily' ? 'family' : 'friends'}`,
        prompt: `Who could ${name} turn to, and will ${p.they} ask?`,
        unitIds: [unit.id],
      })
    else if (prayer)
      kinds.longing.push({
        key: `faith:${unit.id}`,
        kind: 'longing',
        tone: 'neutral',
        title: `${name} has not been able to pray${prayer[3] ? ` to ${prayer[3]}` : ''}`,
        prompt: `Does ${p.their} faith waver, or harden?`,
        unitIds: [unit.id],
      })
    const wasted = sheet.skills.find(([, rating, , , , on]) => on === false && rating >= 10)
    if (wasted)
      kinds.longing.push({
        key: `wasted:${unit.id}`,
        kind: 'longing',
        tone: 'neutral',
        title: `${name} is ${skillRank(wasted[1]).toLowerCase()} at ${skillLabel(wasted[0], unit)}, and not allowed to do it`,
        prompt: `What does ${name} say about the work ${p.they} ${p.is} given instead?`,
        unitIds: [unit.id],
      })
    if (sheet.pregnant)
      kinds.life.push({
        key: `expecting:${unit.id}`,
        kind: 'life',
        tone: 'good',
        title: `${name} is expecting a child`,
        prompt: `Who does ${name} tell first?`,
        unitIds: [unit.id],
      })
  }
  const order: Thread['kind'][] = [
    'mood',
    'trouble',
    'grudge',
    'kindred',
    'loss',
    'longing',
    'life',
  ]
  for (const kind of order)
    kinds[kind].sort((a, b) => (a.tone === 'bad' ? -1 : 0) - (b.tone === 'bad' ? -1 : 0))
  // Round-robin, so one kind never crowds out the rest.
  const out: Thread[] = []
  for (let round = 0; round < MAX_PER_KIND && out.length < limit; round++)
    for (const kind of order) {
      const next = kinds[kind][round]
      if (next && out.length < limit) out.push(next)
    }
  return out
}
