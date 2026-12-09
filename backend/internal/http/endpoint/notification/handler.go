// Package notification 适配关注通知列表和已读状态。
package notification

import (
	"context"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/notification"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
)

// Handler 持有通知和身份服务。
type Handler struct {
	service *app.Service
	auth    *identity.Service
}

// New 创建通知适配器。
func New(service *app.Service, auth *identity.Service) *Handler { return &Handler{service, auth} }

// List 返回当前用户的通知列表。
func (h *Handler) List(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	actor, err := h.auth.Authorize(c.Request.Context(), common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.List(c.Request.Context(), actor, c.DefaultQuery("filter", "all"), page, size)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// Set 设置单条通知已读状态。
func (h *Handler) Set(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, input app.SetInput) (struct{}, error) {
		return struct{}{}, h.service.SetRead(ctx, actor, input)
	})
}

// ReadAll 标记当前用户某一类通知已读。
func (h *Handler) ReadAll(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, input app.ReadAllInput) (struct{}, error) {
		return struct{}{}, h.service.ReadAll(ctx, actor, input)
	})
}

// ReadProblem 标记登录用户指定范围内的话题更新为已读。
func (h *Handler) ReadProblem(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, input app.ReadProblemInput) (struct{}, error) {
		return struct{}{}, h.service.ReadProblem(ctx, actor, input)
	})
}
