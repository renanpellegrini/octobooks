// Imagens para compartilhar (stories 1080×1920). Só dados do livro: capa,
// título, autor, série, editora e páginas. Nada de nota, ritmo ou tempo.
import octopusUrl from '../octobooks.png'
import type { EditionInfo, WorkInfo } from './pb'

const W = 1080
const H = 1920

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null)
    const img = new Image()
    if (!src.startsWith('/')) img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w } else cur = t
  }
  if (cur) lines.push(cur)
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines)
    cut[maxLines - 1] = cut[maxLines - 1].replace(/\s+\S*$/, '') + '…'
    return cut
  }
  return lines
}

function background(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#0f2536')
  g.addColorStop(1, '#0f3f3b')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // Uma mancha de tinta, bem discreta, atrás da capa.
  const r = ctx.createRadialGradient(W / 2, 760, 40, W / 2, 760, 620)
  r.addColorStop(0, 'rgba(30,158,148,0.35)')
  r.addColorStop(1, 'rgba(30,158,148,0)')
  ctx.fillStyle = r
  ctx.fillRect(0, 0, W, H)
}

function clothCover(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, title: string) {
  ctx.fillStyle = '#17867d'
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = '#eafaf7'
  ctx.font = '600 52px "Literata Variable", Georgia, serif'
  const lines = wrap(ctx, title, w - 90, 6)
  lines.forEach((l, i) => ctx.fillText(l, x + 45, y + 110 + i * 64))
}

async function footer(ctx: CanvasRenderingContext2D) {
  const octo = await loadImage(octopusUrl)
  if (octo) {
    const h = 150
    const w = (octo.width / octo.height) * h
    ctx.drawImage(octo, W / 2 - w / 2, H - 300, w, h)
  }
  ctx.textAlign = 'center'
  ctx.fillStyle = '#e6f0ec'
  ctx.font = '600 44px "Literata Variable", Georgia, serif'
  ctx.fillText('Octobooks', W / 2, H - 100)
}

async function deliver(canvas: HTMLCanvasElement, name: string) {
  const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, 'image/png'))
  if (!blob) throw new Error('falhou')
  const file = new File([blob], name, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return } catch { /* cancelado: baixa */ }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

export async function shareStory(work: WorkInfo, edition: EditionInfo | null | undefined) {
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  background(ctx)

  ctx.textAlign = 'center'
  ctx.fillStyle = '#8fd6cd'
  ctx.font = '500 38px "Onest Variable", system-ui, sans-serif'
  ctx.fillText('Terminei de ler', W / 2, 190)

  // Capa
  const cw = 560
  let ch = 840
  const img = await loadImage(edition?.cover || '')
  if (img) ch = Math.min(900, (img.height / img.width) * cw)
  const cx = W / 2 - cw / 2
  const cy = 260
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = 60
  ctx.shadowOffsetY = 24
  ctx.fillStyle = '#000'
  ctx.fillRect(cx, cy, cw, ch)
  ctx.restore()
  try {
    if (img) ctx.drawImage(img, cx, cy, cw, ch)
    else clothCover(ctx, cx, cy, cw, ch, work.title)
  } catch { clothCover(ctx, cx, cy, cw, ch, work.title) }

  // Textos
  let y = cy + ch + 120
  ctx.textAlign = 'center'
  ctx.fillStyle = '#f2f7f5'
  ctx.font = '600 68px "Literata Variable", Georgia, serif'
  for (const l of wrap(ctx, work.title, W - 160, 2)) { ctx.fillText(l, W / 2, y); y += 82 }
  ctx.fillStyle = '#b9d2ca'
  ctx.font = '400 42px "Onest Variable", system-ui, sans-serif'
  ctx.fillText(work.authors.join(', '), W / 2, y + 6)
  y += 70
  ctx.font = '400 34px "Onest Variable", system-ui, sans-serif'
  ctx.fillStyle = '#8fb3aa'
  if (work.series) {
    ctx.fillText(work.series.position ? `${work.series.name}, livro ${work.series.position}` : work.series.name, W / 2, y)
    y += 52
  }
  const meta = [edition?.publisher, edition?.pages ? `${edition.pages} páginas` : ''].filter(Boolean).join(', ')
  if (meta) ctx.fillText(meta, W / 2, y)

  await footer(ctx)
  await deliver(canvas, `octobooks-${work.slug}.png`)
}

/** Estante do ano: as capas lidas no ano, em grade. */
export async function shareYear(year: number, covers: { title: string; cover: string }[]) {
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  background(ctx)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#f2f7f5'
  ctx.font = '600 84px "Literata Variable", Georgia, serif'
  ctx.fillText(`Minha estante de ${year}`, W / 2, 210)

  const n = covers.length
  const cols = n <= 4 ? 2 : n <= 9 ? 3 : n <= 16 ? 4 : 5
  const gap = 28
  const areaW = W - 140
  const cw = (areaW - gap * (cols - 1)) / cols
  const chh = cw * 1.5
  const rows = Math.ceil(n / cols)
  const maxRows = Math.floor((H - 300 - 360) / (chh + gap))
  const shown = covers.slice(0, Math.max(1, Math.min(rows, maxRows)) * cols)
  const imgs = await Promise.all(shown.map((c) => loadImage(c.cover)))
  shown.forEach((c, i) => {
    const x = 70 + (i % cols) * (cw + gap)
    const y = 300 + Math.floor(i / cols) * (chh + gap)
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10
    ctx.fillStyle = '#000'; ctx.fillRect(x, y, cw, chh)
    ctx.restore()
    const img = imgs[i]
    try { if (img) ctx.drawImage(img, x, y, cw, chh); else throw 0 } catch {
      ctx.fillStyle = '#17867d'; ctx.fillRect(x, y, cw, chh)
      ctx.fillStyle = '#eafaf7'; ctx.textAlign = 'left'
      ctx.font = `600 ${Math.round(cw / 9)}px "Literata Variable", Georgia, serif`
      wrap(ctx, c.title, cw - 30, 5).forEach((l, k) => ctx.fillText(l, x + 15, y + 50 + k * (cw / 8)))
      ctx.textAlign = 'center'
    }
  })
  await footer(ctx)
  await deliver(canvas, `octobooks-estante-${year}.png`)
}
