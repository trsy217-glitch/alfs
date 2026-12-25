import { useEffect } from 'react'
import { Link } from 'react-router-dom'

// /diagnosis/new(2~6단계 설문) · /diagnosis/result/:id(이메일 게이트 + 결과 리포트) 전용 껍데기.
// /diagnosis 소개 페이지(public/rollout/alfs-diagnosis)와 같은 다크·골드 헤더/푸터만 씁니다.
// 예전 알프스 사이트의 헤더·푸터·플로팅 상담/주문 시트는 App.jsx 에서 이 주소들에 한해 끕니다.
export default function DiagShell({ children }) {
  // 상담 시트(ConsultSheet)는 App 바깥 형제로 그려지므로, 다크 테마를 body 클래스로도 이어 줍니다.
  useEffect(() => {
    document.body.classList.add('diag-dark')
    return () => document.body.classList.remove('diag-dark')
  }, [])

  return (
    <div className="diag-shell">
      <a href="#main" className="sr-only">본문으로 건너뛰기</a>
      <header className="diag-head">
        <div className="diag-head__in">
          <Link className="diag-brand" to="/diagnosis" aria-label="알프스 내 매장 진단 — 진단 안내로">
            <span className="diag-wordmark">ALFS</span>
            <span className="diag-brand__sep" aria-hidden="true" />
            <span className="diag-brand__sub">내 매장 진단</span>
          </Link>
          <nav className="diag-head__nav" aria-label="주요 이동">
            <Link className="diag-navlink" to="/">알프스 홈</Link>
            <Link className="diag-cta" to="/diagnosis">진단 처음부터</Link>
          </nav>
        </div>
      </header>
      {children}
      <footer className="diag-foot">
        <div className="diag-foot__in">
          <span className="diag-wordmark diag-wordmark--sm">ALFS</span>
          <p>알프스(AL.F.S) · 대표 이소영 · 서울특별시 마포구 월드컵북로 434, 지하 1층 136호(상암동)</p>
          <div className="diag-foot__links">
            <Link to="/">알프스 홈</Link>
            <Link to="/diagnosis">내 매장 진단</Link>
          </div>
          <p>© 2026 알프스(AL.F.S). All rights reserved.</p>
        </div>
      </footer>
    </div>
  )
}
