import { useEffect, useRef, useState } from 'react'

export function useWebcam() {
    const videoRef = useRef<HTMLVideoElement | null>(null)
    const [isReady, setIsReady] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        let stream: MediaStream | null = null
        let cancelled = false

        async function startCamera() {
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
                    audio: false,
                })
                if (cancelled) {
                    stream.getTracks().forEach((t) => t.stop())
                    return
                }
                const video = videoRef.current
                if (video) {
                    video.srcObject = stream
                    video.onloadedmetadata = () => {
                        video.play()
                        setIsReady(true)
                    }
                }
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to access webcam')
            }
        }

        startCamera()

        return () => {
            cancelled = true
            stream?.getTracks().forEach((t) => t.stop())
        }
    }, [])

    return { videoRef, isReady, error }
}