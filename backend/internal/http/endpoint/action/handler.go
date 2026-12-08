// Package action 适配行动和文档确认接口。
package action

import (
	"context"

	"github.com/gin-gonic/gin"
	app "github.com/singaurora/exec-graph/backend/internal/application/action"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
)

// Handler 持有已注入的行动应用服务。
type Handler struct {
	service *app.Service
	auth    *identity.Service
}

// New 创建行动 HTTP 适配器。
func New(service *app.Service, auth *identity.Service) *Handler {
	return &Handler{service: service, auth: auth}
}

// Create 确认一份用户提交的行动节点。
func (h *Handler) Create(c *gin.Context) { common.Command(c, h.auth, h.service.Create) }

// Update 修改作者自己发布的行动正文，不影响已发布表达与引用。
func (h *Handler) Update(c *gin.Context) { common.Mutation(c, h.auth, h.service.Update) }

// Delete 删除尚未被接续的终端节点。
func (h *Handler) Delete(c *gin.Context) {
	common.Command(c, h.auth, func(ctx context.Context, actor identity.Actor, _ string, input app.DeleteNodeInput) (struct{}, error) {
		return struct{}{}, h.service.Delete(ctx, actor, input)
	})
}

// Expression 确认当前节点的表达 AI 生成结果。
func (h *Handler) Expression(c *gin.Context) { common.Mutation(c, h.auth, h.service.UpdateExpression) }

// ClearExpression 直接清空作者自己发布的表达。
func (h *Handler) ClearExpression(c *gin.Context) {
	common.Mutation(c, h.auth, h.service.ClearExpression)
}
