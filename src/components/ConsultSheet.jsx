import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import ChannelList from './ChannelList.jsx'
import { ChatIcon, CloseIcon } from './Icons.jsx'
import { trackEvent } from '../lib/ga.js'

// hideFab: /diagnosis/new·결과 화면처럼 플로팅 버튼을 끄고 버튼으로만 여는 화면
// diag: 내 매장 진단 전용 다크·골드 시트 (제목·안내 문구, 예전 사이트 /contact 링크 숨김)
export default function ConsultSheet({ open, onOpen, onClose, hideFab = false, diag = false }) {
  const { pathname } = useLocation()
  const hideFabAll = hideFab || pathname === '/diagnosis/new' || pathname === '/login'
  const closeRef = useRef(null)
  const fabRef = useRef(null)
  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const close = () => { onClose(); fabRef.current?.focus() }

  return (
    <>
      {!open && !hideFabAll && (
        <div className="fabs">
          <div className="fabs__row">
            {!pathname.startsWith('/diagnosis') && <Link to="/diagnosis" className="fab fab--line">내 매장 진단하기</Link>}
            {pathname !== '/video-maker' && <Link to="/video-maker" className="fab fab--line">홍보영상 만들기</Link>}
          </div>
          <button ref={fabRef} className="fab" onClick={onOpen} aria-haspopup="dialog">
            <ChatIcon /> 상담하기
          </button>
        </div>
      )}
      <div className={`sheet-backdrop ${open ? 'open' : ''}`} onClick={close} />
      <div className={`sheet ${open ? 'open' : ''} ${diag ? 'sheet--diag' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sheet-title" aria-hidden={!open}>
        <div className="sheet__head">
          <div>
            <h2 id="sheet-title">{diag ? '내 매장 개선방향 상담' : '무엇을 도와드릴까요?'}</h2>
            <p>{diag ? '진단 결과를 기준으로 바로 이야기할 수 있도록, 편한 채널을 골라 주세요.' : '편한 채널을 고르면 담당자와 바로 연결됩니다.'}</p>
          </div>
          <button ref={closeRef} className="icon-btn" onClick={close} aria-label="상담 창 닫기" tabIndex={open ? 0 : -1}><CloseIcon /></button>
        </div>
        {open && <ChannelList onChannelClick={diag ? (c) => trackEvent('diag_consult_click', { source: 'sheet_channel', channel: c.id }) : undefined} />}
        {!diag && <Link to="/contact" className="sheet__more" onClick={onClose}>상담 신청서 남기기 (답변 받을 연락처 등록)</Link>}
      </div>
    </>
  )
}
