import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { fetchOrdersPause } from '../lib/api'

/** Buyurtmalar vaqtincha to'xtatilganmi (superadmin tugmasi). Xato bo'lsa — to'xtatilmagan deb hisoblanadi. */
export function useOrdersPause() {
  const q = useQuery({
    queryKey: ['go', 'orders-pause'],
    queryFn: fetchOrdersPause,
    staleTime: 60_000,
    refetchInterval: 120_000,
  })
  return q.data?.paused ? q.data : null
}

/*
 * "Qishki tanaffus" ekrani (maket: docs/pauza-ekrani-maket-v2.html).
 * Sahna statik SVG/HTML — o'zimizniki, foydalanuvchi matni yo'q; mijoz matni React orqali chiqadi.
 * Klass va animatsiya nomlari "mgp-" bilan — sayt stillari bilan to'qnashmasin.
 */
const CSS = `
.mgp,.mgp *{box-sizing:border-box;margin:0;padding:0}
.mgp{position:fixed;inset:0;z-index:2500;overflow:hidden;background:#050a18;color:#fff;-webkit-font-smoothing:antialiased;font-family:"Inter","SF Pro Display","Segoe UI",Roboto,system-ui,sans-serif}
.mgp .mgp-stage{position:absolute;inset:0;overflow:hidden;
    background:
      radial-gradient(1400px 800px at 70% 120%,rgba(40,86,160,.55) 0%,transparent 60%),
      radial-gradient(1000px 600px at 15% -10%,rgba(56,40,120,.45) 0%,transparent 65%),
      linear-gradient(180deg,#040814 0%,#081229 40%,#0e1f45 75%,#1b3566 100%)}
.mgp /* qatlamlar (sichqoncha bilan parallaks) */
  .mgp-layer{position:absolute;inset:-40px;will-change:transform;transition:transform .9s cubic-bezier(.2,.7,.2,1)}
.mgp /* yulduzlar */
  .mgp-star{position:absolute;border-radius:50%;background:#fff;animation:mgp-tw ease-in-out infinite}
@keyframes mgp-tw{0%,100%{opacity:.15}50%{opacity:1}}
.mgp /* shimol shafag'i */
  .mgp-aurora{position:absolute;filter:blur(60px);mix-blend-mode:screen;opacity:.42;border-radius:50%}
.mgp .mgp-au1{width:60vw;height:22vh;left:20vw;top:8vh;background:linear-gradient(90deg,transparent,#3df5c0,#3aa8ff,transparent);animation:mgp-drift1 18s ease-in-out infinite}
.mgp .mgp-au2{width:45vw;height:18vh;left:45vw;top:16vh;background:linear-gradient(90deg,transparent,#8a5cff,#3df5c0,transparent);animation:mgp-drift2 22s ease-in-out infinite;opacity:.3}
@keyframes mgp-drift1{0%,100%{transform:translateX(-4vw) skewX(-12deg) scaleY(1)}50%{transform:translateX(4vw) skewX(10deg) scaleY(1.4)}}
@keyframes mgp-drift2{0%,100%{transform:translateX(3vw) skewX(14deg)}50%{transform:translateX(-5vw) skewX(-8deg) scaleY(1.3)}}
.mgp /* oy */
  .mgp-moon{position:absolute;right:17%;top:19%;width:110px;height:110px;border-radius:50%;
    background:radial-gradient(circle at 30% 30%,#fffdf0 0%,#ffeeb0 45%,#f7d35a 100%);
    box-shadow:0 0 60px 10px rgba(255,220,90,.35),0 0 180px 60px rgba(255,214,10,.12)}
.mgp .mgp-moon::after{content:"";position:absolute;inset:0;border-radius:50%;
    background:radial-gradient(circle at 70% 62%,rgba(190,150,40,.28) 0 9%,transparent 10%),
               radial-gradient(circle at 42% 70%,rgba(190,150,40,.22) 0 6%,transparent 7%),
               radial-gradient(circle at 58% 35%,rgba(190,150,40,.18) 0 5%,transparent 6%)}
.mgp svg.mgp-scene{position:absolute;left:0;bottom:0;width:100%;height:100%}
.mgp svg.mgp-car{position:absolute;right:calc(4vw + 40px);bottom:calc(8vh + 40px);width:clamp(290px,30vw,520px);height:auto;overflow:visible}
@media (max-width:820px){.mgp svg.mgp-car{right:calc(2vw + 40px);bottom:calc(6.5vh + 40px);width:min(84vw,360px)}}
.mgp .mgp-win{animation:mgp-flick 7s ease-in-out infinite}
@keyframes mgp-flick{0%,100%{opacity:1}46%{opacity:1}48%{opacity:.35}50%{opacity:1}}
.mgp .mgp-smoke{animation:mgp-smoke 5s ease-out infinite;transform-origin:center bottom;transform-box:fill-box}
@keyframes mgp-smoke{0%{opacity:0;transform:translateY(8px) scale(.6)}30%{opacity:.55}100%{opacity:0;transform:translateY(-46px) scale(1.6)}}
.mgp .mgp-beam{animation:mgp-beam 4s ease-in-out infinite}
.mgp .mgp-fuelwarn{animation:mgp-warn 1.2s steps(1) infinite}
@keyframes mgp-warn{0%,100%{opacity:1}50%{opacity:.25}}
.mgp .mgp-needle{animation:mgp-needle 3.5s ease-in-out infinite;transform-origin:0 0}
@keyframes mgp-needle{0%,100%{transform:rotate(0)}50%{transform:rotate(-6deg)}}
@keyframes mgp-beam{0%,100%{opacity:.85}50%{opacity:.65}}
.mgp /* qor */
  .mgp-snow{position:absolute;inset:0;pointer-events:none}
.mgp .mgp-msg{text-shadow:0 2px 14px rgba(4,10,26,.6)}
.mgp .mgp-flake{position:absolute;top:-20px;border-radius:50%;background:#fff;animation:mgp-fall linear infinite}
@keyframes mgp-fall{to{transform:translate3d(var(--dx),112vh,0) rotate(180deg)}}
.mgp /* ayozli chekka + don */
  .mgp-frost{position:absolute;inset:0;pointer-events:none;
    background:radial-gradient(130% 100% at 50% 45%,transparent 62%,rgba(190,220,255,.10) 82%,rgba(220,238,255,.22) 100%)}
.mgp .mgp-grain{position:absolute;inset:0;pointer-events:none;opacity:.07;mix-blend-mode:overlay;
    background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")}
.mgp /* ===== kontent ===== */
  .mgp-ui{position:absolute;inset:0;z-index:20;height:100%;display:flex;flex-direction:column;padding:clamp(20px,3.2vw,44px) clamp(20px,5vw,80px)}
.mgp header{display:flex;align-items:center;justify-content:space-between}
.mgp .mgp-brand{display:flex;align-items:center;gap:12px;font-weight:900;font-size:19px;letter-spacing:-.01em}
.mgp .mgp-brand img{width:42px;height:42px;border-radius:13px;box-shadow:0 0 0 1px rgba(255,255,255,.15),0 10px 30px rgba(255,214,10,.3)}
.mgp .mgp-status{display:flex;align-items:center;gap:9px;padding:9px 15px 9px 13px;border-radius:999px;font-size:13px;font-weight:700;
    background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
.mgp .mgp-status i{width:8px;height:8px;border-radius:50%;background:#FFD60A;animation:mgp-ping 1.9s infinite}
@keyframes mgp-ping{0%{box-shadow:0 0 0 0 rgba(255,214,10,.75)}70%{box-shadow:0 0 0 11px rgba(255,214,10,0)}100%{box-shadow:0 0 0 0 rgba(255,214,10,0)}}
.mgp main{flex:1;display:flex;align-items:center}
.mgp .mgp-copy{max-width:600px;padding-bottom:20vh}
.mgp .mgp-eyebrow{display:inline-flex;align-items:center;gap:10px;font-size:13px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#9fc4ff}
.mgp .mgp-eyebrow::before{content:"";width:28px;height:1.5px;background:currentColor;opacity:.7}
.mgp h1{margin-top:18px;font-size:clamp(38px,5.4vw,76px);line-height:.98;font-weight:900;letter-spacing:-.045em;
    text-shadow:0 10px 40px rgba(0,0,0,.35)}
.mgp h1 .mgp-y{display:block;background:linear-gradient(92deg,#FFF3B0 0%,#FFD60A 40%,#FFB800 100%);
    -webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 6px 26px rgba(255,200,0,.28))}
.mgp .mgp-msg{margin-top:24px;max-width:500px;font-size:clamp(16px,1.35vw,19px);line-height:1.65;color:rgba(232,240,255,.82)}
.mgp .mgp-facts{margin-top:30px;display:flex;flex-wrap:wrap;gap:10px}
.mgp .mgp-fact{display:flex;align-items:center;gap:10px;padding:10px 16px 10px 12px;border-radius:14px;font-size:14px;font-weight:600;
    background:rgba(9,19,44,.72);border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 30px rgba(5,12,30,.35);
    backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
.mgp .mgp-fact span{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:rgba(255,255,255,.08)}
.mgp footer{align-self:flex-start;display:flex;align-items:center;gap:10px;font-size:13.5px;font-weight:600;color:rgba(232,240,255,.85);
    padding:9px 16px;border-radius:999px;background:rgba(9,19,44,.72);border:1px solid rgba(255,255,255,.12)}
.mgp footer i{width:7px;height:7px;border-radius:50%;background:#34D399;box-shadow:0 0 12px #34D399;animation:mgp-blink 2.2s infinite}
@keyframes mgp-blink{0%,100%{opacity:1}50%{opacity:.35}}
.mgp /* kirish animatsiyasi */
  .mgp-rise{opacity:0;transform:translateY(18px);animation:mgp-rise .9s cubic-bezier(.2,.7,.2,1) forwards}
@keyframes mgp-rise{to{opacity:1;transform:none}}
@media (max-width:820px){.mgp .mgp-moon{width:64px;height:64px;right:14%;top:12%}
.mgp main{align-items:flex-start;padding-top:9vh}
.mgp .mgp-copy{padding-bottom:0}
.mgp .mgp-status b{display:none}

  }
@media (prefers-reduced-motion:reduce){.mgp *{animation:none!important;transition:none!important}
.mgp .mgp-rise{opacity:1;transform:none}}
`

