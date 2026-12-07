// Package stance 适配表达下方任意人轻表态接口。
package stance

import (
	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/stance"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
)

// Handler 持有表态与身份服务。
type Handler struct {
	service *app.Service
	auth    *identity.Service
}

// New 创建表态 HTTP 适配器。
func New(service *app.Service, auth *identity.Service) *Handler {
	return &Handler{service: service, auth: auth}
}

// List 读取指定节点表达下的全部表态与计数。
func (h *Handler) List(c *gin.Context) {
	nodeID, err := common.Query(c, "nodeUuid")
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.List(c.Request.Context(), nodeID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// Set 发表或修改当前登录用户对指定表达的态度与说明。
func (h *Handler) Set(c *gin.Context) {
	common.Mutation(c, h.auth, h.service.Set)
}

// Delete 撤回当前登录用户对指定表达的表态。
func (h *Handler) Delete(c *gin.Context) {
	common.Mutation(c, h.auth, h.service.Delete)
}
