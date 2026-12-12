import { ImagePlus, RotateCcw } from 'lucide-react'
import { useId, useRef, useState, type ChangeEvent } from 'react'
import { getAvatarLabel } from '../../../shared/lib/avatar'
import { formatMegabytes, imageUploadAccept, imageUploadLimits, readImageFile } from '../../../shared/lib/image'
import { ImageCropDialog, type ImageCropSource } from '../../../shared/ui/image-crop/ImageCropDialog'

type AvatarEditorProps = {
  label?: string
  value: string
  fallback: string
  onChange: (avatar: string) => void
}

/** Provides local avatar selection, square cropping, zooming, and switching back to text avatar. */
export function AvatarEditor({ label = '个人头像', value, fallback, onChange }: AvatarEditorProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState<ImageCropSource>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const hasCustomAvatar = Boolean(value.trim())

  const openFilePicker = () => {
    if (inputRef.current) inputRef.current.value = ''
    inputRef.current?.click()
  }

  const selectImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = event.target.files ?? []
    if (!file) return
    setError('')
    if (!file.type.startsWith('image/')) { setError('请选择图片文件'); return }
    if (file.size > imageUploadLimits.avatar) { setError(`头像不能超过 ${formatMegabytes(imageUploadLimits.avatar)}`); return }
    setLoading(true)
    try {
      setSource({ url: await readImageFile(file), size: file.size })
      setOpen(true)
    } catch {
      setError('图片无法读取，请选择其他图片')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink">{label}</span>
          <span className="text-[11px] text-muted">{hasCustomAvatar ? '自定义头像' : '文字头像'}</span>
        </div>
        <div className="flex items-center gap-4">
          <button
            className="group relative grid size-[76px] flex-none place-items-center overflow-hidden rounded-full border border-line/80 bg-transparent p-0"
            type="button"
            onClick={openFilePicker}
            title={hasCustomAvatar ? '更换头像' : '上传头像'}
            disabled={loading}
          >
            <span
              className={`inline-grid size-[76px] place-items-center overflow-hidden rounded-full bg-signal-soft text-[25px] font-bold text-signal${hasCustomAvatar ? ' bg-cover bg-center bg-no-repeat' : ''}`}
              style={hasCustomAvatar ? { backgroundImage: `url("${value}")` } : undefined}
            >
              {hasCustomAvatar ? '' : getAvatarLabel(fallback)}
            </span>
            <span className="absolute inset-0 grid place-items-center rounded-full bg-black/50 text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
              <ImagePlus size={18} />
              <span className="sr-only">编辑头像</span>
            </span>
          </button>
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <button className="quiet-button !h-8 !px-3 !text-xs" type="button" disabled={loading} onClick={openFilePicker}>
              <ImagePlus size={14} />
              {loading ? '读取中…' : hasCustomAvatar ? '更换头像' : '上传头像'}
            </button>
            <button
              className="text-button text-xs"
              type="button"
              disabled={loading || !hasCustomAvatar}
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
        <input ref={inputRef} id={inputId} className="sr-only" type="file" accept={imageUploadAccept} onChange={selectImage} />
        {error && <p className="text-xs text-coral">{error}</p>}
      </div>
      <ImageCropDialog open={open} image={source} variant="avatar" onOpenChange={setOpen} onConfirm={onChange} />
    </>
  )
}
