// Package media 适配图片上传、读取及草稿续期，不处理数据库或对象存储细节。
package media

import (
	"context"
	"io"
	"math"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/media"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

// Handler 接收已装配的资产、认证服务与读取防护器。
type Handler struct {
	service *app.Service
	auth    *identity.Service
	guard   *ReadGuard
}

// New 创建图片端点。
func New(service *app.Service, auth *identity.Service, guard *ReadGuard) *Handler {
	return &Handler{service: service, auth: auth, guard: guard}
}

// Upload 在读取文件前校验会话，并限制完整 multipart 请求容量。
func (h *Handler) Upload(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	actor, err := h.auth.Authorize(ctx, common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, constants.MaxImageBytes+constants.MultipartOverhead)
	if err := c.Request.ParseMultipartForm(constants.MaxImageBytes + constants.MultipartOverhead); err != nil {
		if c.Request.MultipartForm != nil {
			_ = c.Request.MultipartForm.RemoveAll()
		}
		common.Fail(c, fault.New(fault.Invalid, "请使用 multipart/form-data 上传不超过 8 MB 的图片"))
		return
	}
	form := c.Request.MultipartForm
	defer form.RemoveAll()
	if len(form.Value) != 0 || len(form.File) != 1 || len(form.File["file"]) != 1 {
		common.Fail(c, fault.New(fault.Invalid, "请只提交一个 file 图片文件"))
		return
	}
	file, err := form.File["file"][0].Open()
	if err != nil {
		common.Fail(c, fault.New(fault.Invalid, "无法读取上传文件"))
		return
	}
	defer file.Close()
	body, err := io.ReadAll(io.LimitReader(file, constants.MaxImageBytes+1))
	if err != nil {
		common.Fail(c, fault.New(fault.Invalid, "无法读取上传文件"))
		return
	}
	out, err := h.service.Upload(ctx, actor, body)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// Retain 是草稿显式续期入口，使用统一 JSON 和认证边界。
func (h *Handler) Retain(c *gin.Context) { common.Mutation(c, h.auth, h.service.Retain) }

// File 未保存资源只向上传者返回，已发布配图允许匿名读取；支持 variant=preview 返回压缩预览图与读取防刷/304 缓存。
func (h *Handler) File(c *gin.Context) {
	if h.guard != nil && !h.guard.CheckReferer(c.GetHeader("Referer"), c.Request.Host) {
		common.Fail(c, fault.New(fault.Forbidden, "不允许跨站直接引用本站图片"))
		return
	}
	if h.guard != nil {
		if retryAfter, err := h.guard.CheckRate(c.Request.Context(), c.ClientIP()); err != nil {
			if seconds := int(math.Ceil(retryAfter.Seconds())); seconds > 0 {
				c.Header("Retry-After", strconv.Itoa(seconds))
			}
			common.Fail(c, err)
			return
		}
	}
	uuid, variant, err := parseFileQuery(c)
	if err != nil {
		common.Fail(c, err)
		return
	}
	viewer := ""
	if token := common.SessionToken(c); token != "" {
		session, err := h.auth.Session(c.Request.Context(), token)
		if err != nil {
			common.Fail(c, err)
			return
		}
		viewer = session.User.ID
	}
	out, err := h.service.FileWithMeta(c.Request.Context(), uuid, viewer, variant, c.GetHeader("If-None-Match"))
	if err != nil {
		common.Fail(c, err)
		return
	}
	c.Header("X-Content-Type-Options", "nosniff")
	if out.ETag != "" {
		c.Header("ETag", out.ETag)
	}
	if out.Public {
		c.Header("Cache-Control", constants.PublicMediaCacheControl)
	} else {
		c.Header("Cache-Control", constants.PrivateMediaCacheControl)
		c.Header("Vary", "Authorization, Cookie")
	}
	if out.NotModified {
		c.Status(http.StatusNotModified)
		return
	}
	c.Data(http.StatusOK, out.MIMEType, out.Body)
}

func parseFileQuery(c *gin.Context) (string, string, error) {
	values := c.Request.URL.Query()
	for key, vals := range values {
		if (key != "assetUuid" && key != "variant") || len(vals) != 1 {
			return "", "", fault.New(fault.Invalid, "查询参数不合法")
		}
	}
	uuid := values.Get("assetUuid")
	if uuid == "" {
		return "", "", fault.New(fault.Invalid, "查询参数不合法")
	}
	return uuid, values.Get("variant"), nil
}
