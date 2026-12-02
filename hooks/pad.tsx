import type { ClientModule } from 'claude-code'

// The pad over the prompt that turns the view and keeps it there. The backdrop's own drag never reaches a mod, so the
// mod can't know where a drag left the view, and a click would name the wrong place; this pad hears the whole drag,
// says the angle as it goes, and on letting go tells the mod once, which turns the shader there and keeps it. The
// shader's values are sent as state, never as a stream: a stream would clear its buffers. Meanwhile the shader sees
// the same press (over the app, just above the prompt box) and turns the view as the pad is dragged: both count the
// drag in widths of the prompt box, the pad by the band's columns, the shader by its points, so where the view was
// let go and where the mod then aims it agree, near enough to ease from one to the other unseen.

// Props: the view's aim now (degrees aside to the right, and down), how far down and up it may look, and how many
// columns the band is wide (as wide as the prompt box).
export type PadProps = { yaw: number; pitch: number; lo: number; hi: number; cols: number }
type Drag = { x: number; y: number; yaw: number; pitch: number }
type PadState = { from?: Drag; yaw?: number; pitch?: number }

// Degrees a drag the band's (and the prompt box's) width turns the view (keep in step with PAD_TURN in hooks/iss.ts,
// 2.618 radians), and how many columns' width a row is tall.
export const TURN = 150
export const ROW_COLUMNS = 2.4
export const perColumn = (cols: number) => TURN / Math.max(cols > 0 ? cols : 80, 20)
// Less than this many cells is a click, not a drag.
const STILL = 0.3

const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// The angle in words: which way and how far, aside and up or down.
export function angleWords(yaw: number, pitch: number): string {
  const y = Math.round(yaw)
  const p = Math.round(pitch)
  if (y === 0 && p === 0) {
    return 'ahead'
  }
  const aside = y === 0 ? '' : `${y < 0 ? '◀' : '▶'} ${Math.abs(y)}°`
  const updown = p === 0 ? '' : `${p < 0 ? '▲' : '▼'} ${Math.abs(p)}°`

  return [aside, updown].filter(s => s !== '').join('  ')
}

const Pad: ClientModule<PadProps, PadState> = (props, surface) => {
  const { Box, Text } = surface.elements
  const now = surface.state ?? {}
  const drag = now.from

  surface.onPointer(e => {
    const x = e.fine?.x ?? e.x + 0.5
    const y = e.fine?.y ?? e.y + 0.5
    const from = surface.state?.from

    if (e.type === 'down') {
      if (e.button === 'left') {
        surface.setState({ from: { x, y, yaw: props.yaw, pitch: props.pitch }, yaw: props.yaw, pitch: props.pitch })
      }
      return
    }
    if (from === undefined || (e.type !== 'move' && e.type !== 'up')) {
      return
    }
    const k = perColumn(props.cols)
    const yaw = wrap(from.yaw + (x - from.x) * k)
    const pitch = clamp(from.pitch + (y - from.y) * k * ROW_COLUMNS, props.lo, props.hi)

    if (e.type === 'move') {
      surface.setState({ from, yaw, pitch })
      return
    }
    surface.setState({})
    if (Math.abs(x - from.x) >= STILL || Math.abs(y - from.y) >= STILL) {
      surface.post({ aim: { yaw, pitch } })
    }
  })

  const words = drag === undefined ? (props.yaw === 0 && props.pitch === 0 ? 'Look around' : angleWords(props.yaw, props.pitch)) : angleWords(now.yaw ?? 0, now.pitch ?? 0)

  return (
    <Box flexDirection="row" paddingX={1}>
      <Text bold={drag !== undefined} tabular wrap="truncate">
        {`✥ ${words}`}
      </Text>
    </Box>
  )
}

export default Pad
