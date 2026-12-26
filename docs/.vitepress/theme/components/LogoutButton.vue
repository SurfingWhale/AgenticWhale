<template>
  <form method="post" action="/api/auth/logout" class="aw-logout">
    <button type="submit">Keluar</button>
  </form>
</template>

<style scoped>
.aw-logout { display: flex; align-items: center; margin-left: 12px; }
.aw-logout button { font-size: 14px; font-weight: 500; color: var(--vp-c-text-2); padding: 4px 10px; border-radius: 6px; border: 1px solid var(--vp-c-divider); }
.aw-logout button:hover { color: var(--vp-c-brand-1); border-color: var(--vp-c-brand-1); }
</style>
