import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

// Ask the browser not to evict our IndexedDB data under storage pressure.
navigator.storage?.persist?.().catch(() => {})

// iOS Safari keeps the layout viewport when the keyboard opens, so bottom sheets
// would hide behind it. Track the visible area and lift sheets above the keyboard.
const vv = window.visualViewport
if (vv) {
  const update = () => {
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
    document.documentElement.style.setProperty('--kb', `${Math.round(kb)}px`)
    document.documentElement.style.setProperty('--vvh', `${Math.round(vv.height)}px`)
  }
  vv.addEventListener('resize', update)
  vv.addEventListener('scroll', update)
  update()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Notification tap while the app is open: the service worker asks us to navigate.
navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.type === 'navigate' && typeof e.data.url === 'string') location.href = e.data.url
})
