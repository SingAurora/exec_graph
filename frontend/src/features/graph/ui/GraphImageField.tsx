import { ImagePlus, RotateCcw } from 'lucide-react'
import { useId, useState, type ChangeEvent } from 'react'
import { defaultGraphBackground } from '../../../entities/graph/lib/appearance'
import { GraphAvatar } from '../../../entities/graph/ui/GraphAvatar'
import { formatMegabytes, imageUploadAccept, imageUploadLimits, readImageFile } from '../../../shared/lib/image'
import { ImageCropDialog, type ImageCropSource } from '../../../shared/ui/image-crop/ImageCropDialog'

type GraphImageFieldProps = {
  label: string
  value: string
  fallback?: string
  kind: 'avatar' | 'background'
  onChange: (value: string) => void
  onLoadingChange: (loading: boolean) => void
}

/** 引文图头像与头图上传裁剪控件。 */
export function GraphImageField({ label, value, fallback, kind, onChange, onLoadingChange }: GraphImageFieldProps) {
  const inputId = useId()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [source, setSource] = useState<ImageCropSource>()
  const [cropOpen, setCropOpen] = useState(false)
  const hasCustomImage = Boolean(value.trim())
  const previewImage = value || (kind === 'background' ? defaultGraphBackground : '')

  const selectImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = event.target.files ?? []
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('请选择图片文件')
      return
    }
    const limit = kind === 'avatar' ? imageUploadLimits.avatar : imageUploadLimits.graphCover
    if (file.size > limit) {
      setError(`${kind === 'avatar' ? '引文图头像' : '引文图头图'}不能超过 ${formatMegabytes(limit)}`)
      return
    }
    setLoading(true)
    onLoadingChange(true)
    try {
      setError('')
      setSource({ url: await readImageFile(file), size: file.size })
      setCropOpen(true)
    } catch {
      setError('图片读取失败，请重试')
    } finally {
      setLoading(false)
      onLoadingChange(false)
    }
  }

  return (
    <>
      <div className="grid gap-2">
        {kind === 'avatar' ? (
          <div className="flex flex-wrap items-center gap-4">
            <label
              className="group relative grid size-[68px] flex-none cursor-pointer place-items-center overflow-hidden rounded-2xl border border-line/80 bg-paper transition hover:border-signal"
              htmlFor={inputId}
              title={loading ? '正在读取图片' : hasCustomImage ? '更换头像' : '上传头像'}
            >
              <GraphAvatar graph={{ title: fallback ?? '', avatar: value }} size="header" />
              <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                <ImagePlus size={18} />
                <span className="sr-only">{hasCustomImage ? '更换头像' : '上传头像'}</span>
              </span>
            </label>
            <div className="grid min-w-0 flex-1 gap-1.5">
              <div className="grid gap-0.5">
                <span className="text-xs font-semibold text-ink">{label}</span>
                <span className="text-[11px] text-muted">展示于引文图顶栏与发现列表</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="quiet-button !h-8 cursor-pointer !px-3 !text-xs" htmlFor={inputId}>
                  <ImagePlus size={13} />
                  {loading ? '读取中…' : hasCustomImage ? '更换头像' : '上传头像'}
                </label>
                <button
                  className="text-button text-xs"
                  type="button"
                  disabled={loading || !hasCustomImage}
                  onClick={() => {
                    setError('')
                    onChange('')
                  }}
                >
                  <RotateCcw size={13} />
                  使用文字头像
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">{label}</span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="quiet-button !h-7 cursor-pointer !px-2.5 !text-xs" htmlFor={inputId}>
                  <ImagePlus size={13} />
                  {loading ? '读取中…' : hasCustomImage ? '更换头图' : '上传头图'}
                </label>
                <button
                  className="text-button text-xs"
                  type="button"
                  disabled={loading || !hasCustomImage}
                  onClick={() => {
                    setError('')
                    onChange('')
                  }}
                >
                  <RotateCcw size={13} />
                  使用默认头图
                </button>
              </div>
            </div>
            <label
              className="group relative block aspect-[5/1] w-full cursor-pointer overflow-hidden rounded-lg border border-line/80 bg-paper transition hover:border-signal"
              htmlFor={inputId}
              title={loading ? '正在读取图片' : hasCustomImage ? '更换头图' : '上传头图'}
            >
              <span className="absolute inset-0 bg-cover bg-center bg-no-repeat" style={{ backgroundImage: `url("${previewImage}")` }} />
              <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                <ImagePlus size={18} />
                <span className="sr-only">{hasCustomImage ? '更换头图' : '上传头图'}</span>
              </span>
            </label>
          </div>
        )}
        <input id={inputId} className="sr-only" type="file" accept={imageUploadAccept} title={`上传${label}`} disabled={loading} onChange={selectImage} />
        {error && <span className="text-xs text-coral">{error}</span>}
      </div>
      <ImageCropDialog open={cropOpen} image={source} variant={kind === 'avatar' ? 'avatar' : 'graph-cover'} onOpenChange={setCropOpen} onConfirm={onChange} />
    </>
  )
}
