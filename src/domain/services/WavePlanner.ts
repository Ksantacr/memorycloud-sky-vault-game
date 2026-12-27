import type { CollectibleVault } from '../collections/CollectibleVault'
import { WaveCrates } from '../collections/WaveCrates'
import { Crate } from '../entities/Crate'
import type { DriftTrajectoryStrategy } from '../motion/DriftTrajectoryStrategy'
import { DualRingWeaveTrajectory } from '../motion/DualRingWeaveTrajectory'
import { FigureEightOrbitTrajectory } from '../motion/FigureEightOrbitTrajectory'
import { GentleCrossTrajectory } from '../motion/GentleCrossTrajectory'
import { ProSpiralShuffleTrajectory } from '../motion/ProSpiralShuffleTrajectory'
import type { CrateContent, JetBrainsToolId } from '../types'
import { CratePosition } from '../value-objects/CratePosition'
import type { Lives } from '../value-objects/Lives'

export interface RandomSource {
  next(): number
}

export const WAVE_CLEAR_MS = 1150
export const STARTING_RING_RADIUS_SMALL = 2.4
export const STARTING_RING_RADIUS_LARGE = 2.6

export interface WaveTiming {
  readonly revealMs: number
  readonly wrapMs: number
  readonly driftMs: number
  readonly pickMs: number
  readonly waveClearMs: number
}

export interface WavePlan {
  readonly wave: number
  readonly timing: WaveTiming
  readonly crates: WaveCrates
  readonly startPositions: ReadonlyMap<string, CratePosition>
  readonly trajectory: DriftTrajectoryStrategy
}

const GENTLE_CROSS = new GentleCrossTrajectory()
const FIGURE_EIGHT = new FigureEightOrbitTrajectory()
const DUAL_RING = new DualRingWeaveTrajectory()
const PRO_SPIRAL = new ProSpiralShuffleTrajectory()

interface WaveCompositionSpec {
  readonly totalCrates: number
  readonly collectibles: number
  readonly bugs: number
  readonly coins: number
  readonly supportKind: 'time' | 'life' | 'none'
}

export class WavePlanner {
  plan(wave: number, vault: CollectibleVault, lives: Lives, random: RandomSource): WavePlan {
    const timing = timingForWave(wave)
    const spec = compositionForWave(wave, lives.isWounded())
    const contents = buildContents(spec, vault.unrescuedIds(), random)
    const shuffled = shuffle(contents, random)
    const positions = buildRingPositions(shuffled.length)
    const startPositions = new Map<string, CratePosition>()
    const crates = shuffled.map((content, index) =>
      createWaveCrate(wave, index, content, positions[index], startPositions),
    )

    return {
      wave,
      timing,
      crates: WaveCrates.from(crates),
      startPositions,
      trajectory: trajectoryForWave(wave),
    }
  }
}

function trajectoryForWave(wave: number): DriftTrajectoryStrategy {
  if (wave <= 2) {
    return GENTLE_CROSS
  }
  if (wave <= 4) {
    return FIGURE_EIGHT
  }
  if (wave <= 7) {
    return DUAL_RING
  }
  return PRO_SPIRAL
}

function timingForWave(wave: number): WaveTiming {
  if (wave <= 2) {
    return {
      revealMs: 2600,
      wrapMs: 650,
      driftMs: 4200,
      pickMs: 7000,
      waveClearMs: WAVE_CLEAR_MS,
    }
  }
  if (wave <= 4) {
    return {
      revealMs: 2300,
      wrapMs: 600,
      driftMs: 4600,
      pickMs: 6000,
      waveClearMs: WAVE_CLEAR_MS,
    }
  }
  if (wave <= 7) {
    return {
      revealMs: 2000,
      wrapMs: 550,
      driftMs: 4900,
      pickMs: 5000,
      waveClearMs: WAVE_CLEAR_MS,
    }
  }
  return {
    revealMs: 1800,
    wrapMs: 500,
    driftMs: 5200,
    pickMs: Math.max(4000, 4500 - (wave - 8) * 250),
    waveClearMs: WAVE_CLEAR_MS,
  }
}

