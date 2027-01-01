import { useEffect, useRef, useState } from 'react'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export function PdfViewer({ storedName, filename }: { storedName: string; filename: string }) {
  const [error, setError] = useState<string | null>(null)
  const [pageCount, setPageCount] = useState(0)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    const render = async () => {
      try {
        setError(null)
        const data = await window.battletech.readPdf(storedName)
        const pdf = await getDocument({ data: new Uint8Array(data) }).promise
        if (cancelled) return
        setPageCount(pdf.numPages)
        const wrap = wrapRef.current
        if (!wrap) return
        wrap.innerHTML = ''
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i)
          const viewport = page.getViewport({ scale: 1.2 })
          const canvas = document.createElement('canvas')
          canvas.width = viewport.width
          canvas.height = viewport.height
          const ctx = canvas.getContext('2d')
          if (!ctx) continue
          await page.render({ canvasContext: ctx, viewport, canvas }).promise
          wrap.appendChild(canvas)
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      }
    }
    void render()
    return () => {
      cancelled = true
    }
  }, [storedName])

  return (
    <div>
      <div className="muted small" style={{ marginBottom: 8 }}>
        {filename} {pageCount ? `· ${pageCount} page${pageCount === 1 ? '' : 's'}` : ''}
      </div>
      {error && <div className="banner error">Could not open PDF: {error}</div>}
      <div className="pdf-canvas-wrap" ref={wrapRef} data-testid="pdf-viewer" />
    </div>
  )
}
