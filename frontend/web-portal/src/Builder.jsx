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
  const [ed, setEd] = useState(null)
  const [sel, setSel] = useState(null)
  const [sheet, setSheet] = useState('')
  const picker = useRef(null)
  const phone = window.matchMedia('(max-width: 800px)').matches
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
          ...(phone ? { panels: { defaults: [] } } : {}),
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
        setEd(ed)
        ed.on('component:selected', (c) => setSel(c))
        ed.on('component:deselected', () => setSel(ed.getSelected() || null))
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

  // Adds after the selected item. Whole sections go after the selected section.
  function insert(content) {
    const root = ed.getWrapper()
    let target = ed.getSelected()
    if (target === root) target = null
    if (target && String(content).startsWith('<section')) {
      while (target.parent() && target.parent() !== root) target = target.parent()
    }
    const [added] = target
      ? target.parent().append(content, { at: target.index() + 1 })
      : root.append(content)
    ed.select(added)
    added.view?.el.scrollIntoView({ block: 'center' })
    setSheet('')
  }

  function move(step) {
    const list = sel.parent().components()
    const to = sel.index() + step
    if (to < 0 || to >= list.length) return
    const item = sel
    list.remove(item, { temporary: true })
    list.add(item, { at: to })
    ed.select(item)
  }

  async function pickPicture(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    setStatus('Uploading…')
    const body = new FormData()
    body.append('file', file)
    try {
      const saved = await apiFetch(`${url}upload/`, { method: 'POST', body })
      if (picker.current.replace && sel?.is('image')) sel.set('src', saved.url)
      else insert({ type: 'image', attributes: { src: saved.url, alt: '' }, style: { 'max-width': '100%' } })
      setStatus('')
    } catch (err) {
      setStatus(err.message)
    }
  }

  function choosePicture(replace) {
    picker.current.replace = replace
    picker.current.click()
  }

  const style = (values) => sel.addStyle(values)
  const resize = (step) => {
    const now = parseFloat(window.getComputedStyle(sel.view.el).fontSize) || 16
    style({ 'font-size': `${Math.max(10, Math.min(80, now + step))}px` })
  }
  const isText = sel && !sel.is('image') && sel.components().every((c) => c.is('textnode'))

  function setText(value) {
    const safe = value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')
    sel.components(safe)
  }

  const textNow = () => {
    const el = document.createElement('div')
    el.innerHTML = sel.getInnerHTML().replace(/<br\s*\/?>/g, '\n')
    return el.textContent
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
    <div className={phone ? 'bd bd-phone' : 'bd'}>
      <style>{CSS}</style>
      <div className="bd-row">
        <button type="button" onClick={onClose}>Close</button>
        <button type="button" onClick={() => ed?.UndoManager.undo()}>Undo</button>
        <button type="button" onClick={publish} disabled={!ed}>Publish</button>
        <button type="button" onClick={reset}>Reset</button>
        <span>{status}</span>
      </div>
      <div className="bd-canvas"><div ref={holder} /></div>
      <input ref={picker} type="file" accept="image/*" hidden onChange={pickPicture} />

      {phone && ed && (
        <>
          {sheet === 'add' && (
            <div className="bd-sheet bd-row">
              {BLOCKS.map(([label, content]) => (
                <button type="button" key={label} onClick={() => (label === 'Picture' ? (setSheet(''), choosePicture(false)) : insert(content))}>{label}</button>
              ))}
            </div>
          )}
          {sheet === 'edit' && sel && (
            <div className="bd-sheet">
              {isText && <textarea key={sel.cid} rows="3" defaultValue={textNow()} onChange={(e) => setText(e.target.value)} />}
              <div className="bd-row">
                <button type="button" onClick={() => resize(-2)}>A−</button>
                <button type="button" onClick={() => resize(2)}>A+</button>
                <button type="button" onClick={() => style({ 'font-weight': sel.getStyle()['font-weight'] === '700' ? '400' : '700' })}>Bold</button>
                {['left', 'center', 'right'].map((a) => (
                  <button type="button" key={a} onClick={() => style({ 'text-align': a })}>{a}</button>
                ))}
                <label>Text <input type="color" onChange={(e) => style({ color: e.target.value })} /></label>
                <label>Back <input type="color" onChange={(e) => style({ 'background-color': e.target.value, 'background-image': 'none' })} /></label>
              </div>
              {sel.is('image') && (
                <div className="bd-row">
                  <button type="button" onClick={() => choosePicture(true)}>Replace picture</button>
                  {[25, 50, 100].map((w) => (
                    <button type="button" key={w} onClick={() => style({ width: `${w}%`, height: 'auto' })}>{w}%</button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="bd-row">
            <button type="button" onClick={() => setSheet(sheet === 'add' ? '' : 'add')}>+ Add</button>
            {sel && sel !== ed.getWrapper() && (
              <>
                <button type="button" onClick={() => setSheet(sheet === 'edit' ? '' : 'edit')}>Edit</button>
                <button type="button" onClick={() => move(-1)}>↑</button>
                <button type="button" onClick={() => move(1)}>↓</button>
                <button type="button" onClick={() => sel.parent() && ed.select(sel.parent())}>Outer</button>
                <button type="button" onClick={() => { sel.remove(); ed.select(null); setSel(null); setSheet('') }}>Delete</button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

const CSS = `
.bd{position:fixed;inset:0;z-index:1000;background:#fff;color:#222;display:flex;flex-direction:column}
.bd-row{display:flex;flex-wrap:wrap;gap:6px;padding:6px;align-items:center;justify-content:center}
.bd-row button{width:auto;margin:0;min-height:40px;padding:6px 12px;font-size:14px}
.bd-row input[type=color]{width:44px;height:36px;padding:0}
.bd-canvas{flex:1;min-height:0}
.bd-sheet{border-top:1px solid #ccc;max-height:35vh;overflow:auto}
.bd-sheet textarea{width:100%;font-size:16px;box-sizing:border-box}
.bd-phone .gjs-cv-canvas{width:100%;height:100%;top:0;left:0}
.bd-phone .gjs-pn-panels{display:none}
`
