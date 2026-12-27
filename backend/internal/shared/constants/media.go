package constants

import "time"

const (
	// MaxImageBytes 限制单张原图上传和读取大小。
	MaxImageBytes = 8 << 20
	// MaxImagePixels 限制解码后的内存规模。
	MaxImagePixels = 20_000_000
	// MultipartOverhead 为 multipart 边界与文件头预留空间。
	MultipartOverhead = 64 << 10
	// UnusedMediaRetention 为未绑定业务的上传保留七天。
	UnusedMediaRetention = 7 * 24 * time.Hour
	// DraftMediaRetention 从最后一次显式草稿续期保留七天。
	DraftMediaRetention = 7 * 24 * time.Hour
	// MediaCleanupInterval 是进程内清理扫描间隔（每周一次）。
	MediaCleanupInterval = 7 * 24 * time.Hour
	// MediaRetryDelay 限制对象删除失败的重试频率。
	MediaRetryDelay = 5 * time.Minute
	// MediaCleanupBatch 限制一轮清理的候选数量。
	MediaCleanupBatch = 100
	// MediaOperationTimeout 限制单次对象存储请求。
	MediaOperationTimeout = 20 * time.Second
	// ImagePreviewMaxSide 限制压缩预览图的长边最大像素。
	ImagePreviewMaxSide = 1280
	// ImagePreviewJPEGQuality 限制压缩预览图的 JPEG 质量。
	ImagePreviewJPEGQuality = 82
	// ImagePreviewMinBytes 低于该字节数且尺寸未超限的小图直接返回原图，避免无意义重压缩。
	ImagePreviewMinBytes = 120 << 10
	// MediaCacheMaxBytes 限制服务端热图内存缓存总容量。
	MediaCacheMaxBytes = 64 << 20
	// MediaCacheMaxItemBytes 限制进入热图缓存的单张图片上限，避免少数巨图挤出常用图片。
	MediaCacheMaxItemBytes = 4 << 20
	// MediaReadRateWindow 限制单 IP 短期图片读取统计窗口。
	MediaReadRateWindow = time.Minute
	// MediaReadMinuteLimit 限制单 IP 每分钟允许读取图片的次数。
	MediaReadMinuteLimit = 120
	// MediaReadHourWindow 限制单 IP 长期图片读取统计窗口。
	MediaReadHourWindow = time.Hour
	// MediaReadHourLimit 限制单 IP 每小时允许读取图片的次数。
	MediaReadHourLimit = 1500
	// PublicMediaCacheControl 为不可变的已发布公开图片启用长期强缓存。
	PublicMediaCacheControl = "public, max-age=31536000, immutable"
	// PrivateMediaCacheControl 为未发布草稿图片仅启用本人浏览器短缓存。
	PrivateMediaCacheControl = "private, max-age=3600, immutable"
)
