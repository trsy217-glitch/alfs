import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Report from '../components/Report.jsx'
import { getResult, listResults, deleteResult, unlockResult, emailOk, normEmail, useDiagEmail } from '../lib/store.js'
import { ls } from '../lib/safeStorage.js'
import { resultText } from '../diagnosis/resultText.js'
import { downloadPdf, downloadImage } from '../lib/download.js'
import { useConsult } from '../components/consult.js'
import { trackEvent } from '../lib/ga.js'

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch { /* 아래 예비 방법 */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '-1000px'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch { return false }
}

// 결과 화면 맨 아래 선택형 공감 1문항 — 값은 비식별 코드만 GA4로 보냅니다.
const FEEDBACK = [
  { v: 'exact', l: '딱 맞았어요' },
  { v: 'similar', l: '비슷해요' },
  { v: 'diff', l: '조금 달라요' },
]
const fbKey = (id) => `alfs_diag_feedback_v1_${id}`

export default function DiagnosisResult() {
  const { id } = useParams()
  const sessionEmail = useDiagEmail()
  const consult = useConsult()
  const nav = useNavigate()
  const ref = useRef(null)
  const [row, setRow] = useState(null)
  const [delta, setDelta] = useState(null)
  const [state, setState] = useState('loading') // loading | ready | notfound
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  // 선택 입력: 결과를 이메일로 저장하기
  const [email, setEmail] = useState(sessionEmail)
  const [emailErr, setEmailErr] = useState('')
  const [savingEmail, setSavingEmail] = useState(false)
  const [saveNote, setSaveNote] = useState('')
  // 선택 문항: 진단 결과 공감
  const [fb, setFb] = useState('')

  useEffect(() => {
    const r = getResult(id)
    if (r.error) { setState('notfound'); return }
    setRow(r.data); setState('ready')
    if (r.data.email) setEmail(r.data.email)
    setFb(ls.get(fbKey(id), '') || '')
  }, [id])

  // 같은 이메일로 남긴 지난 진단과 총점을 비교합니다.
  useEffect(() => {
    if (!row?.email) { setDelta(null); return }
    const older = listResults(row.email).data
      .filter((x) => x.id !== row.id && new Date(x.created_at) < new Date(row.created_at))
    setDelta(older[0]?.total != null ? Number(row.result.total) - Number(older[0].total) : null)
  }, [row])

  // 선택 저장: 이메일을 적으면 시트에 기록하고, 같은 이메일로 지난 결과를 다시 볼 수 있게 합니다.
  const saveEmail = (e) => {
    e.preventDefault()
    if (savingEmail) return
    if (!emailOk(email)) { setEmailErr('이메일 주소를 정확히 입력해 주세요. 예: name@example.com'); return }
    setSavingEmail(true)
    setEmailErr('')
    unlockResult(id, email).then((r) => {
      setSavingEmail(false)
      if (r.error) { setEmailErr('진단 결과를 저장하지 못했습니다. 이 브라우저에서 진단한 결과인지 확인해 주세요.'); return }
      setRow(r.data)
      // GA4 — 이메일 저장(비식별 파라미터만. 이메일 원문은 보내지 않습니다)
      trackEvent('diag_email_save', { source: 'result_save' })
      setSaveNote('이메일로 저장했어요. 같은 이메일로 다시 진단하면 이전 결과와 점수 변화를 비교해 볼 수 있습니다.')
    })
  }

  const answerFeedback = (v) => {
    if (fb === v) return
    setFb(v)
    ls.set(fbKey(id), v)
    trackEvent('diag_feedback', { answer: v })
  }

  const fileBase = row ? `알프스_가게진단_${(row.shop_name || '우리가게').replace(/\s+/g, '')}_${new Date(row.created_at).toLocaleDateString('sv-SE')}` : ''

  const run = async (kind) => {
    setBusy(kind); setNote('')
    try {
      if (kind === 'copy') {
        const ok = await copyText(resultText(row.result, row.created_at))
        setNote(ok ? '진단 결과를 복사했어요. 카카오톡이나 메모에 붙여넣기 하세요.' : '복사하지 못했습니다. 화면에서 직접 선택해 복사해 주세요.')
      } else if (kind === 'pdf') {
        await downloadPdf(ref.current, `${fileBase}.pdf`)
        setNote('PDF를 내려받았어요.')
      } else {
        await downloadImage(ref.current, `${fileBase}.png`)
        setNote('이미지를 내려받았어요.')
      }
    } catch {
      setNote(kind === 'copy' ? '복사하지 못했습니다. 화면에서 직접 선택해 복사해 주세요.' : '파일을 만들지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요.')
    }
    setBusy('')
  }

  const remove = () => {
    deleteResult(id)
    ls.remove(fbKey(id))
    nav('/my', { replace: true })
  }

  if (state === 'loading') return <section className="section"><div className="wrap"><p className="muted">진단 결과를 불러오는 중…</p></div></section>
  if (state !== 'ready') {
    return (
      <section className="section">
        <div className="wrap">
          <h1 style={{ fontSize: 'var(--t-2xl)' }}>이 진단을 찾을 수 없습니다</h1>
          <p className="lead muted mt-s">진단 결과는 결과를 만든 브라우저에 저장됩니다. 진단한 기기에서 열어 주세요.</p>
          <div className="btn-row mt-m"><Link to="/diagnosis/new" className="btn btn--primary">새로 진단하기</Link><Link to="/my" className="btn btn--ghost">내 진단 기록</Link></div>
        </div>
      </section>
    )
  }

  return (
    <section className="section result-page">
      <div className="wrap">
        <div className="result-bar">
          <div>
            <p className="muted">내 매장 진단 결과</p>
            <p className="result-bar__lock">
              {row.email
                ? `${normEmail(row.email)} 로 저장된 진단입니다. 결과는 이 브라우저에서 볼 수 있습니다.`
                : '진단 결과는 이 브라우저에 저장되었습니다.'}
            </p>
          </div>
          <div className="btn-row">
            <button className="btn btn--ghost" onClick={() => run('copy')} disabled={!!busy}>{busy === 'copy' ? '복사하는 중…' : '결과 복사'}</button>
            <button className="btn btn--primary" onClick={() => run('pdf')} disabled={!!busy}>{busy === 'pdf' ? 'PDF 만드는 중…' : 'PDF 다운로드'}</button>
            <button className="btn btn--ghost" onClick={() => run('png')} disabled={!!busy}>{busy === 'png' ? '이미지 만드는 중…' : '이미지 저장'}</button>
          </div>
        </div>
        {note && <p className="ok" role="status">{note}</p>}

        <div ref={ref} className="report-wrap d2-wrap">
          <Report r={row.result} createdAt={row.created_at} delta={delta} />
        </div>

        {/* 하단 선택 1 — 결과를 이메일로 저장하기 (상담·광고 연락 동의와는 따로) */}
        <section className="result-save" aria-labelledby="result-save-title">
          <div className="result-save__head">
            <h2 id="result-save-title">결과를 이메일로 저장하기</h2>
            <p className="muted">이메일을 적어 두면 같은 이메일로 다시 진단했을 때 지난 결과와 점수 변화를 함께 볼 수 있어요. 이메일 없이도 결과는 지금 화면에서 모두 볼 수 있습니다.</p>
          </div>
          {!row.email ? (
            <form className="form result-save__form" onSubmit={saveEmail} noValidate>
              <div className="field">
                <label htmlFor="diag-save-email">이메일 주소</label>
                <input
                  id="diag-save-email"
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setEmailErr('') }}
                  placeholder="name@example.com"
                  autoComplete="email"
                  inputMode="email"
                  aria-invalid={!!emailErr}
                />
                {emailErr && <p className="err" role="alert">{emailErr}</p>}
                <p className="hint">같은 이메일을 다시 입력하면 이 브라우저에서 지난 진단 결과를 볼 수 있습니다.</p>
              </div>
              <button type="submit" className="btn btn--ghost" disabled={savingEmail}>
                {savingEmail ? '저장하는 중…' : '결과를 이메일로 저장하기'}
              </button>
            </form>
          ) : (
            <p className="ok" role="status">
              {saveNote || `${normEmail(row.email)} 이메일로 저장돼 있어요. 같은 이메일로 다시 진단하면 이전 결과와 점수 변화를 비교해 볼 수 있습니다.`}
            </p>
          )}
          <p className="result-save__consent">이메일은 진단 결과 저장과 다시 보기에만 씁니다. 상담·광고 연락은 따로 동의하신 경우에만 드립니다.</p>
          <details className="diag-privacy-details">
            <summary>진단 정보 수집 및 이용 안내</summary>
            <div className="diag-privacy-details__body">
              <p>본 진단은 매장의 온라인 노출 상태와 신규 고객 확보 환경을 점검하고, 개선 방향을 제공하기 위해 운영됩니다.</p>
              <p>입력하신 정보는 진단 결과 산출 및 서비스 운영·품질 확인 목적으로 활용되며, 서비스 관리자도 개별 응답을 확인할 수 있습니다.</p>
              <p>진단 결과 확인을 위한 이메일 주소와 가게 이름은 결과 제공 및 향후 재진단 시 이전 결과와 비교하는 데 활용되며, 사람 이름·전화번호는 받지 않습니다.</p>
              <p>상담·안내는 직접 요청하신 경우에만 진행됩니다.</p>
            </div>
          </details>
        </section>

        {/* 하단 선택 2 — 내 매장 개선방향 상담 (기존 상담 시트 유지) */}
        <div className="result-next">
          <div>
            <h2>내 매장 개선방향 상담</h2>
            <p className="muted">진단에서 짚은 1순위 약점부터 무엇을, 어떤 순서로 손볼지 함께 정리합니다.</p>
          </div>
          <div className="btn-row">
            <button className="btn btn--primary" onClick={() => { trackEvent('diag_consult_click', { source: 'result_next' }); consult.open() }}>내 매장 개선방향 상담받기</button>
          </div>
          <p className="result-next__legal">자가진단 참고용 · 매출·성과를 보장하지 않습니다</p>
          <Link to="/my" className="result-next__history">이전 진단 기록 보기</Link>
        </div>

        {/* 맨 아래 — 선택형 공감 1문항 (결과별 1회 저장 · 비식별 코드만 GA4로 전송) */}
        <section className="result-feedback" aria-labelledby="result-feedback-title">
          <h2 id="result-feedback-title">진단 결과가 실제 가게 상황과 맞았나요?</h2>
          <div className="result-feedback__btns" role="group" aria-labelledby="result-feedback-title">
            {FEEDBACK.map((o) => (
              <button
                type="button"
                key={o.v}
                className={`btn btn--ghost${fb === o.v ? ' is-on' : ''}`}
                aria-pressed={fb === o.v}
                onClick={() => answerFeedback(o.v)}
              >{o.l}</button>
            ))}
          </div>
          {fb && <p className="ok result-feedback__thanks" role="status">알려 주셔서 감사해요. 더 가게 상황에 맞는 진단으로 다듬는 데 쓰겠습니다.</p>}
        </section>

        <div className="result-foot">
          <Link to="/diagnosis/new">새로 진단하기</Link>
          <Link to="/my">내 진단 기록</Link>
          {!confirmDel
            ? <button className="linkish danger" onClick={() => setConfirmDel(true)}>이 진단 삭제</button>
            : <span className="confirm">삭제하면 되돌릴 수 없어요. <button className="linkish danger" onClick={remove}>삭제</button> <button className="linkish" onClick={() => setConfirmDel(false)}>취소</button></span>}
        </div>
      </div>
    </section>
  )
}
