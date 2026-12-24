// 배포 빌드 마지막 단계: 홈(/)과 무료 가게 진단 소개(/diagnosis)를 새 디자인 정적 HTML 로 바꿔 끼웁니다.
//  - 원본: public/rollout/alfs-home/index.html (개편 시안 v14) · public/rollout/alfs-diagnosis/index.html (리디자인 시안 v7)
//  - dist/index.html · dist/diagnosis.html 두 파일만 교체합니다. 소스 루트의 index.html(React 앱 껍데기)과
//    나머지 라우트(/products, /diagnosis/new, /login, /my, /payment, /video-maker …) · /api/* 는 기존 빌드 그대로입니다.
//  - Vercel 은 rewrites 보다 파일시스템을 먼저 보기 때문에, vercel.json rewrite 대신 빌드 산출물에서 교체합니다.
//  - 되돌리기: 이 스크립트를 package.json 의 build 에서 빼면 예전 React 홈·진단 소개로 돌아갑니다.
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const dist = path.join(root, 'dist')
const pairs = [
  ['public/rollout/alfs-home/index.html', 'index.html'],
  ['public/rollout/alfs-diagnosis/index.html', 'diagnosis.html'],
]

for (const [from, to] of pairs) {
  const src = path.join(root, from)
  const dst = path.join(dist, to)
  if (!fs.existsSync(src)) throw new Error(`[rollout] 원본이 없습니다: ${from}`)
  const html = fs.readFileSync(src)
  if (/noindex/i.test(html.toString('utf8'))) throw new Error(`[rollout] noindex 가 남아 있습니다: ${from}`)
  fs.writeFileSync(dst, html)
  console.log(`[rollout] dist/${to} ← ${from} (${html.length.toLocaleString()} bytes)`)
}
