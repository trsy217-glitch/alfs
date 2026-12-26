// GA4 이벤트 보내기 — 측정 ID(G-41B0GXRYBB)는 index.html · public/rollout/*/index.html 에서 한 번만 config 합니다.
// window.gtag 가 없는 환경(광고 차단·오프라인·SSR)에서도 에러가 나지 않게 감쌉니다.
// ⚠️ 개인정보(가게 이름·이메일·전화번호·진단 원문·점수 등)는 파라미터로 보내지 않습니다.
//    비식별 값(source·step·channel)만 넘기세요.
export function trackEvent(name, params) {
  try {
    if (typeof window === 'undefined' || typeof window.gtag !== 'function') return
    window.gtag('event', name, params && typeof params === 'object' ? params : {})
  } catch (_) { /* GA4 로드 실패·차단 시 무시 */ }
}

// 같은 키로는 이 브라우저에서 한 번만 보냅니다(예: diag_complete — 결과당 1회).
export function trackEventOnce(key, name, params) {
  try {
    if (typeof window === 'undefined') return
    const storeKey = `alfs_ga_once_${key}`
    if (window.localStorage.getItem(storeKey)) return
    window.localStorage.setItem(storeKey, '1')
  } catch (_) { /* 저장소를 못 쓰면(사파리 비공개 등) 이번 호출만 보냄 */ }
  trackEvent(name, params)
}
