// 7개 영역 점수를 한눈에 보는 방사형 차트 — D-2안(다크 바탕 · 골드→민트 면적 · 1순위 약점 꼭짓점만 코랄 강조)
// html2canvas(PDF·이미지 저장)가 SVG 를 그림으로 구울 때도 색이 그대로 남도록 색은 hex 로 직접 씁니다.
// 라벨(이름·점수)은 모두 viewBox 안에 배치해 화면·인쇄·저장 어디서도 잘리지 않게 합니다.
const SHORT = { market: '시장', sales: '매출', online: '온라인', offline: '오프', customer: '고객', product: '상품', capacity: '운영' }

const MINT = '#4CC9A0'
const GOLD = '#D4B886'
const CORAL = '#F07178'
const LABEL = '#B4B9C3'
const GRID = '#1E2128'
const GRID_OUT = '#262A33'
const AXIS = '#22262E'

export default function RadarChart({ areas = [], lowestId = null, topIds = [] }) {
  if (!areas.length) return null
  const n = areas.length
  const cx = 100
  const cy = 103
  const r = 57

  const pt = (i, v) => {
    const a = (-90 + (360 / n) * i) * (Math.PI / 180)
    return [cx + r * (v / 100) * Math.cos(a), cy + r * (v / 100) * Math.sin(a)]
  }
  const ring = (v) => areas.map((_, i) => pt(i, v).map((x) => x.toFixed(1)).join(',')).join(' ')
  const shape = areas.map((a, i) => pt(i, a.score).map((x) => x.toFixed(1)).join(',')).join(' ')

  const asc = [...areas].sort((a, b) => a.score - b.score)
  const lowest = areas.find((a) => a.id === lowestId) || asc[0]
  const isLow = (a) => lowest && a.id === lowest.id
  const isTop = (a) => topIds.includes(a.id)
  const dotColor = (a) => (isLow(a) ? CORAL : isTop(a) ? MINT : a.score >= 80 ? GOLD : '#8B909C')
  const scoreColor = (a) => (isLow(a) ? CORAL : isTop(a) ? MINT : a.score >= 80 ? GOLD : '#B4B9C3')

  const li = Math.max(0, areas.findIndex((a) => a.id === lowest.id))
  const [lx100, ly100] = pt(li, 100)
  const [lxs, lys] = pt(li, lowest.score)

  return (
    <svg
      className="d2-radar__svg"
      viewBox="0 0 200 200"
      role="img"
      aria-label={`영역별 점수: ${areas.map((a) => `${a.label} ${a.score}점`).join(', ')}`}
    >
      <defs>
        <linearGradient id="d2-radar-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={GOLD} stopOpacity=".34" />
          <stop offset="1" stopColor={MINT} stopOpacity=".26" />
        </linearGradient>
      </defs>

      {/* 격자 */}
      {[25, 50, 75].map((v) => (
        <polygon key={v} points={ring(v)} fill="none" stroke={GRID} strokeWidth="1" />
      ))}
      <polygon points={ring(100)} fill="none" stroke={GRID_OUT} strokeWidth="1.2" />

      {/* 축 */}
      <g stroke={AXIS} strokeWidth="1">
        {areas.map((a, i) => {
          const [x, y] = pt(i, 100)
          return <line key={a.id} x1={cx} y1={cy} x2={x.toFixed(1)} y2={y.toFixed(1)} />
        })}
      </g>

      {/* 1순위 약점 축: 100점 선까지 채워졌다면 왔을 자리를 코랄 점선으로 */}
      {lowest.score < 100 && (
        <line x1={lx100.toFixed(1)} y1={ly100.toFixed(1)} x2={lxs.toFixed(1)} y2={lys.toFixed(1)}
          stroke={CORAL} strokeWidth="1.8" strokeDasharray="3 3" strokeLinecap="round" opacity=".85" />
      )}

      {/* 데이터 면적 */}
      <polygon points={shape} fill="url(#d2-radar-fill)" stroke={MINT} strokeWidth="2" strokeLinejoin="round" />

      {/* 꼭짓점 */}
      {areas.map((a, i) => {
        if (isLow(a)) return null
        const [x, y] = pt(i, a.score)
        return <circle key={a.id} cx={x.toFixed(1)} cy={y.toFixed(1)} r="2.6" fill={dotColor(a)} />
      })}
      <circle cx={lxs.toFixed(1)} cy={lys.toFixed(1)} r="5.2" fill={CORAL} stroke="#121318" strokeWidth="2" />

      {/* 라벨 (이름 + 점수) */}
      {areas.map((a, i) => {
        const rad = (-90 + (360 / n) * i) * (Math.PI / 180)
        const cos = Math.cos(rad)
        const sin = Math.sin(rad)
        const name = SHORT[a.id] || String(a.label || '').split(' ')[0]
        const low = isLow(a)
        let x
        let yName
        let yScore
        let anchor
        if (sin < -0.85) {
          anchor = 'middle'; x = cx; yName = cy - r - 12; yScore = yName - 11
        } else if (sin > 0.5) {
          anchor = 'middle'; x = cx + cos * (r + 9); yName = cy + r + 9; yScore = yName + 11
        } else {
          anchor = cos > 0 ? 'start' : 'end'
          x = cx + cos * (r + 7)
          yName = cy + sin * r - 1
          yScore = yName + 11
        }
        return (
          <g key={a.id} fontFamily="Pretendard Variable, Pretendard, sans-serif">
            <text x={x.toFixed(1)} y={yName.toFixed(1)} textAnchor={anchor} fontSize="9.5" fontWeight={low ? 800 : 700} fill={low ? CORAL : LABEL}>{name}</text>
            <text x={x.toFixed(1)} y={yScore.toFixed(1)} textAnchor={anchor} fontSize="9.5" fontWeight="800" fill={scoreColor(a)}>{a.score}</text>
          </g>
        )
      })}
    </svg>
  )
}
