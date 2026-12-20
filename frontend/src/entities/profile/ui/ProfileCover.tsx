import {useState} from 'react'
import defaultProfileBackground from '../../../../assets/profile-cover-landscape.jpg'
import {resolveBackendUrl} from '../../../shared/api/backend-origin'
import {ImagePreviewTrigger} from '../../../shared/ui/ImagePreviewTrigger'

/** Profile cover with a landscape fallback shared by the public header and settings preview. */
export function ProfileCover({image, size, preview = false}: {
    image?: string;
    size: 'header' | 'preview' | 'sidebar' | 'compact';
    preview?: boolean
}) {
    const [failedImage, setFailedImage] = useState<string>()
    const isCardCover = size === 'compact' || size === 'sidebar'
    const sizeClass = {header: 'aspect-[5/1] rounded-lg', preview: 'aspect-[5/1] rounded-lg', sidebar: 'h-16', compact: 'h-14'}[size]
    const resolvedImage = image ? resolveBackendUrl(image) : undefined
    const source = resolvedImage && resolvedImage !== failedImage ? resolvedImage : defaultProfileBackground
    return (
        <div className={`relative overflow-hidden bg-soft ${sizeClass}`}>
            {source !== failedImage &&
                <img className={`absolute inset-0 size-full object-cover${isCardCover ? ' dark:brightness-90' : ''}`} src={source} alt="" onError={() => setFailedImage(source)}/>}
            {isCardCover &&
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/15 via-transparent to-transparent dark:from-black/30"/>}
            {preview && source !== failedImage &&
                <ImagePreviewTrigger image={{url: source, alt: '主页背景'}} className="absolute inset-0 size-full rounded-lg"/>}
        </div>
    )
}