const STAGE = `<div class="mgp-stage">
  <div class="mgp-layer" data-depth="6" data-mgp="sky">
    <div class="mgp-aurora mgp-au1"></div>
    <div class="mgp-aurora mgp-au2"></div>
  </div>
  <div class="mgp-layer" data-depth="10"><div class="mgp-moon"></div></div>
  <div class="mgp-snow" data-mgp="snowFar"></div>
  <div class="mgp-layer" data-depth="14">
    <svg class="mgp-scene" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="mgp-mtn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#25406f"/><stop offset="1" stop-color="#132447"/></linearGradient>
      </defs>
      <path d="M0 610 L120 520 L210 570 L330 455 L450 560 L560 500 L690 585 L820 470 L930 545 L1050 430 L1180 540 L1290 480 L1440 560 V900 H0Z" fill="url(#mgp-mtn)" opacity=".85"/>
      <path d="M330 455 L300 484 L318 480 L330 492 L346 478 L362 488Z M820 470 L792 498 L812 494 L824 506 L838 492 L852 500Z M1050 430 L1016 466 L1040 460 L1052 474 L1070 458 L1088 468Z" fill="#dfe9fb" opacity=".9"/>
    </svg>
  </div>
  <div class="mgp-layer" data-depth="22">
    <svg class="mgp-scene" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="mgp-hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfdcf3"/><stop offset="1" stop-color="#93a9d1"/></linearGradient>
        <radialGradient id="mgp-glow"><stop offset="0" stop-color="#FFD60A" stop-opacity=".55"/><stop offset="1" stop-color="#FFD60A" stop-opacity="0"/></radialGradient>
      </defs>
      <path d="M0 690 C 220 640 420 700 700 660 S 1200 620 1440 670 V900 H0Z" fill="url(#mgp-hill)"/>
      <g fill="#0b1630">
        <rect x="610" y="600" width="70" height="66"/><path d="M600 604 L645 570 L690 604Z"/>
        <rect x="690" y="588" width="54" height="78"/><path d="M684 592 L717 562 L750 592Z"/>
        <rect x="760" y="596" width="96" height="70"/>
        <path d="M770 598 C 770 540 846 540 846 598Z"/>
        <rect x="805" y="530" width="6" height="14"/><circle cx="808" cy="527" r="5"/>
        <rect x="868" y="520" width="20" height="146"/><path d="M864 522 L878 494 L892 522Z"/><rect x="864" y="560" width="28" height="7"/>
        <rect x="900" y="604" width="64" height="62"/><path d="M894 608 L932 578 L970 608Z"/>
        <rect x="972" y="596" width="46" height="70"/>
        <rect x="520" y="612" width="80" height="54"/><path d="M512 616 L560 586 L608 616Z"/>
        <rect x="1030" y="612" width="70" height="54"/><path d="M1024 616 L1065 590 L1106 616Z"/>
      </g>
      <g fill="#eef4ff">
        <path d="M600 604 L645 570 L690 604 L684 604 L645 576 L606 604Z"/>
        <path d="M684 592 L717 562 L750 592 L745 592 L717 568 L689 592Z"/>
        <path d="M770 598 C 770 540 846 540 846 598 L840 598 C 838 552 778 552 776 598Z"/>
        <path d="M894 608 L932 578 L970 608 L964 608 L932 584 L900 608Z"/>
        <path d="M512 616 L560 586 L608 616 L602 616 L560 592 L518 616Z"/>
        <path d="M1024 616 L1065 590 L1106 616 L1100 616 L1065 596 L1030 616Z"/>
      </g>
      <g fill="#FFD60A">
        <rect class="mgp-win" x="625" y="620" width="14" height="14" rx="2"/>
        <rect x="652" y="620" width="14" height="14" rx="2"/>
        <rect x="708" y="604" width="12" height="16" rx="2"/>
        <rect class="mgp-win" style="animation-delay:2s" x="708" y="632" width="12" height="16" rx="2"/>
        <path d="M798 666 v-26 a10 10 0 0 1 20 0 v26Z" fill="#FFC93C"/>
        <rect x="874" y="574" width="8" height="12" rx="2"/>
        <rect class="mgp-win" style="animation-delay:4s" x="918" y="622" width="14" height="14" rx="2"/>
        <rect x="986" y="614" width="12" height="14" rx="2"/>
        <rect x="540" y="628" width="12" height="12" rx="2"/>
        <rect class="mgp-win" style="animation-delay:1s" x="566" y="628" width="12" height="12" rx="2"/>
        <rect x="1050" y="628" width="12" height="12" rx="2"/>
      </g>
      <g opacity=".5"><circle cx="760" cy="630" r="160" fill="url(#mgp-glow)"/></g>
      <g fill="#c9d6ee">
        <circle class="mgp-smoke" cx="664" cy="566" r="7"/>
        <circle class="mgp-smoke" style="animation-delay:1.6s" cx="666" cy="566" r="6"/>
        <circle class="mgp-smoke" style="animation-delay:3.2s" cx="662" cy="566" r="6"/>
      </g>
    </svg>
  </div>
  <div class="mgp-snow" data-mgp="snowMid"></div>
  <div class="mgp-layer" data-depth="34">
    <svg class="mgp-scene" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="mgp-ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dbe6f7"/></linearGradient>
        <linearGradient id="mgp-cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE27A" stop-opacity=".55"/><stop offset="1" stop-color="#FFE27A" stop-opacity="0"/></linearGradient>
        <radialGradient id="mgp-pool"><stop offset="0" stop-color="#FFE9A0" stop-opacity=".7"/><stop offset="1" stop-color="#FFE9A0" stop-opacity="0"/></radialGradient>
        <linearGradient id="mgp-carBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#e3e9f3"/><stop offset="1" stop-color="#b8c4d9"/></linearGradient>
        <linearGradient id="mgp-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b5580"/><stop offset="1" stop-color="#14223f"/></linearGradient>
      </defs>
      <path d="M0 770 C 260 730 520 790 820 760 S 1260 735 1440 765 V900 H0Z" fill="url(#mgp-ground)"/>
      <path d="M0 830 C 300 805 640 850 980 822 S 1340 815 1440 830 V900 H0Z" fill="#eef3fc"/>
      <g transform="translate(905 0)">
        <path class="mgp-beam" d="M28 470 L-70 790 L126 790Z" fill="url(#mgp-cone)"/>
        <ellipse cx="28" cy="790" rx="120" ry="18" fill="url(#mgp-pool)"/>
        <rect x="24" y="470" width="8" height="320" fill="#0b1630"/>
        <path d="M28 470 C 28 440 60 440 70 452" fill="none" stroke="#0b1630" stroke-width="7"/>
        <rect x="8" y="458" width="40" height="14" rx="4" fill="#0b1630"/>
        <circle cx="28" cy="474" r="9" fill="#FFF1B8"/>
        <path d="M4 458 C 14 446 42 446 52 458Z" fill="#eef4ff"/>
      </g>
    </svg>
  </div>
  <div class="mgp-layer" data-depth="40">
    <svg class="mgp-car" viewBox="-30 -170 410 300" aria-hidden="true">
      <g>
        <ellipse cx="160" cy="112" rx="175" ry="14" fill="#8ea3c9" opacity=".45"/>
        <image href="/go/pause_car.webp" x="-10" y="-34" width="370" height="142" style="filter:brightness(.9) saturate(.92)"/>
        <path d="M30 112 Q60 96 96 106 Q130 96 160 112Z M210 112 Q246 98 280 106 Q312 98 340 112Z" fill="#f3f7ff" opacity=".9"/>
        <g transform="translate(130 -150)">
          <path d="M0 18 Q0 0 18 0 L170 0 Q188 0 188 18 L188 74 Q188 92 170 92 L66 92 L44 112 L46 92 L18 92 Q0 92 0 74Z" fill="rgba(9,19,44,.88)" stroke="rgba(255,255,255,.18)"/>
          <g transform="translate(52 66)">
            <path d="M-34 0 A34 34 0 0 1 34 0" fill="none" stroke="#2c3b5e" stroke-width="8" stroke-linecap="round"/>
            <path d="M-34 0 A34 34 0 0 1 -24 -24" fill="none" stroke="#ff4d5e" stroke-width="8" stroke-linecap="round"/>
            <text x="-36" y="18" font-family="Inter,Segoe UI,sans-serif" font-weight="800" font-size="11" fill="#ff7a86">E</text>
            <text x="30" y="18" font-family="Inter,Segoe UI,sans-serif" font-weight="800" font-size="11" fill="#7f8fb3">F</text>
            <g class="mgp-needle"><path d="M0 0 L-27 -6" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></g>
            <circle r="5" fill="#fff"/>
          </g>
          <g class="mgp-fuelwarn" transform="translate(106 20)" fill="none" stroke="#ff4d5e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
            <path d="M2 44V6a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v38M0 44h28M26 18h4a4 4 0 0 1 4 4v12a3 3 0 0 0 6 0V14l-6-6M7 14h14"/>
          </g>
          <text x="148" y="78" text-anchor="middle" font-family="Inter,Segoe UI,sans-serif" font-weight="800" font-size="12" fill="#ff7a86" class="mgp-fuelwarn">Benzin yo‘q</text>
        </g>
      </g>
    </svg>
  </div>
  <div class="mgp-snow" data-mgp="snowNear"></div>
  <div class="mgp-frost"></div>
  <div class="mgp-grain"></div>
</div>`

