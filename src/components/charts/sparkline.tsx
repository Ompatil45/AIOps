'use client'

import { useEffect, useRef } from 'react'
import { useUi } from '@/store/ui'

export function Sparkline({
  values,
  color = 'var(--brand)',
}: {
  values: number[]
  color?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const theme = useUi((state) => state.theme)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const { width, height } = canvas
    ctx.clearRect(0, 0, width, height)
    if (values.length < 2) return

    const min = Math.min(...values) - 0.1
    const max = Math.max(...values) + 0.1
    const token = color.match(/^var\((--[\w-]+)\)$/)?.[1]
    ctx.strokeStyle = token
      ? getComputedStyle(canvas).getPropertyValue(token).trim()
      : color
    ctx.lineWidth = 2.4
    ctx.lineJoin = 'round'
    ctx.beginPath()
    values.forEach((value, index) => {
      const x = (index * (width - 2)) / (values.length - 1) + 1
      const y = height - 3 - ((value - min) * (height - 6)) / (max - min)
      if (index === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.stroke()

    ctx.lineTo(width, height)
    ctx.lineTo(0, height)
    ctx.closePath()
    const gradient = ctx.createLinearGradient(0, 0, 0, height)
    gradient.addColorStop(0, ctx.strokeStyle)
    gradient.addColorStop(1, 'transparent')
    ctx.fillStyle = gradient
    ctx.globalAlpha = 0.22
    ctx.fill()
    ctx.globalAlpha = 1
  }, [values, color, theme])

  return (
    <canvas
      ref={canvasRef}
      className="sparkline"
      width={288}
      height={74}
      aria-hidden="true"
    />
  )
}
