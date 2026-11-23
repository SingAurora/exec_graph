// Package like 适配表达点赞。
package like

import (
	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/like"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
)

// Handler 持有点赞和身份服务。
type Handler struct {
	service *app.Service
	auth    *identity.Service
}

// New 创建点赞适配器。
func New(service *app.Service, auth *identity.Service) *Handler { return &Handler{service, auth} }

// Get 返回点赞总数和当前用户状态。
func (h *Handler) Get(c *gin.Context) {
	actorID := ""
	if actor, err := h.auth.Authorize(c.Request.Context(), common.SessionToken(c)); err == nil {
		actorID = actor.UserID
	}
	out, err := h.service.Get(c.Request.Context(), actorID, c.Query("expressionNodeUuid"))
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// Set 设置或取消点赞。
func (h *Handler) Set(c *gin.Context) { common.Mutation(c, h.auth, h.service.Set) }
