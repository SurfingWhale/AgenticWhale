import { h } from 'vue'
import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import Dashboard from './components/Dashboard.vue'
import LogoutButton from './components/LogoutButton.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, {
    'nav-bar-content-after': () => h(LogoutButton),
  }),
  enhanceApp({ app }) {
    app.component('Dashboard', Dashboard)
    // Installable app: register the service worker (static files only, never /api).
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator && location.protocol === 'https:') {
      const go = () => navigator.serviceWorker.register('/sw.js').catch(() => {})
      document.readyState === 'complete' ? go() : window.addEventListener('load', go)
    }
  },
} satisfies Theme
