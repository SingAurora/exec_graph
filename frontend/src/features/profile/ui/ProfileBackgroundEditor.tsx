import { ImagePlus, RotateCcw } from 'lucide-react'
import { type ChangeEvent, useId, useRef, useState } from 'react'
import { ProfileCover } from '../../../entities/profile/ui/ProfileCover'
import { formatMegabytes, imageUploadAccept, imageUploadLimits, readImageFile } from '../../../shared/lib/image'
import { ImageCropDialog, type ImageCropSource } from '../../../shared/ui/image-crop/ImageCropDialog'

/** Crops and compresses a local profile cover and supports switching back to the default cover. */
export function ProfileBackgroundEditor({ value, onChange, onLoadingChange, label = '主页头图' }: {
  value?: string
  onChange: (image: string | undefined) => void
  onLoadingChange: (loading: boolean) => void
  label?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const errorId = useId()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [source, setSource] = useState<ImageCropSource>()
  const [open, setOpen] = useState(false)
  const hasCustomCover = Boolean(value?.trim())

  const openFilePicker = () => {
    input.current?.click()
  }

  const selectImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = event.target.files ?? []
    event.target.value = ''
    if (!file) return
    setError('')
    if (!file.type.startsWith('image/')) {
      setError('请选择图片文件')
      return
    }
    if (file.size > imageUploadLimits.profileCover) {
      setError(`头图不能超过 ${formatMegabytes(imageUploadLimits.profileCover)}`)
      return
    }
    setLoading(true)
    onLoadingChange(true)
    try {
      setSource({ url: await readImageFile(file), size: file.size })
      setOpen(true)
    } catch {
      setError('图片无法读取，请选择其他图片')
    } finally {
      setLoading(false)
      onLoadingChange(false)
    }
  }

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-ink">{label}</span>
        <span className="text-[11px] text-muted">{hasCustomCover ? '自定义头图' : '默认头图'}</span>
      </div>
      <button
        className="group relative block w-full overflow-hidden rounded-lg border border-line/80 bg-transparent p-0 text-left"
        type="button"
        disabled={loading}
        title={hasCustomCover ? '更换头图' : '上传头图'}
        onClick={openFilePicker}
      >
        <ProfileCover image={value} size="preview" />
        <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
          <ImagePlus size={18} />
          <span className="sr-only">编辑头图</span>
        </span>
      </button>
      <div className="flex flex-wrap items-center gap-2">
        <button className="quiet-button !h-8 !px-3 !text-xs" type="button" disabled={loading} onClick={openFilePicker}>
          <ImagePlus size={14} />
          {loading ? '读取中…' : hasCustomCover ? '更换头图' : '上传头图'}
        </button>
        <button
          className="text-button text-xs"
          type="button"
          disabled={loading || !hasCustomCover}
          onClick={() => {
            setError('')
            onChange(undefined)
          }}
        >
          <RotateCcw size={13} />
          使用默认头图
        </button>
      </div>
      <input
        className="sr-only"
        ref={input}
        type="file"
        accept={imageUploadAccept}
        title="上传主页头图"
        disabled={loading}
        onChange={selectImage}
      />
      {error && <p className="text-xs text-coral" id={errorId}>{error}</p>}
      <ImageCropDialog open={open} image={source} variant="cover" onOpenChange={setOpen} onConfirm={onChange} />
    </div>
  )
}
