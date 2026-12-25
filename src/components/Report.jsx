import { useEffect, useRef, useState } from 'react'
import RadarChart from './RadarChart.jsx'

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

// 항목 문장에서 짧은 배지 문구 만들기 (예: "…짧은 영상(릴스·쇼츠)이 없습니다." → "릴스·쇼츠 없음")
function shortBadge(text) {
  const t = String(text || '').trim()
  if (!t) return ''
  const paren = t.match(/\(([^)]+)\)/)
  if (paren && /없/.test(t)) return `${paren[1]} 없음`
  const m = t.match(/([^,.\s]+(?:\s[^,.\s]+)?)\s*(?:이|가)?\s*없습니다/)
  if (m) return `${m[1]} 없음`
  const bare = t.replace(/[.。]+$/, '')
  return bare.length > 16 ? `${bare.slice(0, 15)}…` : bare
}

// 실행 항목 문장을 스트립에 들어갈 짧은 한 줄로 (예: "카카오톡 채널을 열어 상담·예약·소식 알림 창구로 쓰세요." → "카카오톡 채널을 열어 상담")
function shortFix(fix) {
  let s = String(fix || '').replace(/\([^)]*\)/g, '').trim()
  s = s.split(/\s*[·.]\s*/)[0].trim()
  s = s.replace(/\s*(쓰세요|하세요|보세요|주세요|두세요|만드세요|올리세요|바꾸세요|줄이세요|낮추세요|높이세요|잡으세요|해 보세요)$/, '').trim()
  return s.length > 18 ? `${s.slice(0, 17)}…` : s
}

// 진단 결과 리포트 본문 — D-2안(대형 약점 카드 · 7각 레이더 중심형).
// PDF·이미지로 내려받을 때 이 영역을 그대로 찍습니다.
export default function Report({ r, createdAt, delta }) {
  const [moreOpen, setMoreOpen] = useState(false)
  const [deepOpen, setDeepOpen] = useState(false)
  const detailRef = useRef(null)

  // 인쇄(Ctrl+P) 때는 접어 둔 상세 리포트도 자동으로 펼칩니다.
  useEffect(() => {
    const openAll = () => { setMoreOpen(true); setDeepOpen(true) }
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
  const weakBadge = shortBadge((weak[0] || missing[0])?.text)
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
  const missTitle = missItem
    ? shortBadge(missItem.text).replace(/\s*없음$/, '')
    : '빠진 항목 없음'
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
    ...weak.map((f) => ({ ...f, kind: 'weak' })),
    ...missing.map((f) => ({ ...f, kind: 'missing' })),
  ]
  const cueScore = lowest ? lowest.score : total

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
            <span className="d2-badge__grade">{r.grade || '진단 완료'}</span>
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

      <button
        type="button"
        className="d2-cue"
        onClick={() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
      >
        <span>왜 {cueScore}점인지 아래에서 확인하기</span>
        <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.2 5 7 9.8 11.8 5" fill="none" stroke="#D4B886" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>

      <div className="d2-detail" ref={detailRef}>
        <section className="d2-sec">
          <div className="d2-sec__head">
            <h2>왜 {cueScore}점일까 — 놓친 부분 · 보완할 것</h2>
            <span>{items.length}개</span>
          </div>
          {items.length === 0 ? (
            <p className="d2-empty">놓친 부분 없이 잘 갖추고 있어요. 지금 잘하고 있는 것을 이어 가면 됩니다.</p>
          ) : (
            <div className="d2-finds">
              {items.map((f, i) => (
                <article key={`${f.kind}-${i}`} className={`d2-find ${f.kind === 'weak' ? 'd2-find--weak' : 'd2-find--miss'}`} data-break>
                  <div className="d2-find__top">
                    <span className={`d2-find__tag ${f.kind === 'weak' ? 'd2-find__tag--coral' : 'd2-find__tag--ghost'}`}>
                      {f.kind === 'weak' ? '보완할 것' : '놓친 부분'}
                    </span>
                    <span className="d2-find__area">
                      {areaName(f.area)}{f.kind === 'weak' && scoreOf(f.area) != null ? ` · ${scoreOf(f.area)}점` : ''}
                    </span>
                    {whenOf(f.p) && <span className="d2-find__when">{whenOf(f.p)}</span>}
                  </div>
                  <p className="d2-find__what">{f.text}</p>
                  {f.fix && <p className="d2-find__fix"><b>할 일</b>{f.fix}</p>}
                </article>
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

        <details className="d2-deep" open={deepOpen} onToggle={(e) => setDeepOpen(e.currentTarget.open)}>
          <summary>
            <span className="d2-deep__title">상세 리포트</span>
            <span className="d2-deep__desc">시장 상황 · 매출 추이 · 상품군 분석 · 미네랄 샵인샵 적합도 · 구조 점수 계산식</span>
            <svg className="d2-deep__chev" width="13" height="13" viewBox="0 0 14 14" aria-hidden="true"><path d="M2.2 5 7 9.8 11.8 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </summary>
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
        </details>
      </div>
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
