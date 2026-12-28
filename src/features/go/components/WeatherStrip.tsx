import { useState } from 'react'
import { useWeather, type Weather, type WeatherKind } from '../lib/weather'
import { cx } from '../lib/utils'

const deg = (n: number | null) => (n == null ? '—' : `${n > 0 ? '+' : ''}${n}°`)

/** Ob-havo belgisi — kichik rangli chizma (rasm fayllarisiz) */
export function WeatherGlyph({
  kind,
  night,
  size = 40,
}: {
  kind: WeatherKind
  night?: boolean
  size?: number
}) {
  const sun = (
    <g>
      <circle cx="24" cy="24" r="9" fill="#FBBF24" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <line
          key={a}
          x1="24"
          y1="8.5"
          x2="24"
          y2="4.5"
          stroke="#FBBF24"
          strokeWidth="3"
          strokeLinecap="round"
          transform={`rotate(${a} 24 24)`}
        />
      ))}
    </g>
  )
  const moon = <path d="M31 30.5A12 12 0 0 1 19.5 12a12 12 0 1 0 11.5 18.5Z" fill="#A5B4FC" />
  const cloud = (fill: string, y = 0) => (
    <path
      transform={`translate(0 ${y})`}
      d="M14 34a8 8 0 0 1-1-15.9A11 11 0 0 1 34.3 16 9 9 0 0 1 35 34Z"
      fill={fill}
    />
  )
  const drops = (n: number, color: string) =>
    Array.from({ length: n }, (_, i) => (
      <line
        key={i}
        x1={17 + i * (16 / Math.max(1, n - 1))}
        y1="37"
        x2={15 + i * (16 / Math.max(1, n - 1))}
        y2="43"
        stroke={color}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    ))
  let body
  if (kind === 'clear') body = night ? moon : sun
  else if (kind === 'partly')
    body = (
      <>
        <g transform="translate(9 -7) scale(0.72)">{night ? moon : sun}</g>
        {cloud('#CBD5E1', 4)}
      </>
    )
  else if (kind === 'cloudy') body = cloud('#94A3B8', 1)
  else if (kind === 'fog')
    body = (
      <>
        {cloud('#CBD5E1', -4)}
        {[36, 42].map((y) => (
          <line
            key={y}
            x1="11"
            y1={y}
            x2="37"
            y2={y}
            stroke="#94A3B8"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        ))}
      </>
    )
  else if (kind === 'drizzle')
    body = (
      <>
        {cloud('#94A3B8', -5)}
        {drops(2, '#38BDF8')}
      </>
    )
  else if (kind === 'rain')
    body = (
      <>
        {cloud('#64748B', -5)}
        {drops(3, '#0EA5E9')}
      </>
    )
  else if (kind === 'snow')
    body = (
      <>
        {cloud('#94A3B8', -5)}
        {[16, 24, 32].map((x, i) => (
          <circle key={x} cx={x} cy={i === 1 ? 42 : 38.5} r="2.3" fill="#7DD3FC" />
        ))}
      </>
    )
  else
    body = (
      <>
        {cloud('#475569', -5)}
        <path d="M25 32l-6 8h5l-2 6 7-9h-5l2-5Z" fill="#FBBF24" />
      </>
    )
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
      {body}
    </svg>
  )
}

/** Ob-havoga qarab bir og'iz iliq maslahat */
function hint(w: Weather) {
  const { kind, temp } = w.current
  if (kind === 'storm') return 'Iloji bo‘lsa uyda bo‘ling'
  if (kind === 'snow')
    return temp <= -5
      ? 'Qor va sovuq — issiqroq kiyining'
      : 'Qor yog‘yapti — yo‘lda ehtiyot bo‘ling'
  if (kind === 'rain' || kind === 'drizzle') return 'Soyabonni unutmang'
  if (kind === 'fog') return 'Tuman — yo‘lda ehtiyot bo‘ling'
  if (temp >= 35) return 'Juda issiq — ko‘proq suv iching'
  if (temp <= -5) return 'Sovuq — issiqroq kiyining'
  if ((w.today.rain_chance ?? 0) >= 60) return 'Bugun yomg‘ir yog‘ishi mumkin — soyabon oling'
  return null
}

/** Bosh sahifadagi ob-havo qatori (faqat G'allaorol). Bosilsa keyingi kunlar ochiladi. */
export default function WeatherStrip({ className }: { className?: string }) {
  const w = useWeather().data
  const [open, setOpen] = useState(false)
  if (!w) return null
  const tip = hint(w)
  return (
    <div
      className={cx(
        'overflow-hidden rounded-[18px] border border-solid border-[#E3ECF7] bg-[#F4F8FD]',
        className
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-3.5 py-2.5 text-left"
      >
        <WeatherGlyph kind={w.current.kind} night={!w.current.is_day} />
        <span className="text-[1.75rem] font-[800] leading-none tracking-[-0.02em] text-[#0F172A]">
          {deg(w.current.temp)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.875rem] font-[700] text-[#0F172A]">
            {w.place} · {w.current.text}
          </span>
          <span className="block truncate text-[0.75rem] font-[500] text-[#64748B]">
            {tip || `Bugun ${deg(w.today.min)} … ${deg(w.today.max)}`}
          </span>
        </span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={cx('shrink-0 text-[#64748B] transition-transform', open && 'rotate-180')}
        >
          <path
            d="M6 9l6 6 6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {open && (
        <div className="border-0 border-t border-solid border-[#E3ECF7] px-3.5 pb-3 pt-2.5">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[0.75rem] font-[600] text-[#475569]">
            <span>
              Bugun {deg(w.today.min)} … {deg(w.today.max)}
            </span>
            {w.current.feels_like != null && <span>Seziladi {deg(w.current.feels_like)}</span>}
            {w.current.wind != null && <span>Shamol {w.current.wind} m/s</span>}
            {w.current.humidity != null && <span>Namlik {w.current.humidity}%</span>}
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {w.days.map((d) => (
              <div key={d.date} className="rounded-[14px] bg-white px-2 py-2 text-center">
                <div className="text-[0.75rem] font-[700] text-[#0F172A]">{d.weekday}</div>
                <div className="my-0.5 flex justify-center">
                  <WeatherGlyph kind={d.kind} size={32} />
                </div>
                <div className="truncate text-[0.688rem] font-[500] text-[#64748B]">{d.text}</div>
                <div className="mt-0.5 text-[0.813rem] font-[800] text-[#0F172A]">
                  {deg(d.max)} <span className="font-[600] text-[#94A3B8]">{deg(d.min)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
