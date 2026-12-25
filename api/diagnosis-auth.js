// Vercel 서버리스 함수: POST /api/diagnosis-auth
// 고객이 '다른 기기에서 진단했던 기록'을 불러올 때 쓰는 이메일 6자리 인증코드 발송·확인을
// 대표님 측 Apps Script 웹 앱(내가게 진단(고객))의 action 'sendCode' / 'verifyCode' 로 중계합니다.
//   - { action: 'sendCode', email }            → 그 이메일로 6자리 인증코드 메일 발송 (Apps Script v6)
//   - { action: 'verifyCode', email, code }    → 코드가 맞으면 그 이메일의 과거 진단 목록 반환 (Apps Script v6)
// 비밀값(DIAG_SHEET_SECRET)과 Apps Script 주소는 서버 환경 변수에만 있습니다. (브라우저에 노출되지 않음)
// 환경 변수가 없으면 api/diagnosis-sheet.js 와 같은 기본값으로 동작합니다.
//
// ⚠️ Apps Script 버전 6 배포 전(현재 버전 5)에는 sendCode/verifyCode 분기가 없습니다.
//    버전 5 는 모르는 action 이면 기존 저장 분기로 떨어져, 이메일이 있으면 시트에 빈 행을 추가합니다.
//    그래서 실제 요청 전에 '이메일이 필요 없는 action(updateStatus/delete)'을 빈 값으로 보내
//    버전 6 지원 여부를 먼저 확인합니다. (버전 5 는 이메일이 비어 있으면 error:'email' 만 돌려주고 시트에 쓰지 않음)
//    아직 지원 전이면 { ok:false, code:'auth_not_ready', message:'이메일 인증 서버 연동 준비 중입니다.' } 로 답합니다.

const DEFAULT_SHEET_URL = 'https://script.google.com/macros/s/AKfycbxXMNmVRABroM3PPHmhxqxRC7geTYfNYHzjrVh2d8Ksvs9tJVen_FFFIvppeJMqC_gV/exec'
const DEFAULT_SHEET_SECRET = 'asdfghjklpoiuytrewq'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/
const CODE_RE = /^\d{6}$/

// 제어문자 제거 + 길이 제한
const S = (v, n = 300) =>
  String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, n)

// 같은 서버 인스턴스 안에서 IP당 10분에 30건까지 (인증 메일 남용 방지)
const hits = new Map()
const LIMIT = 30, WINDOW = 10 * 60 * 1000
// 같은 이메일로는 45초에 한 번만 인증코드를 보냅니다 (메일 폭탄 방지)
const sends = new Map()
const SEND_COOLDOWN = 45 * 1000

// 버전 6 지원 확인 결과 캐시 (지원 중이면 10분, 아직이면 30초마다 다시 확인)
let probe = { at: 0, ready: false }
const PROBE_TTL_OK = 10 * 60 * 1000
const PROBE_TTL_NO = 30 * 1000

