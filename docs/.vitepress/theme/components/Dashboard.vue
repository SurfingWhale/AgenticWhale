<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'

type Health = { state: 'up' | 'down' | 'n/a'; code?: number; ms?: number; error?: string }
type App = { id: string; name: string; role: string; job: string; url?: string; repo?: string; site?: string; health: Health }
type Source = { id: string; name: string; state: 'ok' | 'partial' | 'down' | 'not set up'; facts: { label: string; value: string }[]; note?: string }
type Status = {
  at: string
  sources?: Source[]
  apps: App[]
  gateway: { sites: { site: string; env: string; set: boolean }[]; routes: { kind: string; app: string; env: string; set: boolean }[] }
}

const data = ref<Status | null>(null)
const error = ref('')
const loading = ref(false)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await fetch('/api/status', { credentials: 'same-origin', cache: 'no-store' })
    if (res.status === 401) { location.href = '/login?next=/'; return }
    if (!res.ok) throw new Error(`status ${res.status}`)
    data.value = await res.json()
  } catch (e: any) {
    error.value = navigator.onLine ? `Gagal ambil status (${e?.message || e})` : 'Lagi offline. Data terakhir gak bisa diambil.'
  } finally {
    loading.value = false
  }
}
onMounted(load)

// Fokus hari ini (/api/focus): the navigator's ranked next steps and the goals.
type FocusItem = { urutan: number; judul: string; tujuan_id: string; tujuan: string; jenis: string; skor: number; alasan: string[]; link?: string }
type Goal = { id: string; judul: string; prioritas: number; status: 'aktif' | 'ditahan' | 'selesai'; sumber: 'dia' | 'usulan'; langkah_berikut?: string; tenggat?: string; kata_dia?: string; proyek?: string }
type Grant = { id: string; label: string; scope: string; usedAt: number }
type Focus = { at: string; store: string | null; storeEnv?: string[]; storeError?: string; github: string | null; versi: number; pin: any; focus: FocusItem[]; drift: { peringatan: string[] }; goals: Goal[]; grants: Grant[]; ownerKey: boolean }
const nav = ref<Focus | null>(null)
const navError = ref('')
const navBusy = ref('')
async function loadFocus() {
  navError.value = ''
  try {
    const res = await fetch('/api/focus', { credentials: 'same-origin', cache: 'no-store' })
    if (res.status === 401) { location.href = '/login?next=/'; return }
    if (!res.ok) throw new Error(`status ${res.status}`)
    nav.value = await res.json()
  } catch (e: any) {
    navError.value = navigator.onLine ? `Gagal ambil fokus (${e?.message || e})` : 'Lagi offline.'
  }
}
async function navAction(body: Record<string, unknown>, key: string) {
  navBusy.value = key
  navError.value = ''
  try {
    const res = await fetch('/api/focus', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(j.error || `status ${res.status}`)
    await loadFocus()
  } catch (e: any) {
    navError.value = e?.message || String(e)
  } finally {
    navBusy.value = ''
  }
}
const setStatus = (g: Goal, status: Goal['status']) => navAction({ action: 'status', id: g.id, status, versi: nav.value?.versi }, `${g.id}:${status}`)
const approve = (g: Goal) => navAction({ action: 'setujui', id: g.id, versi: nav.value?.versi }, `${g.id}:ok`)
const disconnect = (gr: Grant) => navAction({ action: 'putus', grant: gr.id }, `grant:${gr.id}`)
const kindLabel = (k: string) => ({ fokus: 'Fokus lo', darurat: 'Darurat', tenggat: 'Tenggat', review: 'Nunggu lo', langkah: 'Langkah', setup: 'Setup' } as Record<string, string>)[k] || k
const kindTone = (k: string) => k === 'darurat' ? 'is-bad' : k === 'tenggat' || k === 'review' ? 'is-warn' : k === 'fokus' ? 'is-ok' : ''
const ago = (t: number) => t ? new Date(t).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-'
onMounted(loadFocus)
function reloadAll() { load(); loadFocus() }

// Face ID on this device (docs/public/passkey.js)
const faceId = ref<'checking' | 'on' | 'off' | 'unsupported'>('checking')
const faceMsg = ref('')
const faceBusy = ref(false)
const pk = () => (window as any).AWPasskey
let addOpts: any = null
async function prepare() {
  try { addOpts = await pk().prepareAdd() } catch (e: any) { addOpts = null; faceMsg.value = `Gak bisa nyiapin Face ID: ${e?.message || e}` }
}
async function checkFaceId() {
  for (let i = 0; i < 20 && !pk(); i++) await new Promise((r) => setTimeout(r, 100))
  if (!pk() || !pk().supported()) { faceId.value = 'unsupported'; return }
  faceId.value = (await pk().ready()) ? 'on' : 'off'
  if (faceId.value === 'off') await prepare()
}
// Called straight from the tap: no await before WebAuthn, or Safari won't open Face ID.
function addFaceId() {
  faceMsg.value = ''
  if (!addOpts || Date.now() - addOpts._at > 4 * 60_000) {
    faceMsg.value = 'Lagi nyiapin Face ID, tap sekali lagi ya.'
    prepare()
    return
  }
  faceBusy.value = true
  faceMsg.value = 'Nunggu Face ID…'
  const o = addOpts
  addOpts = null
  pk().addWith(o)
    .then(() => { faceId.value = 'on'; faceMsg.value = 'Face ID aktif di perangkat ini. Lain kali tinggal tap Masuk pakai Face ID.' })
    .catch((e: any) => { faceMsg.value = pk().explain(e); prepare() })
    .finally(() => { faceBusy.value = false })
}
async function forgetFaceId() {
  faceBusy.value = true
  try { await pk().forget(); faceId.value = 'off'; faceMsg.value = 'Face ID dilepas dari perangkat ini.'; await prepare() } finally { faceBusy.value = false }
}
onMounted(checkFaceId)

const apps = computed(() => data.value?.apps.filter((a) => a.role !== 'site') ?? [])
const sites = computed(() => data.value?.apps.filter((a) => a.role === 'site') ?? [])
const upCount = computed(() => data.value?.apps.filter((a) => a.health.state === 'up').length ?? 0)
const checkable = computed(() => data.value?.apps.filter((a) => a.health.state !== 'n/a').length ?? 0)
const siteSecret = (site?: string) => data.value?.gateway.sites.find((s) => s.site === site)
const sitesReady = computed(() => data.value?.gateway.sites.filter((s) => s.set).length ?? 0)
const leadRoute = computed(() => data.value?.gateway.routes.find((r) => r.kind === 'lead'))
const missing = computed(() => [
  ...(data.value?.gateway.routes.filter((r) => !r.set).map((r) => r.env) ?? []),
  ...(data.value?.gateway.sites.filter((s) => !s.set).map((s) => s.env) ?? []),
])
const when = computed(() => data.value ? new Date(data.value.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '')
const sourceLabel = (s: Source) => ({ ok: 'Lancar', partial: 'Sebagian', down: 'Gak jawab', 'not set up': 'Belum disetel' } as Record<string, string>)[s.state] || s.state
const sourceTone = (s: Source) => s.state === 'ok' ? 'is-ok' : s.state === 'down' ? 'is-bad' : 'is-warn'
const host = (u?: string) => (u ? new URL(u).host : '')
const label = (h: Health) => h.state === 'up' ? `Nyala${h.ms ? ` · ${h.ms} ms` : ''}` : h.state === 'down' ? (h.error || `Error ${h.code ?? ''}`) : 'Tanpa server'
</script>

<template>
  <div class="aw-dash">
    <header class="aw-head">
      <div>
        <h1>AgenticWhale</h1>
        <p class="aw-sub">Pintu masuk semua project lo.</p>
      </div>
      <div class="aw-actions">
        <span v-if="when" class="aw-muted">Dicek {{ when }}</span>
        <button class="aw-btn" :disabled="loading" @click="reloadAll">{{ loading ? 'Ngecek…' : 'Cek ulang' }}</button>
      </div>
    </header>

    <p v-if="error" class="aw-error" role="alert">{{ error }}</p>

    <section class="aw-stats" aria-label="Ringkasan">
      <div class="aw-stat"><span class="aw-num">{{ data ? `${upCount}/${checkable}` : '…' }}</span><span>app nyala</span></div>
      <div class="aw-stat"><span class="aw-num">{{ data ? `${sitesReady}/${data.gateway.sites.length}` : '…' }}</span><span>situs siap kirim lead</span></div>
      <div class="aw-stat" :class="leadRoute && !leadRoute.set ? 'is-warn' : ''">
        <span class="aw-num">{{ !data ? '…' : leadRoute?.set ? 'Siap' : 'Belum' }}</span><span>rute lead ke Sales Pal</span>
      </div>
    </section>

    <div class="aw-grid aw-nav-grid" aria-label="Fokus hari ini">
      <section class="aw-panel">
        <h2>Fokus hari ini</h2>
        <p v-if="navError" class="aw-error" role="alert">{{ navError }}</p>
        <p v-for="w in nav?.drift.peringatan ?? []" :key="w" class="aw-drift">{{ w }}</p>
        <ol class="aw-list aw-focus">
          <li v-for="f in nav?.focus ?? []" :key="`${f.urutan}-${f.judul}`" class="aw-row aw-focus-row">
            <span class="aw-rank">{{ f.urutan }}</span>
            <div class="aw-main">
              <a v-if="f.link" :href="f.link" target="_blank" rel="noopener noreferrer" class="aw-name aw-wrap">{{ f.judul }}</a>
              <span v-else class="aw-name aw-wrap">{{ f.judul }}</span>
              <span v-if="f.tujuan" class="aw-muted">{{ f.tujuan }}</span>
              <span class="aw-why">{{ f.alasan.join(' ') }}</span>
            </div>
            <span class="aw-tag" :class="kindTone(f.jenis)">{{ kindLabel(f.jenis) }}</span>
          </li>
          <li v-if="!nav && !navError" class="aw-muted aw-row">Lagi ngitung…</li>
          <li v-else-if="nav && !nav.focus.length" class="aw-muted aw-row aw-wrap">Belum ada yang perlu dikerjain. Tambah tujuan lewat AI: "isi tujuan gw di AgenticWhale".</li>
        </ol>
      </section>

      <section class="aw-panel">
        <h2>Tujuan lo</h2>
        <p v-if="nav && !nav.store" class="aw-muted">Tujuan belum bisa disimpen: sambungin Upstash Redis di Vercel (Storage) ke Production dulu.<template v-if="nav.storeEnv?.length"> Yang kebaca: {{ nav.storeEnv.join(', ') }}.</template></p>
        <p v-else-if="nav?.storeError" class="aw-muted">{{ nav.storeError }}</p>
        <ul class="aw-list">
          <li v-for="g in nav?.goals ?? []" :key="g.id" class="aw-row aw-goal" :class="`is-${g.status}`">
            <div class="aw-main">
              <span class="aw-name aw-wrap">{{ g.judul }}</span>
              <span class="aw-muted aw-wrap">Prioritas {{ g.prioritas }}<template v-if="g.tenggat"> · tenggat {{ g.tenggat }}</template><template v-if="g.langkah_berikut"> · {{ g.langkah_berikut }}</template></span>
              <span class="aw-goal-actions">
                <span v-if="g.sumber === 'usulan'" class="aw-tag is-warn">Usulan AI</span>
                <button v-if="g.sumber === 'usulan'" class="aw-mini" :disabled="!!navBusy" @click="approve(g)">Setujui</button>
                <button v-if="g.status !== 'aktif'" class="aw-mini" :disabled="!!navBusy" @click="setStatus(g, 'aktif')">Aktifin</button>
                <button v-if="g.status === 'aktif'" class="aw-mini" :disabled="!!navBusy" @click="setStatus(g, 'ditahan')">Tahan</button>
                <button v-if="g.status !== 'selesai'" class="aw-mini" :disabled="!!navBusy" @click="setStatus(g, 'selesai')">Selesai</button>
              </span>
            </div>
            <span class="aw-tag" :class="g.status === 'aktif' ? 'is-ok' : ''">{{ g.status }}</span>
          </li>
          <li v-if="nav && nav.store && !nav.goals.length" class="aw-muted aw-row aw-wrap">Belum ada tujuan. Sambungin MCP ke Claude, terus bilang "isi tujuan gw di AgenticWhale".</li>
        </ul>
      </section>
    </div>

    <section class="aw-panel" aria-label="Akses AI">
      <h2>Akses AI</h2>
      <p class="aw-muted">AI yang boleh pakai AgenticWhale lewat MCP (<code>/api/mcp</code>). Cara nyambungin: <a href="/03_ARCHITECTURE/NAVIGATOR">Nahkoda</a>.</p>
      <ul class="aw-list aw-short">
        <li v-if="nav?.ownerKey" class="aw-row"><div class="aw-main"><span class="aw-name">Kunci pemilik (AW_MCP_KEY)</span><span class="aw-muted">Buat Claude Code, Cursor, dll. Putus: hapus atau ganti di Vercel.</span></div><span class="aw-tag is-ok">Baca + catat</span></li>
        <li v-for="gr in nav?.grants ?? []" :key="gr.id" class="aw-row">
          <div class="aw-main"><span class="aw-name">{{ gr.label }}</span><span class="aw-muted">Terakhir dipakai {{ ago(gr.usedAt) }}</span></div>
          <span class="aw-tag">{{ gr.scope === 'write' ? 'Baca + catat' : 'Cuma baca' }}</span>
          <button class="aw-mini" :disabled="!!navBusy" @click="disconnect(gr)">Putus</button>
        </li>
        <li v-if="nav && !nav.ownerKey && !nav.grants.length" class="aw-muted aw-row">Belum ada AI yang nyambung.</li>
      </ul>
    </section>

    <section class="aw-panel" aria-label="Kabar dari app">
      <h2>Kabar dari app</h2>
      <div class="aw-sources">
        <article v-for="src in data?.sources ?? []" :key="src.id" class="aw-source">
          <header class="aw-source-head">
            <h3>{{ src.name }}</h3>
            <span class="aw-tag" :class="sourceTone(src)">{{ sourceLabel(src) }}</span>
          </header>
          <dl class="aw-facts">
            <template v-for="f in src.facts" :key="f.label">
              <dt>{{ f.label }}</dt><dd>{{ f.value }}</dd>
            </template>
          </dl>
          <p v-if="src.note" class="aw-note">{{ src.note }}</p>
        </article>
        <p v-if="!data && !error" class="aw-muted">Lagi nanya ke app…</p>
      </div>
    </section>

    <div class="aw-grid">
      <section class="aw-panel">
        <h2>Apps</h2>
        <ul class="aw-list">
          <li v-for="a in apps" :key="a.id" class="aw-row">
            <span class="aw-dot" :class="`is-${a.health.state}`" aria-hidden="true"></span>
            <div class="aw-main">
              <a v-if="a.url" :href="a.url" target="_blank" rel="noopener noreferrer" class="aw-name">{{ a.name }}</a>
              <a v-else-if="a.repo" :href="`https://github.com/${a.repo}`" target="_blank" rel="noopener noreferrer" class="aw-name">{{ a.name }}</a>
              <span class="aw-muted">{{ a.job }}</span>
            </div>
            <span class="aw-tag">{{ label(a.health) }}</span>
          </li>
          <li v-if="!data && !error" class="aw-muted aw-row">Lagi ngecek…</li>
        </ul>
      </section>

      <section class="aw-panel">
        <h2>Pintu lead</h2>
        <ul class="aw-list">
          <li v-for="s in sites" :key="s.id" class="aw-row">
            <span class="aw-dot" :class="`is-${s.health.state}`" aria-hidden="true"></span>
            <div class="aw-main">
              <a :href="s.url" target="_blank" rel="noopener noreferrer" class="aw-name">{{ s.name }}</a>
              <span class="aw-muted">{{ host(s.url) }}</span>
            </div>
            <span class="aw-tag" :class="siteSecret(s.site)?.set ? 'is-ok' : 'is-warn'">{{ siteSecret(s.site)?.set ? 'Secret ada' : 'Secret belum' }}</span>
          </li>
        </ul>
      </section>
    </div>

    <section class="aw-panel" v-if="missing.length">
      <h2>Yang masih nunggu lo</h2>
      <p class="aw-muted">Isi di Vercel → agentic-whale → Settings → Environment Variables (Production). Nilainya acak, 32+ karakter, sama persis dengan pasangannya di app/situs tujuan.</p>
      <ul class="aw-list aw-short">
        <li v-for="m in missing" :key="m" class="aw-row"><code>{{ m }}</code></li>
      </ul>
    </section>

    <section class="aw-panel aw-faceid" aria-label="Face ID">
      <h2>Face ID</h2>
      <p class="aw-muted" v-if="faceId === 'checking'">Ngecek…</p>
      <p class="aw-muted" v-else-if="faceId === 'unsupported'">Browser ini gak dukung passkey.</p>
      <p class="aw-muted" v-else-if="faceId === 'on'">Aktif di perangkat ini.</p>
      <p class="aw-muted" v-else>Belum aktif di perangkat ini. Sekali aktifin, login cukup pakai Face ID.</p>
      <div class="aw-actions">
        <button v-if="faceId === 'off'" class="aw-btn" :disabled="faceBusy" @click="addFaceId">Aktifin Face ID</button>
        <button v-if="faceId === 'on'" class="aw-btn" :disabled="faceBusy" @click="forgetFaceId">Lepas dari perangkat ini</button>
      </div>
      <p v-if="faceMsg" class="aw-note">{{ faceMsg }}</p>
    </section>

    <section class="aw-panel">
      <h2>Library</h2>
      <nav class="aw-links">
        <a href="/library">Semua dokumen</a>
        <a href="/03_ARCHITECTURE/SYSTEM_OVERVIEW">Arsitektur</a>
        <a href="/03_ARCHITECTURE/LEAD_ROUTING">Lead routing</a>
        <a href="/03_ARCHITECTURE/SECURITY">Keamanan</a>
        <a href="/02_GOALS_AND_ROADMAP/ROADMAP">Roadmap</a>
        <a href="/08_DECISIONS/">Keputusan (ADR)</a>
      </nav>
    </section>
  </div>
</template>

<style scoped>
.aw-dash { max-width: 1100px; margin: 0 auto; padding: 32px 24px 64px; }
.aw-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
.aw-head h1 { font-size: 28px; font-weight: 700; margin: 0; line-height: 1.2; }
.aw-sub { margin: 4px 0 0; color: var(--vp-c-text-2); }
.aw-actions { display: flex; align-items: center; gap: 12px; }
.aw-btn { border: 1px solid var(--vp-c-brand-1); color: var(--vp-c-brand-1); border-radius: 8px; padding: 6px 14px; font-weight: 600; }
.aw-btn:disabled { opacity: .6; }
.aw-error { background: var(--vp-c-danger-soft); color: var(--vp-c-danger-1); padding: 10px 14px; border-radius: 8px; }
.aw-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 16px; }
.aw-stat { background: var(--vp-c-bg-soft); border: 1px solid var(--vp-c-divider); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 2px; }
.aw-stat.is-warn { border-color: var(--vp-c-warning-1); }
.aw-num { font-size: 24px; font-weight: 700; }
.aw-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; }
.aw-panel { background: var(--vp-c-bg-soft); border: 1px solid var(--vp-c-divider); border-radius: 12px; padding: 16px; margin-bottom: 16px; }
.aw-grid .aw-panel { margin-bottom: 0; }
.aw-panel h2 { font-size: 16px; font-weight: 600; margin: 0 0 10px; border: 0; padding: 0; }
/* Lists that can grow scroll inside a box of fixed height. */
.aw-list { list-style: none; padding: 0; margin: 0; height: 340px; overflow-y: auto; }
.aw-list.aw-short { height: 160px; }
.aw-row { display: flex; align-items: center; gap: 10px; padding: 8px 4px; border-bottom: 1px solid var(--vp-c-divider); margin: 0; }
.aw-main { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.aw-name { font-weight: 600; text-decoration: none; }
.aw-muted { color: var(--vp-c-text-2); font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aw-panel > .aw-muted { white-space: normal; margin: 0 0 8px; }
.aw-tag { font-size: 12px; white-space: nowrap; padding: 2px 8px; border-radius: 999px; background: var(--vp-c-default-soft); }
.aw-tag.is-ok { background: var(--vp-c-success-soft); color: var(--vp-c-success-1); }
.aw-tag.is-warn { background: var(--vp-c-warning-soft); color: var(--vp-c-warning-1); }
.aw-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; background: var(--vp-c-text-3); }
.aw-dot.is-up { background: var(--vp-c-success-1); }
.aw-dot.is-down { background: var(--vp-c-danger-1); }
.aw-sources { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.aw-source { background: var(--vp-c-bg); border: 1px solid var(--vp-c-divider); border-radius: 10px; padding: 12px; height: 230px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
.aw-source-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.aw-source-head h3 { font-size: 15px; font-weight: 600; margin: 0; }
.aw-facts { display: grid; grid-template-columns: auto 1fr; gap: 4px 10px; margin: 0; font-size: 13px; }
.aw-facts dt { color: var(--vp-c-text-2); }
.aw-facts dd { margin: 0; font-weight: 500; overflow-wrap: anywhere; }
.aw-note { font-size: 12px; color: var(--vp-c-text-2); margin: auto 0 0; line-height: 1.4; }
.aw-tag.is-bad { background: var(--vp-c-danger-soft); color: var(--vp-c-danger-1); }
.aw-faceid .aw-actions { margin-top: 8px; }
.aw-faceid p { margin: 0; }
.aw-links { display: flex; flex-wrap: wrap; gap: 8px; }
.aw-links a { padding: 6px 12px; border-radius: 8px; background: var(--vp-c-default-soft); text-decoration: none; font-weight: 500; }
/* Fokus hari ini, Tujuan lo, Akses AI */
.aw-nav-grid > .aw-panel { min-width: 0; }
.aw-focus-row, .aw-goal { align-items: flex-start; }
.aw-rank { flex: none; width: 24px; height: 24px; border-radius: 50%; background: var(--vp-c-default-soft); font-size: 13px; font-weight: 700; display: grid; place-items: center; }
.aw-wrap { white-space: normal; overflow-wrap: anywhere; }
.aw-why { font-size: 13px; color: var(--vp-c-text-2); line-height: 1.4; }
.aw-drift { font-size: 13px; margin: 0 0 8px; padding: 8px 10px; border-radius: 8px; background: var(--vp-c-warning-soft); color: var(--vp-c-warning-1); line-height: 1.4; }
.aw-goal-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; align-items: center; }
.aw-goal.is-selesai .aw-name, .aw-goal.is-ditahan .aw-name { color: var(--vp-c-text-2); }
.aw-mini { font-size: 12px; padding: 2px 10px; border-radius: 999px; border: 1px solid var(--vp-c-divider); background: var(--vp-c-bg); cursor: pointer; }
.aw-mini:disabled { opacity: .5; cursor: default; }
@media (max-width: 760px) {
  .aw-grid, .aw-stats, .aw-sources { grid-template-columns: 1fr; }
  .aw-list { height: 300px; }
}
</style>
