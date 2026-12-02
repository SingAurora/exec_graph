import './app-backdrop.css'

/** 右上角轻量行动轨迹与节点几何暗纹，随主题色自适应且不干扰正文阅读。 */
export function AppBackdrop() {
  return (
    <div className="app-backdrop">
      <div className="app-backdrop-trail">
        <svg viewBox="0 0 360 280" fill="none">
          {/* 极淡背景辅助弧线 */}
          <circle cx="356" cy="-12" r="248" stroke="var(--app-doodle-fill)" strokeWidth="1" />
          <circle cx="356" cy="-12" r="168" stroke="var(--app-doodle-fill)" strokeWidth="1" />

          {/* 主行动轨迹：沿纸面流畅串起行动节点 */}
          <path
            d="M72 24 C106 30 120 52 138 66 C168 90 184 106 214 114 C248 124 268 144 294 152 C322 160 342 164 362 168"
            stroke="var(--app-doodle-ink)"
            strokeWidth="1.35"
            strokeLinecap="round"
          />

          {/* 合入与分支路径：上方合入主节点，再引出后续行动 */}
          <path
            d="M176 18 C184 56 196 86 214 114 C228 142 238 172 248 198 C258 220 270 234 284 246"
            stroke="var(--app-doodle-ink)"
            strokeWidth="1.15"
            strokeOpacity="0.72"
            strokeLinecap="round"
          />

          {/* 虚线引用连线：呼应节点之间的跨域引用 */}
          <path
            d="M138 66 C126 122 178 182 248 198"
            stroke="var(--app-doodle-ink)"
            strokeWidth="1.15"
            strokeDasharray="3.5 4.5"
            strokeLinecap="round"
            strokeOpacity="0.8"
          />

          {/* 起点微点 */}
          <circle cx="72" cy="24" r="2.2" fill="var(--app-doodle-ink)" fillOpacity="0.75" />
          <circle cx="176" cy="18" r="2.2" fill="var(--app-doodle-ink)" fillOpacity="0.65" />

          {/* 普通行动节点 */}
          <circle cx="138" cy="66" r="5" fill="var(--paper)" stroke="var(--app-doodle-ink)" strokeWidth="1.35" />
          <circle cx="138" cy="66" r="2" fill="var(--app-doodle-ink)" />

          {/* 中心合入节点（表达节点） */}
          <circle cx="214" cy="114" r="13" fill="var(--app-doodle-fill)" />
          <circle cx="214" cy="114" r="6.5" fill="var(--paper)" stroke="var(--app-doodle-ink)" strokeWidth="1.5" />
          <circle cx="214" cy="114" r="2.5" fill="var(--app-doodle-ink)" />

          {/* 延伸节点与被引用节点 */}
          <circle cx="294" cy="152" r="4.5" fill="var(--paper)" stroke="var(--app-doodle-ink)" strokeWidth="1.3" />
          <circle cx="248" cy="198" r="7.5" fill="var(--app-doodle-fill)" />
          <circle cx="248" cy="198" r="4" fill="var(--paper)" stroke="var(--app-doodle-ink)" strokeWidth="1.3" />
        </svg>
      </div>
    </div>
  )
}
