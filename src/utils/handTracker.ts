import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

export interface SelectionBox {
    x: number
    y: number
    distances: number[]
    corners: Array<{ x: number; y: number }>
}

export async function createHandLandmarker() {
    const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
    )
    return HandLandmarker.createFromOptions(vision, {
        baseOptions: {
            modelAssetPath:
                'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
            delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
    })
}

export function getFourCornerBox(
    landmarker: HandLandmarker,
    video: HTMLVideoElement,
    canvasWidth: number,
    canvasHeight: number,
    timestampMs: number
): SelectionBox | null {
    const result = landmarker.detectForVideo(video, timestampMs)
    if (!result.landmarks || result.landmarks.length < 2) return null

    let leftHand = null;
    let rightHand = null;

    for (let i = 0; i < 2; i++) {
        const handType = result.handedness[i][0].categoryName

        if (handType === 'Left') {
            leftHand = result.landmarks[i]
        } else if (handType === 'Right') {
            rightHand = result.landmarks[i]
        }
    }

    if (!leftHand || !rightHand) return null

    // left hand fingertips
    const leftThumb = leftHand[4]
    const leftIndex = leftHand[8]

    // right hand fingertips
    const rightThumb = rightHand[4]
    const rightIndex = rightHand[8]

    // convert normalized coordinates into canvas pixel coordinates
    const leftThumbX = (1 - leftThumb.x) * canvasWidth
    const leftThumbY = leftThumb.y * canvasHeight

    const leftIndexX = (1 - leftIndex.x) * canvasWidth
    const leftIndexY = leftIndex.y * canvasHeight

    const rightThumbX = (1 - rightThumb.x) * canvasWidth
    const rightThumbY = rightThumb.y * canvasHeight

    const rightIndexX = (1 - rightIndex.x) * canvasWidth
    const rightIndexY = rightIndex.y * canvasHeight

    const corners = [
        { x: leftThumbX, y: leftThumbY },   // top-left
        { x: rightThumbX, y: rightThumbY }, // top-right
        { x: rightIndexX, y: rightIndexY }, // bottom-right
        { x: leftIndexX, y: leftIndexY }    // bottom-left
    ]

    const distLeft = leftIndexY - leftThumbY
    const distRight = rightIndexY - rightThumbY
    const distTop = rightIndexX - leftIndexX
    const distBottom = rightThumbX - leftThumbX

    const distances = [
        distLeft,
        distRight,
        distTop,
        distBottom
    ]

    return { x: leftThumbX, y: leftThumbY, distances, corners }
}

export function smoothBox(
    prev: SelectionBox | null,
    next: SelectionBox,
    alpha = 0.35
): SelectionBox {

    if (!prev) return next

    const lerp = (a: number, b: number) =>
        a + (b - a) * alpha

    return {
        x: lerp(prev.x, next.x),
        y: lerp(prev.y, next.y),

        distances: next.distances.map((d, i) =>
            lerp(prev.distances[i], d)
        ) as [number, number, number, number],

        corners: next.corners.map((c, i) => ({
            x: lerp(prev.corners[i]?.x ?? c.x, c.x),
            y: lerp(prev.corners[i]?.y ?? c.y, c.y),
        })),
    }
}
