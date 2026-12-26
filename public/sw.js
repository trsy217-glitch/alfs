/* 알프스 공개 사이트(alfs.kr) 서비스 워커 — 홈 화면 설치용 가벼운 껍데기
   - 화면(HTML·내비게이션), /api, 다른 주소(폰트·GA 등) 요청은 건드리지 않습니다.
     → 늘 네트워크에서 최신 배포를 그대로 받아옵니다(구버전 페이지 고착 없음).
   - 캐시하는 것은 앱 아이콘·매니페스트 같은 정적 파일 몇 개뿐입니다.
   - 재고관리 앱(/stock)은 자체 서비스 워커(/stock-sw.js, 범위 /stock)를 씁니다. */
const CACHE = 'alfs-shell-v1'
const SHELL = [
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
]

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(SHELL.map((url) => c.add(url).catch(() => {}))))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('alfs-shell-') && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  if (req.mode === 'navigate') return // 화면은 캐시하지 않음 — 항상 네트워크
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return
  if (!SHELL.includes(url.pathname)) return

  // 정적 껍데기만 캐시 우선(없으면 네트워크에서 받아 캐시에 넣음)
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok) {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {})
      }
      return res
    }))
  )
})
