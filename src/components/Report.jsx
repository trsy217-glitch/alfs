import { useEffect, useState } from 'react'
import RadarChart from './RadarChart.jsx'
import { trackEvent } from '../lib/ga.js'

const fmtDate = (iso) => {
  const d = new Date(iso || Date.now())
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`
}

// 영역 id → 화면 이름
const AREA_LABEL = {
  market: '시장 경쟁력', sales: '매출 건강도', online: '온라인 홍보', offline: '오프라인 홍보',
  customer: '고객 관리', product: '상품 구성', capacity: '운영 여건',
}
// 레이더 라벨용 짧은 이름
const AREA_SHORT = { market: '시장', sales: '매출', online: '온라인', offline: '오프', customer: '고객', product: '상품', capacity: '운영' }
const WHEN = { 1: '이번 주', 2: '한 달 안', 3: '석 달 안' }

const areaName = (id) => AREA_LABEL[id] || id || ''
const areaShort = (id) => AREA_SHORT[id] || String(AREA_LABEL[id] || id || '').split(' ')[0]
const whenOf = (p) => WHEN[p] || ''

// 항목 문장에서 첫 화면에 넣을 짧은 명사만 뽑습니다.
// (예: "손님과 다시 연결되는 카카오톡 채널이 없습니다." → "카카오톡 채널", "…짧은 영상(릴스·쇼츠)이 없습니다." → "릴스·쇼츠")
const BADGE_NAME = [
  [/네이버\s*플레이스|스마트\s*플레이스/, '스마트플레이스'],
  [/차별점|가게만의 이유/, '차별점'],
  [/SNS.*(멈춰|멈췄)/, 'SNS 운영 멈춤'],
  [/SNS.*(간격|업로드)/, 'SNS 업로드 간격'],
  [/SNS/, 'SNS 운영'],
  [/원데이/, '원데이 참여'],
  [/사진·글/, '사진·글'],
]
const BADGE_ADV = /^(거의|전혀|따로|아직|별로)$/
const bareParticle = (w) => String(w || '').replace(/(이|가|은|는)$/, '')
// 관형어(…는 · …을 · …할 · …된 등)는 앞 명사에 붙이지 않습니다.
function isAdnominal(w) {
  if (!w) return false
  if (/(는|은|을|를|던|된|할|갈|볼|올|살|만들|낮출|높일|잡을)$/.test(w)) return true
  const c = w.charCodeAt(w.length - 1)
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 === 8
}
const isJosaWord = (w) => /(의|에|로|와|과|에서|에게|부터|보다|처럼|으로)$/.test(w)
// 어절 경계에서 자르고 필요하면 …로 마감합니다.
function clipWords(text, max = 16) {
  const t = String(text || '').trim()
  if (t.length <= max) return t
  let out = ''
  for (const w of t.split(/\s+/)) {
    if ((out ? out.length + 1 + w.length : w.length) > max - 1) break
    out = out ? `${out} ${w}` : w
  }
  return `${out || t.slice(0, max - 1)}…`
}
function badgeNoun(text) {
  const t = String(text || '').trim().replace(/[.。]+$/, '')
  if (!t) return ''
  const paren = t.match(/\(([^)]+)\)/)
  if (paren && /없/.test(t)) return paren[1].trim()
  for (const [re, name] of BADGE_NAME) if (re.test(t)) return name
  const words = t.split(/\s+/)
  // "…이/가/은/는 (거의) 없습니다" → 조사(이/가/은/는)와 서술어를 함께 떼고 명사구만 남깁니다.
  let i = words.findIndex((w) => /없습니다$/.test(w))
  if (i >= 0) {
    let head = words[i].replace(/없습니다$/, '')
    while (!head && i > 0) { i -= 1; head = words[i] }
    while (i > 0 && BADGE_ADV.test(bareParticle(head))) { i -= 1; head = words[i] }
    head = bareParticle(head)
    if (head) {
      const prev = i > 0 ? words[i - 1] : ''
      const join = prev && !isAdnominal(prev) && !isJosaWord(prev) && !BADGE_ADV.test(prev)
      return join ? `${prev} ${head}` : head
    }
  }
  // 그 밖의 서술문은 첫 주어·목적어 명사구만 뽑습니다.
  for (let k = 0; k < Math.min(words.length, 6); k += 1) {
    const m = words[k].match(/^(.+?)(이|가|을|를)$/)
    if (m && m[1].length >= 2) {
      const prev = k > 0 ? words[k - 1] : ''
      const join = prev && !isAdnominal(prev) && !isJosaWord(prev) && !BADGE_ADV.test(prev)
      return join ? `${prev} ${m[1]}` : m[1]
    }
  }
  return clipWords(t, 16)
}
// 약점 카드 배지 문구 (예: "…짧은 영상(릴스·쇼츠)이 없습니다." → "릴스·쇼츠 없음")
function shortBadge(text) {
  const t = String(text || '').trim()
  if (!t) return ''
  const paren = t.match(/\(([^)]+)\)/)
  if (paren && /없/.test(t)) return `${paren[1].trim()} 없음`
  if (/없습니다[.。]?$/.test(t)) return `${badgeNoun(t)} 없음`
  if (/않았?습니다[.。]?$/.test(t)) return badgeNoun(t)
  const plain = t.replace(/[.。]+$/, '')
  // 서술문 약점은 카드 배지 폭에 맞게, 길면 핵심 명사로 줄입니다.
  if (plain.length > 14) {
    const named = BADGE_NAME.find(([re]) => re.test(t))
    if (named) return named[1]
  }
  return clipWords(plain, 16)
}

// 실행 항목 문장을 스트립에 들어갈 짧은 한 줄로. 흔한 문장은 행동구로 매핑하고,
// 나머지는 첫 행동구만 어절 경계에서 자릅니다.
// (예: "카카오톡 채널을 열어 상담·예약·소식 알림 창구로 쓰세요." → "카카오톡 채널 열기")
const FIX_SHORT = [
  [/^카카오톡 채널을?\s*(열어|열고)/, '카카오톡 채널 열기'],
  [/^15초 영상/, '15초 영상 주 1회'],
  [/^스마트플레이스/, '스마트플레이스 등록'],
  [/^스마트스토어/, '스마트스토어 열기'],
  [/^네이버 플레이스와 인스타그램/, '플레이스·인스타 시작'],
  [/^종이 스탬프나 카카오톡 채널 쿠폰/, '스탬프·쿠폰 만들기'],
  [/^월 1회 체험 데이/, '월 1회 체험 데이'],
  [/^고객층이 겹치지만/, '이웃 가게 제휴'],
  [/^구조 점수에서/, '3회권·월 정기 세트'],
  [/^경쟁점이 하지 않는 한 가지/, '차별점 한 줄 적기'],
  [/^예약·주문·문의 응답부터 자동화/, '예약·문의 자동 응답'],
  [/^메뉴판 첫 줄과 인스타 고정 게시물/, '시그니처 메뉴 알리기'],
  [/^재료 하나를 정해 시즌 시그니처 메뉴/, '시즌 시그니처 메뉴'],
  [/^오후·저녁 손님용 논카페인 메뉴/, '논카페인 메뉴 2종'],
  [/^카운터 옆에 상시 체험 코너/, '상시 체험 코너'],
  [/^구매일과 예상 소진일/, '소진일 알림 보내기'],
  [/^판매 시 소진 예정일/, '소진 예정일 안내'],
  [/^관리 마지막 5분을 홈케어/, '홈케어 상품 제안'],
  [/^잔여 2회 시점에 재등록/, '재등록 혜택 안내'],
  [/^회원권 만료일 목록/, '만료일 목록 만들기'],
  [/^운동 후 음료 1종/, '운동 후 음료 1종'],
  [/^주 1회 챌린지·인증 이벤트/, '주 1회 회원 이벤트'],
  [/^카카오톡 채널이나 오픈채팅방/, '오픈채팅방 열기'],
  [/^포장 전용 세트 1개/, '포장 전용 세트'],
  [/^시술 마무리 때/, '시술 후 홈케어 소개'],
  [/^휴게 공간에 음료/, '휴게 공간 음료 메뉴'],
  [/^자주 함께 사는 조합 3개/, '조합 상담 카드 만들기'],
  [/^동의받은 단골부터 구매 품목/, '구매 이력 기록하기'],
  [/^주말 오후 2시간 시식대/, '주말 시식대 운영'],
  [/^첫 화면 문구와 대표 사진/, '첫 화면·사진 바꾸기'],
  [/^대표 상품 1개의 상세페이지/, '상세페이지 만들기'],
  [/^원데이 참가자에게 4주 시리즈/, '4주 시리즈 클래스 제안'],
  [/^클래스와 어울리는 상품 1~2개/, '클래스 연계 상품 판매'],
  [/^줄어든 시간대·요일/, '줄어든 시간대 혜택'],
  [/^단골에게 먼저 연락해/, '단골 재방문 연락'],
  [/^그 한 문장을 간판 아래/, '차별점 세 곳에 적기'],
  [/^단골 5명에게 우리 가게에 오는 이유/, '단골 5명에게 묻기'],
  [/^요일별 주제/, '주 3회 업로드'],
  [/^오늘 매장 사진 한 장/, '오늘 사진 1장 올리기'],
  [/^2주 안에 쓰는 재방문 쿠폰/, '2주 재방문 쿠폰'],
  [/^카카오톡 채널 친구 추가 혜택/, '카카오톡 채널 친구 모으기'],
  [/^"?처음이라면 이것/, '입문 상품 표시하기'],
  [/^주력 상품의 소용량·체험 버전/, '소용량 체험판 만들기'],
  [/^단골용 3회권·월 정기 세트/, '3회권·월 정기 세트'],
  [/^사진·글 초안은 자동화/, '사진·글 초안 자동화'],
  [/^촬영 각도·문구 템플릿/, '촬영·문구 템플릿'],
  [/^손님 반응을 모아 분기마다/, '분기마다 메뉴 개선'],
  [/^다 쓸 무렵 먼저 연락하는 안내/, '소진 임박 안내·재구매'],
  [/^사장님 손을 거치지 않는 판매 창구/, '자동 판매 창구 1개'],
  [/^체험권·클래스·세트 구성/, '체험권·세트 구성'],
  [/^예약·선주문 판매/, '예약·선주문 판매'],
  [/^배달앱·중간 유통 대신/, '포장·직접 주문 창구'],
  [/^나만 할 수 있는 한 가지/, '특화 메뉴 정하기'],
]
function shortFix(fix) {
  const raw = String(fix || '').trim()
  if (!raw) return ''
  for (const [re, out] of FIX_SHORT) if (re.test(raw)) return out
  let s = raw.replace(/\([^)]*\)/g, '').replace(/["“”]/g, '').trim()
  const sents = s.split(/[.。]\s*/).map((x) => x.trim()).filter(Boolean)
  let first = sents[0] || ''
  // 첫 문장이 설명문(…입니다/습니다)이면 실제 행동이 담긴 다음 문장을 씁니다.
  if (sents.length > 1 && /(니다|습니다)$/.test(first)) first = sents[1]
  s = first
  s = s.replace(/\s*(?:해\s*보세요|해\s*두세요|어\s*두세요|아\s*두세요|고\s*두세요|하세요|세요|십시오)$/, '').trim()
  s = s.replace(/[,\s]+$/, '')
  return clipWords(s, 18)
}

// 진단 결과 리포트 본문 — D-2안(대형 약점 카드 · 7각 레이더 중심형).
// PDF·이미지로 내려받을 때 이 영역을 그대로 찍습니다.
export default function Report({ r, createdAt, delta, onConsult }) {
  const [detailOpen, setDetailOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)

  // 인쇄(Ctrl+P) 때는 접어 둔 상세(자세히 보기 · 강점 전체)도 자동으로 펼칩니다.
  useEffect(() => {
    const openAll = () => { setDetailOpen(true); setMoreOpen(true) }
    window.addEventListener('beforeprint', openAll)
    return () => window.removeEventListener('beforeprint', openAll)
  }, [])

  if (!r) return null
  const p = r.profile || {}
  const areas = (r.areas || []).filter((a) => a && typeof a.score === 'number')
  const strengths = r.strengths || []
  const missing = r.missing || []
  const weak = r.weak || []
  const plan = r.plan || {}
  const planNow = plan.now || []
  const planMonth = plan.month || []
  const planQuarter = plan.quarter || []
  const value = r.value
  const total = typeof r.total === 'number'
    ? r.total
    : (areas.length ? Math.round(areas.reduce((n, a) => n + a.score, 0) / areas.length) : 0)

  const asc = [...areas].sort((a, b) => a.score - b.score)
  const lowest = asc[0] || null
  const strong = areas.filter((a) => a.score >= 80)
  const low = areas.filter((a) => a.score < 80)
  const strongMin = strong.length ? Math.min(...strong.map((a) => a.score)) : null
  const strongMax = strong.length ? Math.max(...strong.map((a) => a.score)) : null
  const topIds = [...areas].sort((a, b) => b.score - a.score).slice(0, 3).map((a) => a.id)
  const scoreOf = (id) => {
    const a = areas.find((x) => x.id === id)
    return a ? a.score : null
  }

  // 훅 헤드라인 — 영역 점수 분포에 따라 자연스럽게 바뀝니다.
  let hook
  if (!areas.length) hook = <>진단 결과를 정리했어요</>
  else if (low.length === 0) hook = <>모든 영역이 탄탄한 가게예요</>
  else if (low.length === 1) hook = strong.length >= 4 ? <>탄탄한 가게, 딱 <b>한 곳</b>이 비었어요</> : <>한 곳만 채우면 <b>더 좋아져요</b></>
  else if (strong.length === 0) hook = <>차근차근 <b>{low.length}곳</b>을 채워 봐요</>
  else hook = <>점검할 곳이 <b>{low.length}곳</b> 보입니다</>

  // 초대형 점수 아래 한 줄
  let foot = null
  if (areas.length) {
    if (low.length === 0) foot = <>{areas.length}개 영역 모두 <b>{Math.min(...areas.map((a) => a.score))}점 이상</b>이에요</>
    else if (strong.length === 0) foot = <>{areas.length}개 영역 중 <i>{low.length}곳</i>이 80점 아래예요</>
    else foot = <>{areas.length}개 영역 중 <b>{strong.length}개</b>가 {strongMin}점 이상 · <i>{low.length}곳</i>만 낮아요</>
  }

  // 1순위 약점 카드
  let weakWhy = '가장 낮은 영역이에요'
  if (lowest) {
    if (lowest.score >= 80) weakWhy = '모든 영역이 80점 이상이에요. 그래도 가장 낮은 곳부터 보면 좋아요'
    else if (low.length === 1) weakWhy = `나머지 ${strong.length}곳은 ${strongMin}점 이상인데, 여기만 낮아요`
    else weakWhy = `가장 낮은 영역이에요. ${low.length}곳을 함께 손보면 좋아요`
  }
  const weakBadge = weak[0]
    ? shortBadge(weak[0].text)
    : (missing[0] ? `${badgeNoun(missing[0].text)} 없음` : '')
  const lowestShort = lowest ? areaShort(lowest.id) : ''

  // 레이더 카드 아래 설명
  let radarNote = null
  if (areas.length) {
    if (low.length === 0) radarNote = <>{areas.length}개 꼭짓점이 모두 <b>{strongMin}점 이상</b>으로 바깥까지 꽉 찼어요.</>
    else if (low.length === 1) radarNote = <>{strong.length}각형은 <b>{strongMin}점 이상</b>으로 꽉 찼고, <i>{lowestShort}</i> 꼭짓점만 안쪽으로 꺾였어요.</>
    else if (strong.length === 0) radarNote = <>{areas.length}개 꼭짓점이 모두 80점 아래라 안쪽으로 모여 있어요. <i>가장 낮은 곳</i>부터 채워요.</>
    else radarNote = <><b>{strong.length}곳</b>은 {strongMin}점 이상으로 꽉 찼고, <i>{low.length}곳</i>은 안쪽으로 꺾였어요.</>
  }

  // 하단 첫 화면 스트립: 놓친 부분 → 이번 주 할 일
  const missItem = missing[0] || weak[0] || null
  const missIsMissing = !!missing[0]
  const missTitle = missItem ? badgeNoun(missItem.text) : '빠진 항목 없음'
  const missSub = missItem
    ? (missIsMissing
      ? `${areaName(missItem.area)} 영역에서 빠져 있어요`
      : `${areaName(missItem.area)}${scoreOf(missItem.area) != null ? ` · ${scoreOf(missItem.area)}점` : ''}`)
    : '꼭 있어야 할 것은 다 갖췄어요'
  const todoItem = planNow[0] || null
  const todoVal = todoItem ? shortFix(todoItem.fix) : '첫 실행 항목 확인하기'
  const todoSub = planMonth[0]
    ? `한 달 안 · ${shortFix(planMonth[0].fix)}`
    : (planNow.length > 1 ? `이번 주 할 일 ${planNow.length}개` : '')

  const items = [
    ...missing.map((f) => ({ ...f, kind: 'missing' })),
    ...weak.map((f) => ({ ...f, kind: 'weak' })),
  ]
  // 상세 목록은 실행 시점(이번 주 · 한 달 안 · 석 달 안)으로 나눠 우선순위를 보여 줍니다.
  const findGroups = [
    { key: 'now', rank: '1순위', title: '이번 주 바로', items: items.filter((f) => Number(f.p) === 1) },
    { key: 'month', rank: '2순위', title: '한 달 안에', items: items.filter((f) => Number(f.p) === 2) },
    { key: 'later', rank: '3순위', title: '석 달 안에', items: items.filter((f) => ![1, 2].includes(Number(f.p))) },
  ].filter((g) => g.items.length > 0)
  const cueScore = lowest ? lowest.score : total
  const gradeTone = total >= 80 ? 'high' : total >= 60 ? 'mid' : 'low'

  return (
    <article className="report d2">
      <section className="d2-top">
        <header className="d2-topbar">
          <div className="d2-topbar__brand">
            <span className="d2-topbar__logo">ALFS</span>
            <i className="d2-topbar__sep" aria-hidden="true" />
            <span className="d2-topbar__name">내 매장 진단표</span>
          </div>
          <span className="d2-topbar__date">{fmtDate(createdAt || r.createdAt)}</span>
        </header>

        <div className="d2-shop">
          <p className="d2-shop__meta">
            {[p.categoryName, p.region, p.size].filter(Boolean).map((t, i) => (
              <span key={`${t}-${i}`}>{i > 0 && <i>·</i>}{t}</span>
            ))}
          </p>
          <h1>{p.shopName || '우리 가게'}</h1>
          <p className="d2-shop__hook">{hook}</p>
        </div>

        <div className="d2-hero">
          <div className="d2-score">
            <span className="d2-score__cap">내 매장 종합 점수</span>
            <div className={`d2-score__num${String(total).length >= 3 ? ' is-3' : ''}`}>
              <span className="n">{total}</span><span className="u">점</span>
            </div>
            {foot && <p className="d2-score__foot">{foot}</p>}
            {typeof delta === 'number' && (
              <span className={`delta ${delta >= 0 ? 'up' : 'down'} d2-delta`}>지난 진단보다 {delta >= 0 ? '+' : ''}{delta}점</span>
            )}
          </div>
          <div className="d2-badge">
            <span className={`d2-badge__grade d2-badge__grade--${gradeTone}`}>{r.grade || '진단 완료'}</span>
            {value && typeof value.value === 'number' && (
              <>
                <span className="d2-badge__struct"><em>구조 점수</em><b>{value.value.toFixed(2)}</b></span>
                <span className="d2-badge__sub">힘 {value.numerator} ÷ 부담 {value.denominator}</span>
                <span className="d2-badge__bar" aria-hidden="true">
                  <i className="pow" style={{ flex: `${Math.max(1, Number(value.numerator) || 1)} 1 0` }} />
                  <i className="load" style={{ flex: `${Math.max(1, Number(value.denominator) || 1)} 1 0` }} />
                </span>
                <span className="d2-badge__legend">
                  <span className="pow">힘 <b>{value.numerator}</b></span>
                  <span className="load">부담 <b>{value.denominator}</b></span>
                </span>
              </>
            )}
          </div>
        </div>

        {lowest && (
          <div className="d2-mid">
            <div className="d2-radar">
              <div className="d2-radar__head"><span>{areas.length}개 영역 한눈에</span><span>100점 만점</span></div>
              <RadarChart areas={areas} lowestId={lowest.id} topIds={topIds} />
              <div className="d2-radar__legend">
                <span><i style={{ background: '#4CC9A0' }} />탄탄한 {strong.length}곳</span>
                <span><i style={{ background: '#F07178' }} />{lowestShort} {lowest.score}</span>
              </div>
              <div className="d2-radar__note">{radarNote}</div>
            </div>

            <div className="d2-weakcol">
              <div className="d2-weak">
                <span className="d2-weak__chip">1순위 약점</span>
                <span className="d2-weak__rank">{areas.length}개 중 최저</span>
                <div className="d2-weak__name">{lowest.label || areaName(lowest.id)}</div>
                <div className="d2-weak__score"><span className="n">{lowest.score}</span><span className="u">점</span></div>
                <p className="d2-weak__why">{weakWhy}</p>
                {weakBadge && (
                  <div className="d2-weak__badge">
                    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="3" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M6.7 5.6v4.8l4-2.4z" fill="currentColor" /></svg>
                    <span>{weakBadge}</span>
                  </div>
                )}
              </div>
              <div className="d2-good">
                <span className="d2-good__label">탄탄한 곳</span>
                <div className="d2-good__value"><span className="n">{strong.length}</span><span className="u">곳</span></div>
                <span className="d2-good__sub">
                  {strong.length
                    ? (strongMin === strongMax ? `모두 ${strongMin}점` : `모두 ${strongMin}~${strongMax}점`)
                    : '80점 이상 영역을 채워요'}
                </span>
              </div>
            </div>
          </div>
        )}

        <div className="d2-strip">
          <div className="d2-strip__side d2-strip__side--miss">
            <span className="d2-strip__label">
              <svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M3.6 12.4 12.4 3.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
              놓친 부분
            </span>
            <span className="d2-strip__val">{missTitle}</span>
            <span className="d2-strip__sub">{missSub}</span>
          </div>
          <span className="d2-strip__arrow" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8h10M8.5 4l4 4-4 4" fill="none" stroke="#D4B886" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <div className="d2-strip__side d2-strip__side--todo">
            <span className="d2-strip__label">
              <svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8.4l3.4 3.4L13.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>
              이번 주
            </span>
            <span className="d2-strip__val"><span className="d2-todo__box" aria-hidden="true" />{todoVal}</span>
            {todoSub && <span className="d2-strip__sub">{todoSub}</span>}
          </div>
        </div>
      </section>

      <details
        className="d2-detail-toggle"
        open={detailOpen}
        onToggle={(e) => setDetailOpen(e.currentTarget.open)}
      >
        <summary className="d2-cue">
          <span className="d2-cue__label d2-cue__label--open">점수 올리는 방법 자세히 보기</span>
          <span className="d2-cue__label d2-cue__label--close">상세 진단 접기</span>
          <svg className="d2-cue__chev" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.2 5 7 9.8 11.8 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </summary>

        <div className="d2-detail">
        <section className="d2-sec">
          <div className="d2-sec__head">
            <h2>왜 {cueScore}점일까 — 놓친 부분 · 보완할 것</h2>
            <span>{items.length}개</span>
          </div>
          {items.length === 0 ? (
            <p className="d2-empty">놓친 부분 없이 잘 갖추고 있어요. 지금 잘하고 있는 것을 이어 가면 됩니다.</p>
          ) : (
            <div className="d2-fgroups">
              {findGroups.map((g) => (
                <section key={g.key} className={`d2-fgroup d2-fgroup--${g.key}`}>
                  <div className="d2-fgroup__head">
                    <span className="d2-fgroup__rank">{g.rank}</span>
                    <h3 className="d2-fgroup__title">{g.title}</h3>
                    <span className="d2-fgroup__count">{g.items.length}건</span>
                  </div>
                  <div className="d2-finds">
                    {g.items.map((f, i) => (
                      <article key={`${f.kind}-${i}`} className={`d2-find ${f.kind === 'weak' ? 'd2-find--weak' : 'd2-find--miss'}`} data-break>
                        <div className="d2-find__top">
                          <span className={`d2-find__tag ${f.kind === 'weak' ? 'd2-find__tag--coral' : 'd2-find__tag--ghost'}`}>
                            {f.kind === 'weak' ? '보완할 것' : '놓친 부분'}
                          </span>
                          <span className="d2-find__area">
                            {areaName(f.area)}{scoreOf(f.area) != null ? ` · ${scoreOf(f.area)}점` : ''}
                          </span>
                          {whenOf(f.p) && <span className="d2-find__when">{whenOf(f.p)}</span>}
                        </div>
                        <p className="d2-find__what">{f.text}</p>
                        {f.fix && <p className="d2-find__fix"><b>할 일</b>{f.fix}</p>}
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </section>

        <section className="d2-sec d2-strength">
          <div className="d2-sec__head">
            <h2>강점 TOP {Math.min(3, strengths.length) || 3}</h2>
            <span>{strengths.length}개 중 {Math.min(3, strengths.length)}개</span>
          </div>
          {strengths.length === 0 ? (
            <p className="d2-empty">아직 뚜렷한 강점이 잡히지 않았어요. 위 할 일부터 하나씩 채워 가면 됩니다.</p>
          ) : (
            <>
              <ul className="d2-strows">
                {strengths.slice(0, 3).map((s, i) => (
                  <li key={i}>
                    <b>{scoreOf(s.area) ?? '-'}</b>
                    <div><span>{areaName(s.area)}</span><em>{s.text}</em></div>
                  </li>
                ))}
              </ul>
              {strengths.length > 3 && (
                <details className="d2-more" open={moreOpen} onToggle={(e) => setMoreOpen(e.currentTarget.open)}>
                  <summary>
                    <span className="d2-more__more">전체 보기 ({strengths.length}개)</span>
                    <span className="d2-more__less">접기</span>
                    <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.2 4.2 6 8l3.8-3.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </summary>
                  <ul className="d2-strows d2-strows--rest">
                    {strengths.slice(3).map((s, i) => (
                      <li key={i}>
                        <b>{scoreOf(s.area) ?? '-'}</b>
                        <div><span>{areaName(s.area)}</span><em>{s.text}</em></div>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </section>

        {/* 상세 리포트는 고객 화면에서 잠금(블러) — 실제 본문을 흐리게 깔고 그 위에 상담 안내 카드를 띄웁니다.
            PDF·이미지 저장과 인쇄에는 원본 대신 잠금 안내만 담깁니다(download.js onclone · @media print). */}
        <section className="d2-deep d2-deep--locked" data-deep-locked aria-label="상세 리포트 — 무료 상담 시 원본 제공">
          <div className="d2-deep__head">
            <span className="d2-deep__title">상세 리포트</span>
            <span className="d2-deep__desc">시장 상황 · 매출 추이 · 상품군 분석 · 미네랄 샵인샵 적합도 · 구조 점수 계산식</span>
            <span className="d2-deep__lock" aria-hidden="true">
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M4.7 7V5.4a3.3 3.3 0 0 1 6.6 0V7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /><rect x="3" y="7" width="10" height="7" rx="2" stroke="currentColor" strokeWidth="1.7" /><circle cx="8" cy="10.5" r="1.05" fill="currentColor" /></svg>
            </span>
          </div>
          <p className="d2-deep__printnote">상세 리포트는 무료 상담 시 원본으로 제공됩니다.</p>
          <div className="d2-deep__locked">
          <div className="d2-deep__blur" aria-hidden="true">
          <div className="d2-deep__body">
            {r.summary && <p className="d2-deep__summary">{r.summary}</p>}

            {areas.length > 0 && (
              <section className="report__block" data-break>
                <h3>영역별 점수</h3>
                <ul className="bars bars--report">
                  {areas.map((a) => (
                    <li key={a.id}>
                      <span>{a.label}</span>
                      <span className="bar"><i style={{ width: `${a.score}%` }} className={a.score < 60 ? 'low' : ''} /></span>
                      <b>{a.score}</b>
                      <em className={`lv lv--${a.score >= 80 ? 'a' : a.score >= 60 ? 'b' : a.score >= 40 ? 'c' : 'd'}`}>{a.level}</em>
                    </li>
                  ))}
                </ul>
                <p className="muted report__note">80점 이상 강점 · 60~79 양호 · 40~59 보완 필요 · 40 미만 부족</p>
              </section>
            )}

            {(planNow.length > 0 || planMonth.length > 0 || planQuarter.length > 0) && (
              <section className="report__block" data-break>
                <h3>실행 계획</h3>
                <div className="plan-cols">
                  <PlanCol title="이번 주" items={planNow} />
                  <PlanCol title="한 달 안" items={planMonth} />
                  <PlanCol title="석 달 계획" items={planQuarter} />
                </div>
              </section>
            )}

            {((r.market || []).length > 0 || (r.sales || []).length > 0) && (
              <section className="report__block report__two" data-break>
                <div>
                  <h3>시장 상황</h3>
                  <ul className="kv">{(r.market || []).map((m) => <li key={m}>{m}</li>)}</ul>
                </div>
                <div>
                  <h3>매출 추이</h3>
                  <ul className="kv">{(r.sales || []).map((m) => <li key={m}>{m}</li>)}</ul>
                </div>
              </section>
            )}

            {r.product && (
              <section className="report__block" data-break>
                <h3>상품군 분석{r.product.main && <span className="muted"> · 주력 {r.product.main}</span>}</h3>
                <div className="pcells">
                  {(r.product.cells || []).map((c) => (
                    <div key={c.k} className={`pcell pcell--${c.s}`}>
                      <span className="pcell__k">{c.k}</span>
                      <b>{c.v}</b>
                      <p>{c.note}</p>
                    </div>
                  ))}
                </div>
                {(r.product.ladder || []).length > 0 && (
                  <div className="ladder" aria-label="추천 상품 단계">
                    {r.product.ladder.map((l, i) => (
                      <div key={l.k} className={`ladder__step ${l.has ? 'has' : 'need'}`}>
                        <span className="ladder__k">{i + 1}단계 {l.k}</span>
                        <b>{l.d}</b>
                        <span>{l.has ? '갖춤' : '만들 것'}</span>
                      </div>
                    ))}
                  </div>
                )}
                <p className="muted report__note">입문 상품으로 첫 구매를 만들고, 주력 상품으로 만족을 주고, 정기 상품으로 다음 매출을 미리 확보하는 흐름입니다.</p>
              </section>
            )}

            {r.mineral && (
              <section className="report__block report__mineral" data-break>
                <div>
                  <h3>새 상품을 더한다면: 미네랄 샵인샵 적합도 <span className={`fit fit--${r.mineral.level === '높음' ? 'a' : r.mineral.level === '보통' ? 'b' : 'c'}`}>{r.mineral.level}</span></h3>
                  <p>{r.mineral.idea}</p>
                  {(r.mineral.reasons || []).length > 0 && <ul className="kv">{r.mineral.reasons.map((x) => <li key={x}>{x}</li>)}</ul>}
                  <p className="muted report__note">오륜미네랄은 일반식품(기타가공품)입니다. 매장에서 소개할 때 질병 예방·치료 같은 효능 표현은 쓸 수 없습니다.</p>
                </div>
              </section>
            )}

            {p.worry && (
              <section className="report__block" data-break>
                <h3>사장님이 꼽은 고민</h3>
                <blockquote className="worry">{p.worry}</blockquote>
                <p className="muted">상담을 신청하시면 이 고민을 기준으로 이야기를 시작합니다.</p>
              </section>
            )}

            {value && <ValueScore v={value} />}

            <footer className="report__foot" data-break>
              이 진단은 사장님 응답을 바탕으로 한 자가진단이며 참고용입니다. 매출이나 성과를 보장하지 않습니다. · ALFS 알프스
            </footer>
          </div>
          </div>
          <div className="d2-deep__guard">
            <div className="d2-deep__card">
              <span className="d2-deep__card-lock" aria-hidden="true">
                <svg width="17" height="17" viewBox="0 0 16 16" fill="none"><path d="M4.7 7V5.4a3.3 3.3 0 0 1 6.6 0V7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /><rect x="3" y="7" width="10" height="7" rx="2" stroke="currentColor" strokeWidth="1.7" /><circle cx="8" cy="10.5" r="1.05" fill="currentColor" /></svg>
              </span>
              <p className="d2-deep__card-text"><span>무료 상담 시 원본 리포트(PDF·이미지)로</span> <span>전해 드립니다</span></p>
              <p className="d2-deep__card-sub">지금은 흐리게 가려져 있어요. 상담을 신청하면 이 매장의 상세 리포트 원본을 그대로 받아볼 수 있어요.</p>
              <button type="button" className="d2-deep__cta" onClick={() => {
                // GA4 — 블러 잠금 영역 CTA 클릭(diag_locked_click) + 상담 신청 클릭(diag_consult_click)
                trackEvent('diag_locked_click', { source: 'report_deep_lock' })
                trackEvent('diag_consult_click', { source: 'report_deep_lock' })
                onConsult?.()
              }}>무료 상담 신청하기</button>
            </div>
          </div>
          </div>
        </section>
        </div>
      </details>
    </article>
  )
}

function PlanCol({ title, items }) {
  return (
    <div className="plan-col">
      <h4>{title}</h4>
      {items.length === 0 ? <p className="muted">해당 없음</p> : (
        <ul>{items.map((f) => <li key={f.fix}><span className="chk" aria-hidden="true" />{f.fix}</li>)}</ul>
      )}
    </div>
  )
}

// 구조 점수: 팔수록 남는 사업인가?
function ValueScore({ v }) {
  const ups = (v.factors || []).filter((f) => f.side === 'up')
  const downs = (v.factors || []).filter((f) => f.side === 'down')
  const Row = ({ f }) => (
    <li>
      <span className="vs__k">{f.k} <small>{f.invert ? `(6−${f.shown})×${f.w}` : `×${f.w}`}</small></span>
      <span className="vs__dots" aria-label={`${f.k} 5점 중 ${f.shown}점`}>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= f.shown ? 'on' : ''} />)}</span>
      <b>{f.weighted}</b>
    </li>
  )
  return (
    <section className="report__block vs" data-break>
      <h3>구조 점수 <span className={`vs__badge vs__badge--${v.tone}`}>{v.level}</span></h3>
      <div className="vs__top">
        <b className={`vs__num vs__num--${v.tone}`}>{v.value.toFixed(2)}</b>
        <p>팔수록 남는 사업인지, 한 번 팔고 끝나는 사업인지를 봅니다. <b>1.0보다 크면 남는 구조</b>, 작으면 팔수록 힘든 구조이고 높을수록 구조적으로 돈을 벌 수 있는 가게입니다.</p>
      </div>
      <div className="vs__frac">
        <div className="vs__part vs__part--up">
          <h4>더하는 힘 <small>클수록 좋음 · 합계 {v.numerator}</small></h4>
          <ul>{ups.map((f) => <Row key={f.id} f={f} />)}</ul>
        </div>
        <div className="vs__div" aria-hidden="true">÷</div>
        <div className="vs__part vs__part--down">
          <h4>깎는 부담 <small>작을수록 좋음 · 합계 {v.denominator}</small></h4>
          <ul>{downs.map((f) => <Row key={f.id} f={f} />)}</ul>
        </div>
      </div>
      <p className="muted report__note">계산식: (품질향상×2.5 + 재구매율×4.5 + 확장성×3.5) ÷ (원가×2.5 + 재고×1 + 유통비×2 + (6−시장성)×4) = {v.numerator} ÷ {v.denominator} · 1.8 이상 팔수록 남는 구조 · 1.2~1.8 남는 구조 · 0.9~1.2 본전 구조 · 0.9 미만 팔수록 힘든 구조</p>
      {(v.levers || []).length > 0 && (
        <>
          <h4 className="vs__lh">구조 점수를 가장 크게 올리는 것</h4>
          <ol className="vs__levers">
            {v.levers.map((l) => (
              <li key={l.id}>
                <b>{l.k} 한 단계 {l.side === 'up' || l.invert ? '높이기' : '낮추기'}</b>
                <span className="vs__gain">{v.value.toFixed(2)} → {l.after.toFixed(2)}</span>
                <p>{l.tip}</p>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  )
}
