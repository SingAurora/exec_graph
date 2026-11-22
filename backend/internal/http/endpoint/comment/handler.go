// Package comment 适配表达评论读写。
package comment

import (
	"context"
	"strconv"

	"github.com/gin-gonic/gin"
	app "github.com/singaurora/exec-graph/backend/internal/application/comment"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
)

// Handler 持有评论和身份服务。
type Handler struct {
	service *app.Service
	auth    *identity.Service
}

// New 创建评论适配器。
func New(service *app.Service, auth *identity.Service) *Handler { return &Handler{service, auth} }

// List 读取某条表达来源节点下的评论，未登录也可以查看但不能删除。
func (h *Handler) List(c *gin.Context) {
	nodeID := c.Query("expressionNodeUuid")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	actorID := ""
	if actor, err := h.auth.Authorize(c.Request.Context(), common.SessionToken(c)); err == nil {
		actorID = actor.UserID
	}
	out, err := h.service.List(c.Request.Context(), actorID, app.ListInput{ExpressionNodeUUID: nodeID, Page: page, PageSize: size})
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// Create 创建评论或一层回复。
func (h *Handler) Create(c *gin.Context) { common.Mutation(c, h.auth, h.service.Create) }

// Delete 删除自己的评论。
func (h *Handler) Delete(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, input app.DeleteInput) (struct{}, error) {
		return struct{}{}, h.service.Delete(ctx, actor, input)
	})
}
