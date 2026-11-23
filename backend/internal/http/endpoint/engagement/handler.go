// Package engagement 适配表达互动统计。
package engagement

import (
	"strings"

	"github.com/gin-gonic/gin"
	app "github.com/singaurora/exec-graph/backend/internal/application/engagement"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
)

// Handler 持有互动统计服务。
type Handler struct{ service *app.Service }

// New 创建互动统计适配器。
func New(service *app.Service) *Handler { return &Handler{service} }

// List 批量读取表达来源节点的点赞和评论数。
func (h *Handler) List(c *gin.Context) {
	raw := strings.Split(c.Query("expressionNodeUuids"), ",")
	out, err := h.service.List(c.Request.Context(), raw)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}
