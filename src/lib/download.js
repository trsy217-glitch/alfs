// 진단 리포트를 PDF·이미지로 내려받습니다. 무거운 라이브러리는 버튼을 누를 때만 불러옵니다.
async function capture(el) {
  const { default: html2canvas } = await import('html2canvas')
  await document.fonts?.ready
  el.classList.add('is-capturing')
  el.setAttribute('data-capture', '1')
  // html2canvas 는 글자 기준선(baseline)을 body 의 line-height 로 계산합니다.
  // 본문 line-height(1.65)가 크면 큰 숫자(점수)가 아래로 밀려 다른 글자와 겹치므로,
  // 캡처하는 동안만 body line-height 를 낮춰 기준선을 맞춥니다. (진단 화면은 .diag-shell 이
  // 자기 line-height 를 따로 갖고 있어 화면 배치는 바뀌지 않습니다)
  const prevLineHeight = document.body.style.lineHeight
  document.body.style.lineHeight = '0.6'
  try {
    // 캡처는 900px 폭의 복제 문서에서 그려지므로, 끊을 지점(블록 시작 위치)도 그 복제본에서 잽니다.
    let marks = []
    const canvas = await html2canvas(el, {
      scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: 900,
      onclone: (doc) => {
        const c = doc.querySelector('[data-capture]')
        if (!c) return
        // 접어 둔 상세(상세 진단 토글 · 강점 전체 보기)도 PDF·이미지에 모두 담기도록 펼칩니다.
        c.querySelectorAll('details').forEach((d) => { d.open = true })
        // 잠긴 '상세 리포트'는 원본을 찍지 않고 잠금 안내만 남깁니다.
        // (html2canvas 는 CSS filter 블러를 지원하지 않으므로, 복제본에서 내용 자체를 안내로 바꿉니다.)
        c.querySelectorAll('[data-deep-locked]').forEach((sec) => {
          sec.innerHTML = ''
          sec.classList.add('is-capture-locked')
          const title = doc.createElement('div')
          title.className = 'd2-deep__capbox-title'
          title.textContent = '상세 리포트'
          const text = doc.createElement('div')
          text.className = 'd2-deep__capbox-text'
          text.textContent = '상세 리포트는 무료 상담 시 원본 리포트(PDF·이미지)로 전해 드립니다.'
          sec.appendChild(title)
          sec.appendChild(text)
        })
        const box = c.getBoundingClientRect()
        marks = [...c.querySelectorAll('[data-break]')].map((b) => (b.getBoundingClientRect().top - box.top) / box.height)
      },
    })
    return { canvas, breaks: marks.map((m) => Math.round(m * canvas.height)) }
  } finally {
    document.body.style.lineHeight = prevLineHeight
    el.classList.remove('is-capturing')
    el.removeAttribute('data-capture')
  }
}

function save(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export async function downloadPdf(el, filename) {
  const { canvas, breaks } = await capture(el)
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
  const pageW = 210, pageH = 297, margin = 10
  const w = pageW - margin * 2
  const pxPerMm = canvas.width / w
  const sliceH = Math.floor((pageH - margin * 2) * pxPerMm)
  // 리포트 블록이 페이지 경계에서 잘리지 않도록, 표시된 끊을 지점(data-break)을 우선 사용합니다.
  let y = 0, first = true
  while (y < canvas.height) {
    let end = Math.min(y + sliceH, canvas.height)
    if (end < canvas.height) {
      const candidate = breaks.filter((b) => b > y + sliceH * 0.4 && b <= end).pop()
      if (candidate) end = candidate
    }
    const part = document.createElement('canvas')
    part.width = canvas.width; part.height = end - y
    part.getContext('2d').drawImage(canvas, 0, y, canvas.width, end - y, 0, 0, canvas.width, end - y)
    if (!first) pdf.addPage()
    pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, w, (end - y) / pxPerMm)
    first = false
    y = end
  }
  save(pdf.output('blob'), filename)
}

export async function downloadImage(el, filename) {
  const { canvas } = await capture(el)
  await new Promise((resolve) => canvas.toBlob((b) => { save(b, filename); resolve() }, 'image/png'))
}
