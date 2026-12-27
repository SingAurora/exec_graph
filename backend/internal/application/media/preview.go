package media

import (
	"bytes"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	"path"
	"strings"

	xdraw "golang.org/x/image/draw"

	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
)

// PreviewKey 根据原图对象键推导确定性的压缩预览图对象键（同目录 <uuid>.preview.jpg）。
func PreviewKey(objectKey string) string {
	ext := path.Ext(objectKey)
	if ext == "" {
		return ""
	}
	return strings.TrimSuffix(objectKey, ext) + ".preview.jpg"
}

// buildPreview 将大图等比缩放至长边不超过 ImagePreviewMaxSide 并编码为 JPEG；
// 若原图本身体积小且尺寸未超限，或压缩后体积未缩小，则返回 ok=false 以直接使用原图。
func buildPreview(body []byte) ([]byte, bool) {
	if len(body) == 0 {
		return nil, false
	}
	src, _, err := image.Decode(bytes.NewReader(body))
	if err != nil {
		return nil, false
	}
	bounds := src.Bounds()
	w, h := bounds.Dx(), bounds.Dy()
	if w < 1 || h < 1 {
		return nil, false
	}
	maxSide := constants.ImagePreviewMaxSide
	needResize := w > maxSide || h > maxSide
	if !needResize && len(body) <= constants.ImagePreviewMinBytes {
		return nil, false
	}

	targetW, targetH := w, h
	if needResize {
		if w >= h {
			targetW = maxSide
			targetH = max(1, int(int64(h)*int64(maxSide)/int64(w)))
		} else {
			targetH = maxSide
			targetW = max(1, int(int64(w)*int64(maxSide)/int64(h)))
		}
	}

	// 铺白底后再缩放绘制，避免透明 PNG/WebP 转 JPEG 时出现黑底。
	dst := image.NewRGBA(image.Rect(0, 0, targetW, targetH))
	draw.Draw(dst, dst.Bounds(), &image.Uniform{C: color.White}, image.Point{}, draw.Src)
	if needResize {
		xdraw.BiLinear.Scale(dst, dst.Bounds(), src, bounds, draw.Over, nil)
	} else {
		draw.Draw(dst, dst.Bounds(), src, bounds.Min, draw.Over)
	}

	var encoded bytes.Buffer
	if err := jpeg.Encode(&encoded, dst, &jpeg.Options{Quality: constants.ImagePreviewJPEGQuality}); err != nil {
		return nil, false
	}
	out := encoded.Bytes()
	if len(out) >= len(body) {
		return nil, false
	}
	return out, true
}
