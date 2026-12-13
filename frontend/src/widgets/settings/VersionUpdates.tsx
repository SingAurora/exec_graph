import { currentVersion, versionUpdates } from './version-updates'

/** 版本更新记录，展示当前版本号与各版本核心改动。 */
export function VersionUpdates() {
  return (
    <div className="mt-7 grid grid-cols-[minmax(130px,1fr)_minmax(0,460px)] items-start gap-8 max-[720px]:grid-cols-1 max-[720px]:gap-5">
      <div>
        <h2 className="text-base font-semibold">版本更新</h2>
        <p className="mt-2 text-xs leading-5 text-muted">
          当前版本
          <span className="ml-1.5 rounded-full bg-signal-soft px-2 py-0.5 font-semibold text-signal">{currentVersion.version}</span>
        </p>
        <p className="mt-1 text-xs leading-5 text-muted">最近更新 {currentVersion.date}</p>
      </div>
      <div className="grid gap-4">
        {versionUpdates.map((update, index) => (
          <section className="rounded-lg border border-line bg-surface p-4" key={update.version}>
            <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className="text-sm font-semibold text-ink">{update.version}</h3>
              {index === 0 && <span className="rounded-full bg-signal-soft px-2 py-0.5 text-[10px] font-semibold text-signal">最新</span>}
              <time className="ml-auto text-[11px] tabular-nums text-muted" dateTime={update.date}>{update.date}</time>
            </header>
            <p className="mt-1 text-[13px] font-medium text-copy">{update.title}</p>
            <ul className="mt-3 grid gap-1.5">
              {update.items.map((item) => (
                <li className="flex gap-2 text-xs leading-5 text-muted" key={item}>
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-signal/55" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