function compositionForWave(wave: number, isWounded: boolean): WaveCompositionSpec {
  const isEven = wave % 2 === 0
  if (wave <= 2) {
    return {
      totalCrates: 5,
      collectibles: 2,
      bugs: 1,
      coins: 1,
      supportKind: 'time',
    }
  }
  if (wave === 3) {
    return {
      totalCrates: 6,
      collectibles: 3,
      bugs: 1,
      coins: 1,
      supportKind: 'time',
    }
  }
  if (wave === 4) {
    return {
      totalCrates: 6,
      collectibles: 3,
      bugs: 2,
      coins: isWounded ? 0 : 1,
      supportKind: isWounded ? 'life' : 'none',
    }
  }
  if (wave <= 7) {
    return {
      totalCrates: 7,
      collectibles: 3,
      bugs: 2,
      coins: 1,
      supportKind: isWounded ? 'life' : 'time',
    }
  }
  return {
    totalCrates: 8,
    collectibles: 3,
    bugs: isEven ? 2 : 3,
    coins: isEven ? 2 : 1,
    supportKind: isWounded ? 'life' : 'time',
  }
}

function buildContents(
  spec: WaveCompositionSpec,
  unrescuedIds: readonly JetBrainsToolId[],
  random: RandomSource,
): CrateContent[] {
  const pool = shuffle([...unrescuedIds], random)
  const chosenTools = pool.slice(0, spec.collectibles)
  const contents: CrateContent[] = chosenTools.map((toolId) => ({
    kind: 'collectible',
    toolId,
  }))

  const missingCollectibles = spec.collectibles - chosenTools.length
  appendFallbackPickups(contents, missingCollectibles)
  appendRepeated(contents, 'coin', spec.coins)
  appendSupport(contents, spec.supportKind)
  appendRepeated(contents, 'bug', spec.bugs)

  while (contents.length < spec.totalCrates) {
    contents.push({ kind: contents.length % 2 === 0 ? 'coin' : 'time' })
  }
  return contents.slice(0, spec.totalCrates)
}

function appendFallbackPickups(contents: CrateContent[], count: number): void {
  for (let index = 0; index < count; index += 1) {
    contents.push({ kind: index % 2 === 0 ? 'coin' : 'time' })
  }
}

function appendRepeated(
  contents: CrateContent[],
  kind: 'coin' | 'bug',
  count: number,
): void {
  for (let index = 0; index < count; index += 1) {
    contents.push({ kind })
  }
}

function appendSupport(
  contents: CrateContent[],
  kind: 'time' | 'life' | 'none',
): void {
  if (kind === 'none') {
    return
  }
  contents.push({ kind })
}

function buildRingPositions(count: number): CratePosition[] {
  const radius = count >= 7 ? STARTING_RING_RADIUS_LARGE : STARTING_RING_RADIUS_SMALL
  const startAngle = -Math.PI / 2
  const positions: CratePosition[] = []
  for (let index = 0; index < count; index += 1) {
    const angle = startAngle + (index / count) * Math.PI * 2
    positions.push(CratePosition.of(Math.cos(angle) * radius, Math.sin(angle) * radius))
  }
  return positions
}

function createWaveCrate(
  wave: number,
  index: number,
  content: CrateContent,
  position: CratePosition,
  startPositions: Map<string, CratePosition>,
): Crate {
  const id = `w${wave}-c${index}`
  startPositions.set(id, position)
  return Crate.create({
    id,
    content,
    position,
    contentsVisible: true,
  })
}

function shuffle<T>(items: readonly T[], random: RandomSource): T[] {
  const copy = [...items]
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const roll = Math.max(0, Math.min(0.999999, random.next()))
    const swapIndex = Math.floor(roll * (index + 1))
    const temp = copy[index]
    copy[index] = copy[swapIndex]
    copy[swapIndex] = temp
  }
  return copy
}
