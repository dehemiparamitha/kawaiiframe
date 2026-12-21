import * as ort from 'onnxruntime-web'

ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web/dist/'

export const MODEL_SIZE = 256

export interface AnimeStylizer {
    session: ort.InferenceSession
    backend: string
    inputName: string
    outputName: string
    cropCanvas: HTMLCanvasElement
    outCanvas: HTMLCanvasElement
}

export async function createAnimeStylizer(modelPath = '/models/AnimeGANv2_Hayao.onnx'): Promise<AnimeStylizer> {
    let backend = 'webgpu'
    let session: ort.InferenceSession

    try {
        session = await ort.InferenceSession.create(modelPath, {
            executionProviders: ['webgpu', 'wasm'],
        })
    } catch {
        backend = 'wasm'
        session = await ort.InferenceSession.create(modelPath, {
            executionProviders: ['wasm'],
        })
    }

    const cropCanvas = document.createElement('canvas')
    cropCanvas.width = MODEL_SIZE
    cropCanvas.height = MODEL_SIZE

    const outCanvas = document.createElement('canvas')
    outCanvas.width = MODEL_SIZE
    outCanvas.height = MODEL_SIZE

    return {
        session,
        backend,
        inputName: session.inputNames[0],
        outputName: session.outputNames[0],
        cropCanvas,
        outCanvas,
    }
}

export async function stylizeRegion(
    stylizer: AnimeStylizer,
    sourceCanvas: HTMLCanvasElement,
    x: number,
    y: number,
    width: number,
    height: number
): Promise<HTMLCanvasElement> {
    const { session, inputName, outputName, cropCanvas, outCanvas } = stylizer
    const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true })!
    cropCtx.drawImage(sourceCanvas, x, y, width, height, 0, 0, MODEL_SIZE, MODEL_SIZE)

    const { data } = cropCtx.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE)
    const pixelCount = MODEL_SIZE * MODEL_SIZE
    const floatData = new Float32Array(3 * pixelCount)

    // Convert RGBA [0..255] -> NHWC [-1..1]
    for (let i = 0; i < pixelCount; i++) {
        const inIdx = i * 4
        const outIdx = i * 3
        floatData[outIdx] = data[inIdx] / 127.5 - 1
        floatData[outIdx + 1] = data[inIdx + 1] / 127.5 - 1
        floatData[outIdx + 2] = data[inIdx + 2] / 127.5 - 1
    }

    const inputTensor = new ort.Tensor('float32', floatData, [1, MODEL_SIZE, MODEL_SIZE, 3])
    const results = await session.run({ [inputName]: inputTensor })
    const output = results[outputName].data as Float32Array

    const outCtx = outCanvas.getContext('2d')!
    const outImageData = outCtx.createImageData(MODEL_SIZE, MODEL_SIZE)
    const outPixels = outImageData.data

    // Convert NHWC [-1..1] -> RGBA [0..255]
    for (let i = 0; i < pixelCount; i++) {
        const inIdx = i * 3
        const outIdx = i * 4
        outPixels[outIdx] = Math.min(255, Math.max(0, (output[inIdx] + 1) * 127.5))
        outPixels[outIdx + 1] = Math.min(255, Math.max(0, (output[inIdx + 1] + 1) * 127.5))
        outPixels[outIdx + 2] = Math.min(255, Math.max(0, (output[inIdx + 2] + 1) * 127.5))
        outPixels[outIdx + 3] = 255
    }

    outCtx.putImageData(outImageData, 0, 0)
    return outCanvas
}