function sprinkle(root: HTMLElement) {
  const rnd = Math.random
  const sky = root.querySelector<HTMLElement>('[data-mgp="sky"]')
  if (sky) {
    for (let i = 0; i < 140; i++) {
      const s = document.createElement('span')
      s.className = 'mgp-star'
      const z = rnd() * 1.8 + 0.6
      s.style.cssText =
        `left:${rnd() * 100}%;top:${rnd() * 58}%;width:${z}px;height:${z}px;` +
        `animation-duration:${rnd() * 4 + 2.5}s;animation-delay:${-rnd() * 6}s`
      sky.appendChild(s)
    }
  }
  const snow = (key: string, n: number, min: number, max: number, blur: number, dur: number) => {
    const el = root.querySelector<HTMLElement>(`[data-mgp="${key}"]`)
    if (!el) return
    for (let i = 0; i < n; i++) {
      const f = document.createElement('span')
      f.className = 'mgp-flake'
      const s = rnd() * (max - min) + min
      f.style.cssText =
        `left:${rnd() * 104 - 2}%;width:${s}px;height:${s}px;opacity:${rnd() * 0.5 + 0.4};` +
        `filter:blur(${blur}px);animation-duration:${(rnd() * dur) / 2 + dur}s;animation-delay:${-rnd() * dur * 1.6}s;` +
        `--dx:${rnd() * 120 - 60}px`
      el.appendChild(f)
    }
  }
  const small = window.innerWidth < 640
  snow('snowFar', small ? 50 : 90, 1.2, 2.4, 0, 18)
  snow('snowMid', small ? 34 : 60, 2.5, 4.5, 0.3, 12)
  snow('snowNear', small ? 10 : 18, 6, 10, 2.2, 7)
}