const NOT_READY_MESSAGE = '이메일 인증 서버 연동 준비 중입니다.'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ ok: false, code: 'method', message: 'POST 요청만 받습니다.' }) }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown'
  const now = Date.now()
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW)
  if (list.length >= LIMIT) return res.status(429).json({ ok: false, code: 'rate_limited', message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' })
  list.push(now); hits.set(ip, list)

  const b = typeof req.body === 'string' ? safeJson(req.body) : req.body || {}
  const action = S(b.action, 20)
  if (action !== 'sendCode' && action !== 'verifyCode') {
    return res.status(400).json({ ok: false, code: 'action', message: '알 수 없는 요청입니다.' })
  }

  const emailTyped = S(b.email, 120)
  const email = emailTyped.toLowerCase()
  if (!EMAIL_RE.test(emailTyped)) {
    return res.status(400).json({ ok: false, code: 'email', message: '이메일 주소를 정확히 입력해 주세요. 예: name@example.com' })
  }

  if (action === 'sendCode') {
    const last = sends.get(email) || 0
    if (now - last < SEND_COOLDOWN) {
      return res.status(200).json({ ok: false, code: 'cooldown', message: '인증코드는 잠시 후 다시 보낼 수 있습니다. 방금 받은 메일함을 먼저 확인해 주세요.' })
    }
  }

  let code = ''
  if (action === 'verifyCode') {
    code = S(b.code, 10)
    if (!CODE_RE.test(code)) {
      return res.status(400).json({ ok: false, code: 'code', message: '이메일로 받은 6자리 인증코드를 입력해 주세요.' })
    }
  }

  // 버전 6 지원 확인 (안전한 요청만 사용)
  let ready
  try { ready = await isAuthReady() } catch (e) {
    console.error('[diagnosis-auth] 지원 확인 실패', e?.message || e)
    return res.status(502).json({ ok: false, code: 'upstream_unreachable', message: '이메일 인증 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.' })
  }
  if (!ready) {
    return res.status(200).json({ ok: false, code: 'auth_not_ready', message: NOT_READY_MESSAGE })
  }

  // 시트에 저장된 이메일 표기 그대로 찾을 수 있게, 입력한 대소문자를 유지해 넘깁니다.
  const payload = action === 'sendCode'
    ? { action: 'sendCode', email: emailTyped }
    : { action: 'verifyCode', email: emailTyped, code }

  const r = await callScript(payload)
  const d = r.data

  if (!d || typeof d !== 'object') {
    console.error('[diagnosis-auth] Apps Script 응답을 해석하지 못함', r.status)
    return res.status(502).json({ ok: false, code: 'upstream_error', message: '이메일 인증 서버 응답을 해석하지 못했습니다. 잠시 후 다시 시도해 주세요.' })
  }

  if (d.ok === true) {
    // 버전 5 저장 분기로 떨어진 흔적({ ok:true, row:N }) 은 발송·확인이 아님
    if (looksLikeWriteResponse(d)) {
      probe.at = 0
      probe.ready = false
      return res.status(200).json({ ok: false, code: 'auth_not_ready', message: NOT_READY_MESSAGE })
    }
    if (action === 'sendCode') {
      if (d.sent === false) {
        return res.status(200).json({ ok: false, code: 'send_failed', message: '인증 메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.' })
      }
      sends.set(email, Date.now())
      return res.status(200).json({ ok: true, message: '인증코드를 보냈습니다. 메일함에서 6자리 코드를 확인해 주세요.' })
    }
    const src = Array.isArray(d.rows) ? d.rows : Array.isArray(d.list) ? d.list : Array.isArray(d.items) ? d.items : null
    if (!src) {
      return res.status(502).json({ ok: false, code: 'upstream_error', message: '불러온 기록 형식을 이해하지 못했습니다. 잠시 후 다시 시도해 주세요.' })
    }
    const rows = src.map(normalizeRow).filter(Boolean)
    rows.sort((a, b2) => (a.created_at < b2.created_at ? 1 : a.created_at > b2.created_at ? -1 : 0))
    return res.status(200).json({ ok: true, rows, count: rows.length })
  }

  const err = S(d.error || d.code || d.message || '', 40).toLowerCase()

  if (err === 'unauthorized' || err === 'secret') {
    console.error('[diagnosis-auth] Apps Script secret 불일치')
    return res.status(502).json({ ok: false, code: 'secret_mismatch', message: '이메일 인증 서버 설정에 문제가 있습니다. 잠시 후 다시 시도해 주세요.' })
  }
  if (err === 'busy') {
    return res.status(503).json({ ok: false, code: 'upstream_busy', message: '이메일 인증 서버가 다른 요청을 처리 중입니다. 잠시 후 다시 시도해 주세요.' })
  }
  if (err === 'email' || err === 'bad_email') {
    return res.status(400).json({ ok: false, code: 'email', message: '이메일 주소를 정확히 입력해 주세요. 예: name@example.com' })
  }
  if (['not_found', 'norecord', 'no_record', 'no_rows', 'no_data', 'empty', 'norecords'].includes(err)) {
    return res.status(200).json({ ok: false, code: 'not_found', message: '이 이메일로 저장된 진단 기록이 없습니다. 진단할 때 입력한 이메일인지 확인해 주세요.' })
  }
  if (['cooldown', 'too_soon', 'rate', 'rate_limited', 'limit', 'too_many', 'too_many_attempts', 'locked', 'attempts'].includes(err)) {
    // 발송 제한과 시도 횟수 초과를 구분
    if (action === 'verifyCode' && ['too_many', 'too_many_attempts', 'locked', 'attempts'].includes(err)) {
      return res.status(200).json({ ok: false, code: 'too_many', message: '인증 시도 횟수를 넘었습니다. 인증코드를 다시 받아 주세요.' })
    }
    return res.status(200).json({ ok: false, code: 'cooldown', message: '잠시 후 다시 시도해 주세요.' })
  }
  if (['bad_code', 'wrong_code', 'invalid_code', 'code_mismatch', 'mismatch', 'wrong', 'code', 'bad'].includes(err)) {
    return res.status(200).json({ ok: false, code: 'bad_code', message: '인증코드가 맞지 않습니다. 이메일로 받은 6자리 코드를 다시 확인해 주세요.' })
  }
  if (['expired', 'code_expired', 'no_code', 'not_requested', 'code_not_found'].includes(err)) {
    return res.status(200).json({ ok: false, code: 'expired', message: '인증코드가 만료되었거나 발송 기록이 없습니다. 인증코드를 다시 받아 주세요.' })
  }
  if (['mail', 'send_failed', 'mail_error'].includes(err)) {
    return res.status(200).json({ ok: false, code: 'send_failed', message: '인증 메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.' })
  }
  if (['unknown_action', 'action', 'bad_action', 'not_ready', 'unsupported', 'version'].includes(err)) {
    probe.at = 0; probe.ready = false
    return res.status(200).json({ ok: false, code: 'auth_not_ready', message: NOT_READY_MESSAGE })
  }

  console.error('[diagnosis-auth] Apps Script 알 수 없는 응답', r.status, err || '(빈 응답)')
  return res.status(502).json({ ok: false, code: 'upstream_error', message: '확인하지 못했습니다. 잠시 후 다시 시도해 주세요.' })
}

// ── Apps Script 호출 ──────────────────────────────────────────────
async function callScript(body) {
  const url = process.env.DIAG_SHEET_URL || DEFAULT_SHEET_URL
  const secret = process.env.DIAG_SHEET_SECRET || DEFAULT_SHEET_SECRET
  const ctrl = new AbortController()
  const timer = setTimeout(() => { try { ctrl.abort() } catch { /* 이미 끝남 */ } }, 15000)
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ secret, ...body }),
      redirect: 'follow',
      signal: ctrl.signal,
    })
    const text = await r.text()
    let data = null
    try { data = JSON.parse(text) } catch { /* JSON 아님 */ }
    return { status: r.status, ok: r.ok, data, text }
  } catch (e) {
    throw Object.assign(new Error(e?.name === 'AbortError' ? 'timeout' : (e?.message || 'fetch')), { code: 'upstream_unreachable' })
  } finally {
    clearTimeout(timer)
  }
}

