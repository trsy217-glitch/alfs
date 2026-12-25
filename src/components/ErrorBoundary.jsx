import { Component } from 'react'

// 배포가 바뀌는 순간, 열려 있던 탭이 옛날 해시의 지연 청크(진단·영상 만들기 등)를 부르다
// 실패하면 "화면을 그리는 중 문제가 생겼습니다" 대신 한 번 자동으로 새로고침해 새 배포를 받습니다.
// (같은 탭에서 두 번 넘기지 않도록 sessionStorage 로 표시해 무한 새로고침을 막습니다.)
const CHUNK_ERR = /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk|Loading CSS chunk|Unable to preload CSS/i
const RELOAD_KEY = 'alfs_chunk_reload'

// 화면을 그리다 오류가 나도 사이트 전체가 빈 화면이 되지 않도록 감싸는 안전장치입니다.
// 평소에는 아무것도 그리지 않습니다 (자식만 그대로 보여 줍니다).
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    console.error('[alfs] 화면 오류', error)
    const text = `${error?.name || ''} ${error?.message || ''}`
    if (CHUNK_ERR.test(text)) {
      try {
        if (!sessionStorage.getItem(RELOAD_KEY)) {
          sessionStorage.setItem(RELOAD_KEY, '1')
          window.location.reload()
        }
      } catch { /* 저장소를 못 쓰는 환경에서는 그냥 오류 화면을 보여 줍니다 */ }
    }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section className="section page-error" role="alert">
        <div className="wrap" style={{ maxWidth: 640 }}>
          <div className="panel">
            <h1 style={{ fontSize: 'var(--t-2xl)', marginBottom: 10 }}>화면을 그리는 중 문제가 생겼습니다</h1>
            <p className="muted">잠시 후 다시 시도해 주세요. 진단 기록은 이 브라우저에 저장되어 있습니다.</p>
            <div className="btn-row mt-m">
              <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>새로고침</button>
              <a className="btn btn--ghost" href="/my">내 진단 기록</a>
            </div>
          </div>
        </div>
      </section>
    )
  }
}
