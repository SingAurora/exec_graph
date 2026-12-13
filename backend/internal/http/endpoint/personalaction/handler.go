// Package personalaction 提供个人行动库的 HTTP 适配层。
package personalaction

import (
	"context"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/personalaction"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
)

// Handler 持有个人行动库服务和会话校验依赖。
type Handler struct {
	service *app.Service
	auth    *identity.Service
}

// New 创建个人行动库 HTTP 处理器。
func New(service *app.Service, auth *identity.Service) *Handler {
	return &Handler{service: service, auth: auth}
}

// Create 新建一条个人行动。
func (h *Handler) Create(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, input app.CreateInput) (app.ActionView, error) {
		return h.service.Create(ctx, actor.UserID, input)
	})
}

// Update 修改本人的一条个人行动。
func (h *Handler) Update(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, input app.UpdateInput) (app.ActionView, error) {
		return h.service.Update(ctx, actor.UserID, input)
	})
}

// Delete 逻辑删除本人的一条个人行动。
func (h *Handler) Delete(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, input app.DeleteInput) (app.DeleteResult, error) {
		if err := h.service.Delete(ctx, actor.UserID, input); err != nil {
			return app.DeleteResult{}, err
		}
		return app.DeleteResult{Deleted: true}, nil
	})
}

// GetInfo 读取单条公开行动及其关联的表达列表。
func (h *Handler) GetInfo(c *gin.Context) {
	actionUUID := strings.TrimSpace(c.Query("actionUuid"))
	out, err := h.service.GetInfo(c.Request.Context(), actionUUID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// ProfileList 分页读取指定用户的公开行动库，支持关键词检索与排序。
func (h *Handler) ProfileList(c *gin.Context) {
	userUUID := strings.TrimSpace(c.Query("userUuid"))
	keyword := c.Query("keyword")
	sort := c.Query("sort")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	out, err := h.service.ListByAuthor(c.Request.Context(), userUUID, keyword, sort, page, pageSize)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}
