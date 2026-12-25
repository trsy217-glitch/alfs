import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

// 사이트를 새로 열면(PC·모바일 모두) 항상 홈 화면부터 보여 줍니다.
// - 브라우저 탭에서 처음 연 순간에만 홈으로 보내고, 그다음 사이트 안 이동은 그대로 둡니다.
// - 주소 끝에 ?stay 를 붙이면 그 페이지에 그대로 머뭅니다 (예: 홍보용 링크 /video-maker?stay).
// - 로그인 화면(Google 로그인 후 돌아오는 곳)과 약관·정책 페이지는 예외입니다.
// - 효소세상 제품(/products/enzyme)은 광고·문자로 링크를 받은 손님이 바로 상품을 보도록 예외로 둡니다.
// - 검색(구글·네이버·다음·빙 등)이나 AI 검색에서 들어온 사람, 검색 로봇은 찾던 페이지에 그대로 둡니다.
const KEY = 'alfs_opened'
// 약관·정책은 사이트 밖 링크(PG 심사·이메일 등)로 바로 열 수 있어야 하므로 홈으로 보내지 않습니다.
// 결제 결과(/payment/success · /payment/fail)도 토스 결제창에서 돌아오는 주소라 그대로 두어야 합니다.
const DIRECT = ['/terms', '/privacy', '/refund-policy', '/products/enzyme', '/products/cafe']
const BOT = /bot|crawl|spider|slurp|yeti|daum|bingpreview|google|naver|lighthouse|headless/i
const SEARCH = /(google|naver|daum|bing|yahoo|zum|duckduckgo|chatgpt|openai|perplexity|claude|gemini|copilot)\./i
const fromSearch = () => {
  if (BOT.test(navigator.userAgent || '')) return true
  try { return SEARCH.test(new URL(document.referrer).hostname) } catch { return false }
}

export default function HomeFirst() {
  const nav = useNavigate()
  const { pathname, search } = useLocation()
  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'
    let first = true
    try { first = !sessionStorage.getItem(KEY); sessionStorage.setItem(KEY, '1') } catch { /* 저장소를 못 쓰는 환경은 매번 처음으로 봄 */ }
    // 무료 가게 진단(/diagnosis → /diagnosis/new → /diagnosis/result/:id)과 내 진단 기록(/my)은
    // 다크·골드 진단 앱 화면이라 바로 열어도 홈으로 보내지 않습니다.
    const clean = pathname.replace(/\/+$/, '')
    const direct = DIRECT.includes(clean) || clean === '/my' || pathname.startsWith('/payment') || pathname.startsWith('/diagnosis')
    if (first && !fromSearch() && !direct && pathname !== '/' && pathname !== '/login' && !new URLSearchParams(search).has('stay')) nav('/', { replace: true })
    window.scrollTo(0, 0)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
