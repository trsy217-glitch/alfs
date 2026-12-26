// 진단 결과를 글로 옮깁니다 — 화면의 '결과 복사'와 알프스 시트 기록이 같은 내용을 씁니다.
import { isWellnessCategory } from './questions.js'

const fmtDate = (iso) => {
  const d = new Date(iso)
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`
}

const fixes = (list) => (list || []).map((x) => x.fix).filter(Boolean)
const texts = (list) => (list || []).map((x) => x.text).filter(Boolean)

// 알프스 시트에 남길 결과 목록 (이메일 + 결과물만)
export function resultFields(r) {
  const plan = r?.plan || {}
  return {
    category: r?.profile?.categoryName || '',
    total: r?.total ?? '',
    grade: r?.grade || '',
    summary: r?.summary || '',
    areas: (r?.areas || []).map((a) => ({ label: a.label, score: a.score })),
    value: r?.value ? `${r.value.value.toFixed(2)} (${r.value.level})` : '',
    mineral: r?.mineral ? `${r.mineral.score} (${r.mineral.level})` : '',
    strengths: texts(r?.strengths).join('\n'),
    missing: texts(r?.missing).join('\n'),
    weak: texts(r?.weak).join('\n'),
    planNow: fixes(plan.now).join('\n'),
    planMonth: fixes(plan.month).join('\n'),
    planQuarter: fixes(plan.quarter).join('\n'),
    product: (r?.product?.cells || []).map((c) => `${c.k}: ${c.v}`).join(' / '),
  }
}

// 화면에서 복사해 카카오톡·메모에 붙여 넣을 수 있는 글 — 상세 리포트까지 잠금 없이 전부 담습니다.
export function resultText(r, createdAt) {
  if (!r) return ''
  const f = resultFields(r)
  const plan = r.plan || {}
  const L = []
  L.push('[알프스 우리가게 진단 결과]')
  L.push(`가게: ${r.profile?.shopName || '우리 가게'}${f.category ? ` · ${f.category}` : ''}`)
  if (createdAt || r.createdAt) L.push(`진단일: ${fmtDate(createdAt || r.createdAt)}`)
  L.push('')
  L.push(`총점: ${f.total}점 · ${f.grade}`)
  if (r.value && typeof r.value.value === 'number') L.push(`구조 점수: ${r.value.value.toFixed(2)} (${r.value.level || ''})`)
  L.push('')
  L.push('영역별 점수')
  ;(r.areas || []).forEach((a) => L.push(`- ${a.label} ${a.score} (${a.level})`))
  if (r.strengths?.length) {
    L.push('', '강점')
    r.strengths.forEach((x) => L.push(`- ${x.text}`))
  }
  if (r.missing?.length) {
    L.push('', '놓친 부분')
    r.missing.forEach((x) => L.push(`- ${x.text}${x.fix ? ` → ${x.fix}` : ''}`))
  }
  if (r.weak?.length) {
    L.push('', '보완할 것')
    r.weak.forEach((x) => L.push(`- ${x.text}${x.fix ? ` → ${x.fix}` : ''}`))
  }

  // ── 상세 리포트 ──
  const planCols = [['이번 주', plan.now], ['한 달 안', plan.month], ['석 달 안', plan.quarter]]
  if (planCols.some(([, items]) => (items || []).length > 0)) {
    L.push('', '실행 계획')
    planCols.forEach(([title, items]) => {
      L.push(`[${title}]`)
      ;(items || []).forEach((x) => L.push(`- ${x.fix}`))
    })
  }
  if (r.summary) L.push('', '요약', r.summary)
  if ((r.market || []).length > 0) {
    L.push('', '시장 상황')
    r.market.forEach((m) => L.push(`- ${m}`))
  }
  if ((r.sales || []).length > 0) {
    L.push('', '매출 추이')
    r.sales.forEach((m) => L.push(`- ${m}`))
  }
  if (r.product) {
    L.push('', `상품군 분석${r.product.main ? ` · 주력 ${r.product.main}` : ''}`)
    ;(r.product.cells || []).forEach((c) => L.push(`- ${c.k}: ${c.v}${c.note ? ` — ${c.note}` : ''}`))
    if ((r.product.ladder || []).length > 0) {
      L.push(`추천 상품 단계: ${r.product.ladder.map((l, i) => `${i + 1}단계 ${l.k}(${l.has ? '갖춤' : '만들 것'})`).join(' / ')}`)
    }
  }
  // 미네랄 샵인샵 적합도는 건강·웰니스 관련 업종 결과에만 담습니다.
  if (r.mineral && isWellnessCategory(r.profile?.category)) {
    L.push('', `새 상품을 더한다면: 미네랄 샵인샵 적합도 — ${r.mineral.level} (${r.mineral.score}점)`)
    if (r.mineral.idea) L.push(r.mineral.idea)
    ;(r.mineral.reasons || []).forEach((x) => L.push(`- ${x}`))
    L.push('오륜미네랄은 일반식품(기타가공품)입니다. 매장에서 소개할 때 질병 예방·치료 같은 효능 표현은 쓸 수 없습니다.')
    if ((r.help || []).length > 0) {
      L.push('', '알프스가 도울 수 있는 것')
      r.help.forEach((h) => L.push(`- ${h.title}: ${h.text}`))
    }
  }
  if (r.profile?.worry) L.push('', '사장님이 꼽은 고민', r.profile.worry)
  if (r.value && typeof r.value.value === 'number') {
    L.push('', '구조 점수 계산식')
    L.push(`(품질향상×2.5 + 재구매율×4.5 + 확장성×3.5) ÷ (원가×2.5 + 재고×1 + 유통비×2 + (6−시장성)×4) = ${r.value.numerator} ÷ ${r.value.denominator} = ${r.value.value.toFixed(2)}`)
    L.push(`1.8 이상 팔수록 남는 구조 · 1.2~1.8 남는 구조 · 0.9~1.2 본전 구조 · 0.9 미만 팔수록 힘든 구조`)
    if ((r.value.levers || []).length > 0) {
      L.push('구조 점수를 가장 크게 올리는 것')
      r.value.levers.forEach((l) => L.push(`- ${l.k} 한 단계 ${l.side === 'up' || l.invert ? '높이기' : '낮추기'}: ${typeof r.value.value === 'number' ? r.value.value.toFixed(2) : ''} → ${Number(l.after).toFixed(2)} · ${l.tip}`))
    }
  }

  L.push('', '※ 사장님 응답을 바탕으로 한 자가진단이며 참고용입니다. 매출이나 성과를 보장하지 않습니다.')
  return L.join('\n')
}