// 버전 6 지원 확인 — 이메일이 필요 없는 action 을 빈 값으로 보냅니다.
// 버전 5 는 action 을 모르는 요청이면 빈 이메일을 보고 error:'email' 만 돌려주고 시트에 쓰지 않습니다.
// 버전 6 은 updateStatus/delete 분기에 들어가 error:'email' 이 아닌 응답(예: id 누락 오류)을 돌려줍니다.
async function isAuthReady() {
  const now = Date.now()
  const ttl = probe.ready ? PROBE_TTL_OK : PROBE_TTL_NO
  if (probe.at && now - probe.at < ttl) return probe.ready

  let ready = false
  for (const action of ['updateStatus', 'delete']) {
    const r = await callScript({ action })
    const d = r.data
    if (!d || typeof d !== 'object') continue
    const err = S(d.error || d.code || '', 40).toLowerCase()
    if (!(d.ok === false && err === 'email')) { ready = true; break }
  }
  probe = { at: Date.now(), ready }
  return ready
}

// 버전 6 의 sendCode/verifyCode 응답과 버전 5 저장 분기({ ok:true, row:N }) 를 구분
function looksLikeWriteResponse(d) {
  if (d.row == null) return false
  if (d.sent === true || d.mailed === true || d.expiresIn != null || d.code != null) return false
  return true
}

// ── 반환 행 정리 ──────────────────────────────────────────────────
// Apps Script list 와 같은 시트 머리글(한국어) 키와, 영문/카멜 표기 모두 받아 줍니다.
const pick = (o, keys) => {
  for (const k of keys) {
    const v = o[k]
    if (v !== undefined && v !== null && String(v).trim() !== '') return v
  }
  return ''
}
const numOrNull = (v) => {
  if (v === '' || v == null) return null
  const n = Number(String(v).replace(/[^\d.\-]/g, ''))
  return isFinite(n) ? Math.round(n * 100) / 100 : null
}
// 시트 Date 가 ISO(Z) 로 오면 한국시간(KST) ISO 로, 'YYYY-MM-DD HH:mm' 이면 +09:00 을 붙입니다.
function normWhen(v) {
  const s = S(v, 40)
  if (!s) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z$/.exec(s)
  if (m) {
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) + 9 * 3600 * 1000
    return new Date(t).toISOString().slice(0, 19) + '+09:00'
  }
  const m2 = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s)
  if (m2) return `${m2[1]}-${m2[2]}-${m2[3]}T${m2[4]}:${m2[5]}:${m2[6] || '00'}+09:00`
  return s
}
function normalizeRow(r) {
  if (!r || typeof r !== 'object') return null
  const del = pick(r, ['deleted', '삭제', 'deleted_at'])
  if (del === true || String(del).toLowerCase() === 'true') return null
  const row = {
    id: S(pick(r, ['리포트 ID', 'id', 'reportId', 'report_id']), 80),
    created_at: normWhen(pick(r, ['진단시각', 'createdAt', 'created_at', 'at', 'date'])),
    shop_name: S(pick(r, ['가게명', '가게 이름', 'shopName', 'shop_name', 'shop']), 80),
    category: S(pick(r, ['업종', 'category', 'categoryName', 'category_name']), 40),
    total: numOrNull(pick(r, ['총점', 'total', 'score'])),
    grade: S(pick(r, ['등급', 'grade']), 40),
    summary: S(pick(r, ['요약', 'summary']), 400),
  }
  if (!row.id && !row.created_at && row.total == null) return null
  return row
}

function safeJson(s) { try { return JSON.parse(s) } catch { return {} } }
