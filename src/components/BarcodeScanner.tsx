import { useEffect, useRef, useState } from 'react'
import { Sheet } from './ui'

type Detector = { detect: (src: CanvasImageSource | Blob) => Promise<{ rawValue: string }[]> }
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']

/** Native BarcodeDetector where available, otherwise the bundled ZXing (WASM) version. */
async function createDetector(): Promise<Detector> {
  const Native = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector
  if (Native) return new Native({ formats: FORMATS })
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  prepareZXingModule({
    overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
  })
  return new BarcodeDetector({ formats: FORMATS as never }) as unknown as Detector
}

/** Live camera barcode scanner; falls back to taking a photo of the barcode. */
export function BarcodeScanner({ open, onClose, onCode }: { open: boolean; onClose: () => void; onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'starting' | 'scanning' | 'nocamera'>('starting')
  const [manual, setManual] = useState('')

  useEffect(() => {
    if (!open) return
    let stream: MediaStream | undefined
    let stop = false
    let timer: number | undefined
    setStatus('starting')
    ;(async () => {
      try {
        const detector = await createDetector()
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        if (stop) return
        const v = video.current!
        v.srcObject = stream
        await v.play()
        setStatus('scanning')
        const tick = async () => {
          if (stop) return
          try {
            if (v.readyState >= 2) {
              const codes = await detector.detect(v)
              const code = codes.find((c) => /^\d{8,14}$/.test(c.rawValue))?.rawValue
              if (code && !stop) {
                stop = true
                navigator.vibrate?.(50)
                onCode(code)
                return
              }
            }
          } catch {
            /* keep scanning */
          }
          timer = window.setTimeout(tick, 250)
        }
        tick()
      } catch {
        if (!stop) setStatus('nocamera')
      }
    })()
    return () => {
      stop = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [open, onCode])

  const fromPhoto = async (file?: File) => {
    if (!file) return
    try {
      const detector = await createDetector()
      const bmp = await createImageBitmap(file)
      const code = (await detector.detect(bmp)).find((c) => /^\d{8,14}$/.test(c.rawValue))?.rawValue
      if (code) onCode(code)
      else setStatus('nocamera')
    } catch {
      setStatus('nocamera')
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Barcode scannen">
      <div className="scanner">
        <video ref={video} playsInline muted className="scanner__video" />
        <div className="scanner__frame" />
        {status !== 'scanning' && (
          <div className="scanner__msg">
            {status === 'starting' ? 'Kamera wird gestartet …' : 'Kein Barcode erkannt oder keine Kamera-Freigabe.'}
          </div>
        )}
      </div>
      <div className="stack" style={{ marginTop: 12 }}>
        <button className="btn btn--block" onClick={() => fileInput.current?.click()}>
          Foto vom Barcode aufnehmen
        </button>
        <form
          style={{ display: 'flex', gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault()
            if (/^\d{8,14}$/.test(manual)) onCode(manual)
          }}
        >
          <input
            className="input"
            inputMode="numeric"
            placeholder="Nummer eintippen"
            value={manual}
            onChange={(e) => setManual(e.target.value.replace(/\D/g, ''))}
            style={{ flex: 1 }}
          />
          <button className="btn" disabled={!/^\d{8,14}$/.test(manual)}>
            Suchen
          </button>
        </form>
      </div>
      <input ref={fileInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => fromPhoto(e.target.files?.[0])} />
    </Sheet>
  )
}
