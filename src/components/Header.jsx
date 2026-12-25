import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { MenuIcon, CloseIcon } from './Icons.jsx'
import { useConsult } from './consult.js'
import { useDiagEmail, emailSession } from '../lib/store.js'
import { asset } from '../lib/asset.js'
import { street } from '../config/site.js'

export const navItems = [
  { to: '/company', label: '회사 소개' },
  { to: '/products', label: '제품' },
  { to: '/ai-marketing', label: 'AI 마케팅' },
  { to: '/partner', label: '파트너 입점' },
  { to: '/diagnosis', label: '가게 진단' },
  { to: '/video-maker', label: '영상 만들기' },
]

export default function Header() {
  const [menu, setMenu] = useState(false)
  const { pathname } = useLocation()
  const consult = useConsult()
  // 진단 결과를 볼 때 쓰는 이메일 (로그인 대신 이메일 주소 하나만 씁니다)
  const email = useDiagEmail()

  useEffect(() => setMenu(false), [pathname])
  useEffect(() => {
    document.body.style.overflow = menu ? 'hidden' : ''
  }, [menu])

  const t = menu ? 0 : -1
  return (
    <>
      <header className="header">
        <div className="wrap header__in">
          <Link to="/" className="logo" aria-label="알프스 ALFS 홈">
            <img className="logo__mark" src={asset('brand/alfs-mark.webp')} alt="" width="55" height="44" />
            <img className="logo__word" src={asset('brand/alfs-word.webp')} alt="ALFS" width="72" height="16" />
          </Link>
          <nav className="nav" aria-label="주 메뉴">
            {navItems.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/diagnosis'}>{n.label}</NavLink>
            ))}
            {/* 알프스거리(3D 쇼룸 거리) — 새 창에서 엽니다 */}
            <a className="nav__street" href={street.url} target="_blank" rel="noopener noreferrer" title={`${street.label} (새 창에서 열림)`}>
              알프스거리<span className="nav__ext" aria-hidden="true">↗</span>
            </a>
          </nav>
          <div className="header__actions">
            {email
              ? <Link to="/my" className="header__me" title={`${email} 로 저장된 진단 기록`}>내 진단</Link>
              : <Link to="/login" className="header__me">로그인</Link>}
            <Link to="/diagnosis" className="btn btn--line header__cta">내 매장 진단하기</Link>
            <button className="btn btn--primary header__cta" onClick={consult.open}>상담하기</button>
          </div>
          <button className="menu-btn" aria-label={menu ? '메뉴 닫기' : '메뉴 열기'} aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
            {menu ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </header>
      <div className={`drawer ${menu ? 'open' : ''}`} aria-hidden={!menu}>
        {navItems.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/diagnosis'} className="navlink" tabIndex={t}>{n.label}</NavLink>
        ))}
        <a className="navlink navlink--street" href={street.url} target="_blank" rel="noopener noreferrer" tabIndex={t} onClick={() => setMenu(false)}>
          {street.label}<span className="navlink__ext" aria-hidden="true">↗</span>
        </a>
        <NavLink to="/contact" className="navlink" tabIndex={t}>상담 신청</NavLink>
        {email
          ? <NavLink to="/my" className="navlink" tabIndex={t}>내 진단 기록</NavLink>
          : <NavLink to="/login" className="navlink" tabIndex={t}>이메일 로그인</NavLink>}
        <div className="drawer__btns">
          <Link to="/diagnosis" className="btn btn--line" tabIndex={t}>내 매장 진단하기</Link>
          <button className="btn btn--primary" tabIndex={t} onClick={() => { setMenu(false); consult.open() }}>상담하기</button>
        </div>
        {email && (
          <div className="drawer__account">
            <span className="drawer__email">{email}</span>
            <button type="button" className="btn btn--line drawer__out" tabIndex={t} onClick={() => emailSession.clear()}>
              이메일 변경
            </button>
          </div>
        )}
      </div>
    </>
  )
}
