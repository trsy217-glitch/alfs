import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { listResults, emailOk, emailSession, useDiagEmail } from '../lib/store.js'
import { categoryById } from '../diagnosis/questions.js'

const NOT_READY_MESSAGE = '이메일 인증 서버 연동 준비 중입니다.'

// 이메일 6자리 인증코드 발송·확인 (서버리스 api/diagnosis-auth.js → 대표님 측 Apps Script)
async function postAuth(body) {
  const resp = await fetch('/api/diagnosis-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  let data = null
  try { data = await resp.json() } catch { /* JSON 아님 */ }
  if (data && typeof data === 'object') return data
  return { ok: false, code: 'upstream_error', message: '이메일 인증 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.' }
}

const dateText = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('ko-KR')
}

// 다른 기기에서 진단했던 기록 불러오기 — 이메일 → 6자리 인증코드 → 일치하면 과거 진단 목록 표시
function CloudHistory({ initialEmail = '' }) {
  const fid = useId()
  const [email, setEmail] = useState(initialEmail)
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [msg, setMsg] = useState('')
  const [msgKind, setMsgKind] = useState('') // '' | 'err' | 'ok' | 'note'
  const [rows, setRows] = useState(null)

  const emailId = `${fid}-email`
  const codeId = `${fid}-code`

  const changeEmail = (v) => {
    setEmail(v)
    // 인증코드는 이메일마다 다르므로, 이메일을 바꾸면 받은 코드 상태를 초기화합니다.
    if (sent || rows || msg) { setSent(false); setCode(''); setRows(null); setMsg(''); setMsgKind('') }
  }

  const askCode = async (e) => {
    e.preventDefault()
    if (sending) return
    const em = email.trim()
    if (!emailOk(em)) { setMsgKind('err'); setMsg('이메일 주소를 정확히 입력해 주세요.'); return }
    setSending(true); setMsg(''); setMsgKind('')
    try {
      const r = await postAuth({ action: 'sendCode', email: em })
      if (r.ok) {
        setSent(true); setCode(''); setRows(null)
        setMsgKind('ok')
        setMsg(r.message || '인증코드를 보냈습니다. 메일함에서 6자리 코드를 확인해 주세요.')
      } else if (r.code === 'auth_not_ready') {
        setMsgKind('note'); setMsg(r.message || NOT_READY_MESSAGE)
      } else {
        setMsgKind('err'); setMsg(r.message || '인증코드를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.')
      }
    } catch {
      setMsgKind('err'); setMsg('서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    }
    setSending(false)
  }

  const verifyCode = async (e) => {
    e.preventDefault()
    if (verifying) return
    const em = email.trim()
    if (!emailOk(em)) { setMsgKind('err'); setMsg('이메일 주소를 정확히 입력해 주세요.'); return }
    if (code.length !== 6) { setMsgKind('err'); setMsg('이메일로 받은 6자리 인증코드를 입력해 주세요.'); return }
    setVerifying(true); setMsg(''); setMsgKind(''); setRows(null)
    try {
      const r = await postAuth({ action: 'verifyCode', email: em, code })
      if (r.ok) {
        const list = Array.isArray(r.rows) ? r.rows : []
        setRows(list)
        setMsgKind(list.length ? 'ok' : 'note')
        setMsg(list.length ? `일치하는 진단 기록 ${list.length}건을 불러왔습니다.` : '이 이메일로 불러올 수 있는 진단 기록이 없습니다.')
      } else if (r.code === 'auth_not_ready') {
        setMsgKind('note'); setMsg(r.message || NOT_READY_MESSAGE)
      } else {
        setMsgKind('err'); setMsg(r.message || '확인하지 못했습니다. 잠시 후 다시 시도해 주세요.')
      }
    } catch {
      setMsgKind('err'); setMsg('서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    }
    setVerifying(false)
  }

  const msgClass = msgKind === 'err' ? 'err' : msgKind === 'ok' ? 'ok' : 'muted diag-cloud__note'

  return (
    <section className="panel diag-cloud" aria-labelledby={`${fid}-title`}>
      <span className="kicker">다른 기기 기록</span>
      <h2 id={`${fid}-title`} className="diag-cloud__title">다른 기기에서 진단했던 기록 불러오기</h2>
      <p className="muted">진단할 때 입력한 이메일로 6자리 인증코드를 받아 확인하면, 다른 기기에서 진단했던 기록도 여기에서 볼 수 있어요.</p>

      <form className="form diag-cloud__form" onSubmit={askCode} noValidate>
        <div className="field">
          <label htmlFor={emailId}>이메일 주소</label>
          <div className="diag-cloud__row">
            <input
              id={emailId}
              type="email"
              value={email}
              onChange={(e) => changeEmail(e.target.value)}
              placeholder="name@example.com"
              autoComplete="email"
              inputMode="email"
            />
            <button type="submit" className="btn btn--ghost" disabled={sending}>
              {sending ? '보내는 중…' : sent ? '인증코드 다시 보내기' : '인증코드 보내기'}
            </button>
          </div>
        </div>
      </form>

      {sent && (
        <form className="form diag-cloud__form" onSubmit={verifyCode} noValidate>
          <div className="field">
            <label htmlFor={codeId}>인증코드 6자리</label>
            <div className="diag-cloud__row">
              <input
                id={codeId}
                className="diag-cloud__code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                value={code}
                onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); if (msgKind === 'err') { setMsg(''); setMsgKind('') } }}
                placeholder="000000"
                autoComplete="one-time-code"
              />
              <button type="submit" className="btn btn--primary" disabled={verifying}>
                {verifying ? '확인하는 중…' : '확인하고 기록 불러오기'}
              </button>
            </div>
            <p className="hint">메일로 받은 6자리 코드를 10분 안에 입력해 주세요.</p>
          </div>
        </form>
      )}

      {msg && <p className={msgClass} role={msgKind === 'err' ? 'alert' : 'status'}>{msg}</p>}

      {rows && rows.length > 0 && (
        <ul className="my__list diag-cloud__list" aria-label="불러온 진단 기록">
          {rows.map((d, i) => (
            <li key={d.id || `${d.created_at || 'row'}-${i}`}>
              <div className="my__row">
                <span className="my__date">{dateText(d.created_at)}</span>
                <span className="my__name">
                  <b>{d.shop_name || '우리 가게'}</b>
                  <span>{categoryById(d.category)?.name || d.category || ''}</span>
                </span>
                <span className="my__score">
                  <b>{d.total != null ? `${d.total}점` : '—'}</b>
                  <span>{d.grade || ''}</span>
                </span>
              </div>
              {d.summary && <p className="diag-cloud__summary">{d.summary}</p>}
            </li>
          ))}
        </ul>
      )}

      <p className="muted diag-cloud__hint">불러온 기록은 진단일·가게 이름·점수·등급·요약만 보여 드립니다. 인증코드는 그 이메일로만 발송됩니다.</p>
    </section>
  )
}

export default function MyDiagnoses() {
  const sessionEmail = useDiagEmail()
  const [input, setInput] = useState(sessionEmail)
  const [err, setErr] = useState('')
  const list = useMemo(() => {
    if (!sessionEmail) return []
    const r = listResults(sessionEmail)
    return Array.isArray(r?.data) ? r.data.filter((x) => x && x.id) : []
  }, [sessionEmail])

  const open = (e) => {
    e.preventDefault()
    if (!emailOk(input)) { setErr('이메일 주소를 정확히 입력해 주세요.'); return }
    setErr('')
    emailSession.set(input)
  }

  // 이메일을 아직 입력하지 않았으면 먼저 이메일을 받습니다.
  if (!sessionEmail) {
    return (
      <section className="section my-gate">
        <div className="wrap" style={{ maxWidth: 640 }}>
          <div className="panel">
            <span className="kicker">내 매장 진단</span>
            <h1 style={{ fontSize: 'var(--t-2xl)', marginBottom: 10 }}>이메일을 입력하면 내 진단 기록을 볼 수 있어요</h1>
            <p className="muted">진단할 때 입력한 이메일 주소를 적어 주세요. 이 브라우저에 저장된 진단 기록을 보여 드립니다.</p>
            <form className="form mt-m" onSubmit={open} noValidate>
              <div className="field">
                <label htmlFor="my-email">이메일 주소</label>
                <input
                  id="my-email"
                  type="email"
                  value={input}
                  onChange={(e) => { setInput(e.target.value); setErr('') }}
                  placeholder="name@example.com"
                  autoComplete="email"
                  inputMode="email"
                  aria-invalid={!!err}
                />
                {err && <p className="err" role="alert">{err}</p>}
              </div>
              <div className="btn-row">
                <button type="submit" className="btn btn--primary">내 진단 기록 보기</button>
                <Link to="/diagnosis/new" className="btn btn--ghost">새로 진단하기</Link>
              </div>
            </form>
            <p className="muted mt-m" style={{ fontSize: '0.85rem' }}>진단 기록은 이 브라우저에 저장됩니다. 다른 기기에서 진단한 기록은 아래에서 이메일 인증으로 불러올 수 있어요.</p>
          </div>
          <CloudHistory />
        </div>
      </section>
    )
  }

  return (
    <section className="section my-page">
      <div className="wrap my">
        <div className="my__head">
          <div>
            <h1 style={{ fontSize: 'var(--t-2xl)' }}>내 진단 기록</h1>
            <p className="muted mt-s">{sessionEmail} · 이 브라우저에 저장된 진단 기록입니다.</p>
          </div>
          <div className="btn-row">
            <Link to="/diagnosis/new" className="btn btn--primary">새로 진단하기</Link>
            <button className="btn btn--ghost" onClick={() => { emailSession.clear(); setInput('') }}>이메일 변경</button>
          </div>
        </div>

        {list.length === 0 && (
          <div className="empty">
            <h2>아직 진단 기록이 없어요</h2>
            <p className="muted">첫 진단은 10분 안팎이면 끝납니다. 결과는 여기에 차곡차곡 쌓여요.</p>
            <Link to="/diagnosis/new" className="btn btn--primary mt-m">첫 진단 시작하기</Link>
          </div>
        )}
        {list.length > 0 && (
          <ul className="my__list">
            {list.map((d, i) => {
              const prev = list[i + 1]?.total
              const diff = prev != null ? Number(d.total) - Number(prev) : null
              const when = new Date(d.created_at)
              const dateLabel = Number.isNaN(when.getTime()) ? '' : when.toLocaleDateString('ko-KR')
              return (
                <li key={d.id}>
                  <Link to={`/diagnosis/result/${d.id}`}>
                    <span className="my__date">{dateLabel}</span>
                    <span className="my__name"><b>{d.shop_name || '우리 가게'}</b><span>{categoryById(d.category)?.name}</span></span>
                    <span className="my__score">
                      <b>{d.total}점</b>
                      <span>{d.grade}</span>
                      {diff != null && <em className={diff >= 0 ? 'up' : 'down'}>{diff >= 0 ? '+' : ''}{diff}</em>}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}

        <CloudHistory initialEmail={sessionEmail} />
      </div>
    </section>
  )
}
