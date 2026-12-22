import { useEffect, useRef, useState } from 'react'
import grapesjs from 'grapesjs'
import 'grapesjs/dist/css/grapes.min.css'
import { apiFetch } from './api'

const BLOCKS = [
  ['Heading', '<h2>Your heading</h2>'],
  ['Text', '<p>Write something here.</p>'],
  ['Picture', { type: 'image', classes: ['img-fluid'] }],
  ['Button', '<a class="btn btn-primary" href="#">Click here</a>'],
  ['Two columns', '<div class="container"><div class="row"><div class="col-md-6"><p>Left</p></div><div class="col-md-6"><p>Right</p></div></div></div>'],
  ['Section', '<section class="py-5"><div class="container"><h2>New section</h2><p>Add things here.</p></div></section>'],
]

export default function Builder({ site, page, onClose }) {
  const holder = useRef(null)
  const editor = useRef(null)
  const [status, setStatus] = useState('Loading…')
  const url = `/api/customer/sites/${site.slug}/builder/`
  const pageUrl = `${url}?page=${encodeURIComponent(page)}`

  useEffect(() => {
    let cancelled = false
    apiFetch(pageUrl)
      .then((data) => {
        if (cancelled) return
        const ed = grapesjs.init({
          container: holder.current,
          height: '100%',
          storageManager: false,
          canvas: { styles: data.styles },
          blockManager: { blocks: BLOCKS.map(([label, content]) => ({ id: label, label, content })) },
          assetManager: {
            uploadFile: async (e) => {
              const files = e.dataTransfer ? e.dataTransfer.files : e.target.files
              for (const file of files) {
                const body = new FormData()
                body.append('file', file)
                try {
                  const saved = await apiFetch(`${url}upload/`, { method: 'POST', body })
                  ed.AssetManager.add(saved.url)
                } catch (err) {
                  setStatus(err.message)
                }
              }
            },
          },
        })
        ed.on('load', () => {
          const doc = ed.Canvas.getDocument()
          const base = doc.createElement('base')
          base.href = data.base
          const style = doc.createElement('style')
          style.textContent = '[data-aos]{opacity:1!important;transform:none!important}'
          doc.head.prepend(base)
          doc.head.append(style)
        })
        ed.setComponents(data.html)
        if (data.css) ed.setStyle(data.css)
        editor.current = ed
        setStatus('')
      })
      .catch((err) => setStatus(err.message))
    return () => {
      cancelled = true
      editor.current?.destroy()
      editor.current = null
    }
  }, [pageUrl])

  async function publish() {
    const ed = editor.current
    setStatus('Publishing…')
    try {
      await apiFetch(pageUrl, { method: 'PUT', body: { html: ed.getHtml().replace(/^<body[^>]*>|<\/body>$/g, ''), css: ed.getCss({ avoidProtected: true }) } })
      setStatus('Published')
    } catch (err) {
      setStatus(err.message)
    }
  }

  async function reset() {
    if (!window.confirm('Remove your design and go back to the template page?')) return
    try {
      await apiFetch(pageUrl, { method: 'DELETE' })
      onClose()
    } catch (err) {
      setStatus(err.message)
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: '#fff', color: '#222', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', gap: 8, padding: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" onClick={onClose}>Close</button>
        <button type="button" onClick={() => editor.current?.UndoManager.undo()}>Undo</button>
        <button type="button" onClick={publish} disabled={status === 'Loading…'}>Publish page</button>
        <button type="button" onClick={reset}>Reset to template</button>
        <span>{status}</span>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}><div ref={holder} /></div>
    </div>
  )
}