/** Butun ekranli "Qishki tanaffus": superadmin tugmasi o'chirilgach o'zi yopiladi */
export default function OrdersPauseBanner() {
  const pause = useOrdersPause()
  const stageRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!pause) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [pause])

  const active = !!pause
  useEffect(() => {
    const root = stageRef.current
    if (!active || !root) return
    sprinkle(root)
    const layers = Array.from(root.querySelectorAll<HTMLElement>('.mgp-layer'))
    const move = (e: PointerEvent) => {
      const x = e.clientX / window.innerWidth - 0.5
      const y = e.clientY / window.innerHeight - 0.5
      layers.forEach((l) => {
        const d = Number(l.dataset.depth || 0)
        l.style.transform = `translate3d(${-x * d}px,${-y * d * 0.6}px,0)`
      })
    }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [active])

  if (!pause) return null
  return (
    <div className="mgp" role="alertdialog" aria-modal="true" aria-labelledby="mgp-title">
      <style>{CSS}</style>
      <div ref={stageRef} className="mgp-stagewrap" dangerouslySetInnerHTML={{ __html: STAGE }} />
      <div className="mgp-ui">
        <header className="mgp-rise" style={{ animationDelay: '.05s' }}>
          <div className="mgp-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/go/logo.png" alt="MilliyGo" width={42} height={42} />
            MilliyGo
          </div>
          <div className="mgp-status">
            <i />
            <b>Xizmat vaqtincha to‘xtatilgan</b>
          </div>
        </header>
        <main>
          <div className="mgp-copy">
            <div className="mgp-eyebrow mgp-rise" style={{ animationDelay: '.15s' }}>
              Qishki tanaffus
            </div>
            <h1 id="mgp-title" className="mgp-rise" style={{ animationDelay: '.25s' }}>
              Qish biroz
              <br />
              qattiq keldi.
              <span className="mgp-y">Tez orada qaytamiz.</span>
            </h1>
            <p className="mgp-msg mgp-rise" style={{ animationDelay: '.4s' }}>
              {pause.message}
            </p>
            <div className="mgp-facts mgp-rise" style={{ animationDelay: '.55s' }}>
              <div className="mgp-fact">
                <span>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#9cc8ff"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  >
                    <path d="M12 2v20M4.9 4.9l14.2 14.2M2 12h20M4.9 19.1 19.1 4.9" />
                  </svg>
                </span>
                Qattiq sovuq, yo‘llar sirpanchiq
              </div>
              <div className="mgp-fact">
                <span>
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#FFD60A"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 22V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v17M2 22h13M14 9h2a2 2 0 0 1 2 2v6a2 2 0 0 0 4 0V8l-3-3M6 8h5" />
                  </svg>
                </span>
                Yoqilg‘i tanqisligi
              </div>
            </div>
          </div>
        </main>
        <footer className="mgp-rise" style={{ animationDelay: '.7s' }}>
          <i />
          Xizmat ochilishi bilan bu sahifa o‘zi yangilanadi
        </footer>
      </div>
    </div>
  )
}
