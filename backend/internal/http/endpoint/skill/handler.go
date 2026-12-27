// Package skill 提供个人 Skill 清单的 HTTP 适配端点。
package skill

import (
	"context"

	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/skill"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
)

// Handler 封装个人 Skill 服务与认证服务。
type Handler struct {
	service *app.Service
	auth    *identity.Service
}

// New 创建个人 Skill 端点处理器。
func New(service *app.Service, auth *identity.Service) *Handler {
	return &Handler{service: service, auth: auth}
}

// ProfileList 返回指定用户主页的公开个人 Skill 清单。
func (h *Handler) ProfileList(c *gin.Context) {
	userUUID, err := common.Query(c, "userUuid")
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.ListByUser(c.Request.Context(), userUUID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// GetInfo 返回单条个人 Skill 的完整内容详情。
func (h *Handler) GetInfo(c *gin.Context) {
	skillUUID, err := common.Query(c, "skillUuid")
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.GetInfo(c.Request.Context(), skillUUID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// Upsert 创建或更新当前登录用户的个人 Skill。
func (h *Handler) Upsert(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, in app.UpsertInput) (app.SkillView, error) {
		return h.service.Upsert(ctx, actor.UserID, in)
	})
}

// Delete 软删除当前登录用户的一条个人 Skill。
func (h *Handler) Delete(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, in app.DeleteInput) (app.DeleteResult, error) {
		if err := h.service.Delete(ctx, actor.UserID, in); err != nil {
			return app.DeleteResult{}, err
		}
		return app.DeleteResult{Deleted: true}, nil
	})
}
