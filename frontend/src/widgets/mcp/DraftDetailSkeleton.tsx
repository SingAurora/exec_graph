/** 草稿详情页专属骨架屏：与加载后的标题、操作栏、正文段落和底部关联区保持同一版式节奏。 */
export function DraftDetailSkeleton() {
  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll pt-6 pb-16 max-[800px]:mr-0 max-[800px]:pr-0">
        <div className="w-full motion-safe:animate-pulse" data-draft-detail-skeleton>
          <span className="sr-only">正在加载草稿详情</span>

          {/* 标题、元信息与右侧操作按钮占位 */}
          <header className="border-b border-line/70 pb-5">
            <div className="h-7 w-3/5 max-w-[460px] rounded-md bg-line/85" />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="h-5 w-24 rounded-full bg-line/75" />
                <div className="h-4 w-32 rounded bg-line/65" />
                <div className="h-4 w-20 rounded bg-line/55" />
              </div>
              <div className="flex items-center gap-2">
                <div className="h-8 w-24 rounded-lg bg-line/65" />
                <div className="h-8 w-24 rounded-full bg-line/80" />
              </div>
            </div>
          </header>

          {/* 正文段落与配图占位 */}
          <div className="mt-6 space-y-3.5">
            <div className="h-3.5 w-full rounded bg-line/70" />
            <div className="h-3.5 w-[94%] rounded bg-line/65" />
            <div className="h-3.5 w-4/5 rounded bg-line/60" />

            <div className="pt-2">
              <div className="h-48 w-full max-w-[540px] rounded-xl bg-soft" />
            </div>

            <div className="space-y-3 pt-2">
              <div className="h-3.5 w-full rounded bg-line/70" />
              <div className="h-3.5 w-[88%] rounded bg-line/65" />
              <div className="h-3.5 w-2/3 rounded bg-line/60" />
            </div>
          </div>

          {/* 关联问题 / 引用 / 行动区块占位 */}
          <div className="mt-10 border-t border-line/70 pt-6">
            <div className="h-4 w-28 rounded bg-line/75" />
            <div className="mt-3.5 grid gap-2.5">
              <div className="h-14 w-full rounded-xl bg-soft/80" />
              <div className="h-14 w-full rounded-xl bg-soft/65" />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
