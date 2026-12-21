import { useEffect, useRef, useState } from 'react'
import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { useWebcam } from './hooks/useWebcam'
import { createHandLandmarker, getFourCornerBox, smoothBox, type SelectionBox } from './utils/handTracker'
import { createAnimeStylizer, stylizeRegion, type AnimeStylizer } from './utils/animeStylizer'

export function App() {
  const { videoRef, isReady, error } = useWebcam()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const landmarkerRef = useRef<HandLandmarker | null>(null)
  const boxRef = useRef<SelectionBox | null>(null)
  const stylizerRef = useRef<AnimeStylizer | null>(null)
  const isInferringRef = useRef(false)
  const animeCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const [trackerReady, setTrackerReady] = useState(false)
  const [backend, setBackend] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    createHandLandmarker().then((lm) => {
      if (cancelled) {
        lm.close()
        return
      }
      landmarkerRef.current = lm
      setTrackerReady(true)
    })
    return () => {
      cancelled = true
      landmarkerRef.current?.close()
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    createAnimeStylizer()
      .then((stylizer) => {
        if (cancelled) return
        stylizerRef.current = stylizer
        setBackend(stylizer.backend)
      })
      .catch((err) => {
        console.error('Failed to load anime model:', err)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!isReady) return
    let rafId = 0

    const render = () => {
      const video = videoRef.current
      const canvas = canvasRef.current
      if (video && canvas && video.readyState >= 2) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
        }
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.save()
          ctx.scale(-1, 1)
          ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height)
          ctx.restore()

          if (landmarkerRef.current) {
            const rawBox = getFourCornerBox(
              landmarkerRef.current,
              video,
              canvas.width,
              canvas.height,
              performance.now()
            )
            boxRef.current = rawBox ? smoothBox(boxRef.current, rawBox) : null
          }

          if (boxRef.current) {
            const { corners } = boxRef.current
            const xs = corners.map((c) => c.x)
            const ys = corners.map((c) => c.y)
            const minX = Math.max(0, Math.min(...xs))
            const minY = Math.max(0, Math.min(...ys))
            const width = Math.min(canvas.width, Math.max(...xs)) - minX
            const height = Math.min(canvas.height, Math.max(...ys)) - minY

            if (!isInferringRef.current && stylizerRef.current && width > 40 && height > 40) {
              isInferringRef.current = true
              stylizeRegion(stylizerRef.current, canvas, minX, minY, width, height)
                .then((out) => {
                  animeCanvasRef.current = out
                })
                .catch((err) => {
                  console.error('Inference error:', err)
                })
                .finally(() => {
                  isInferringRef.current = false
                })
            }

            if (animeCanvasRef.current && width > 40 && height > 40) {
              ctx.drawImage(animeCanvasRef.current, minX, minY, width, height)
            }

            // draw lines connecting the 4 corners
            ctx.strokeStyle = '#ff6ec7'
            ctx.lineWidth = 3
            ctx.beginPath()
            ctx.moveTo(corners[0].x, corners[0].y)
            for (let i = 1; i < corners.length; i++) {
              ctx.lineTo(corners[i].x, corners[i].y)
            }
            ctx.closePath()
            ctx.stroke()

            // draw the 4 corner dots
            ctx.fillStyle = '#ffffff'
            for (const c of corners) {
              ctx.beginPath()
              ctx.arc(c.x, c.y, 6, 0, Math.PI * 2)
              ctx.fill()
            }
          }
        }
      }
      rafId = requestAnimationFrame(render)
    }

    rafId = requestAnimationFrame(render)
    return () => cancelAnimationFrame(rafId)
  }, [isReady, videoRef])

  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', background: '#111', color: '#fff' }}>
      {error && <p>Camera error: {error}</p>}
      {!trackerReady && <p>Loading hand tracker...</p>}
      <p style={{ margin: 0, fontSize: 13, opacity: 0.8 }}>
        {backend ? `Anime model ready (${backend.toUpperCase()})` : 'Loading anime model...'}
      </p>
      <video ref={videoRef} playsInline muted style={{ display: 'none' }} />
      <canvas ref={canvasRef} style={{ maxWidth: '100%', borderRadius: 12 }} />
    </div>
  )
}

export default App