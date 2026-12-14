// Package catalogue 适配目录读取用例。
package catalogue

import (
	"context"
	"strconv"

	"github.com/gin-gonic/gin"
	app "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
	auth "github.com/singaurora/exec-graph/backend/internal/http/endpoint/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

// Handler 持有读取及身份用例。
type Handler struct {
	service  *app.Service
	identity *identity.Service
	ready    func(context.Context) error
}

// New 注入读取和依赖探测能力。
func New(service *app.Service, identity *identity.Service, ready func(context.Context) error) *Handler {
	return &Handler{service, identity, ready}
}

// ProfileStats 返回当前账号侧栏统计。
func (h *Handler) ProfileStats(c *gin.Context) {
	uuid, err := common.Query(c, "userUuid")
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.ProfileStats(c.Request.Context(), uuid)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// GraphsPage 返回图目录的一页。
func (h *Handler) GraphsPage(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	userID := ""
	if session, err := h.identity.Session(c.Request.Context(), auth.Token(c)); err == nil {
		userID = session.User.ID
	}
	out, err := h.service.GraphsPage(c.Request.Context(), page, size, c.DefaultQuery("filter", "all"), c.Query("keyword"), c.DefaultQuery("sort", "participants"), userID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// Graph 返回单图资料。
func (h *Handler) Graph(c *gin.Context) {
	uuid, err := common.Query(c, "graphUuid")
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.Graph(c.Request.Context(), uuid)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// Ready 只有真实依赖可用时才返回就绪。
func (h *Handler) Ready(c *gin.Context) {
	if err := h.ready(c.Request.Context()); err != nil {
		common.Fail(c, fault.New(fault.Unavailable, "服务依赖暂不可用"))
		return
	}
	common.Reply(c, struct {
		Ready bool `json:"ready"`
	}{true})
}

// ProfileInfo 读取单个用户资料。
func (h *Handler) ProfileInfo(c *gin.Context) {
	uuid, err := common.Query(c, "userUuid")
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.ProfileInfo(c.Request.Context(), uuid)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// ProfileCitationNetwork 读取单个用户与其他作者之间的引用互动网络。
func (h *Handler) ProfileCitationNetwork(c *gin.Context) {
	uuid, err := common.Query(c, "userUuid")
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.ProfileCitationNetwork(c.Request.Context(), uuid)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// FollowingSourceList 读取关注关系。
func (h *Handler) FollowingSourceList(c *gin.Context) {
	session, err := h.identity.Session(c.Request.Context(), auth.Token(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.Following(c.Request.Context(), session.User.ID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// FeedUserList 读取发现页用户列表，支持昵称/简介关键词筛选及被引用数/最近活跃排序。
func (h *Handler) FeedUserList(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	out, err := h.service.FeedUserPage(c.Request.Context(), c.Query("keyword"), c.DefaultQuery("sort", "citations"), page, size)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// FeedUserGraph 读取发现页全站用户引用星图（按被他人引用次数排序并聚合跨图互引连线）。
func (h *Handler) FeedUserGraph(c *gin.Context) {
	limit, _ := strconv.Atoi(c.DefaultQuery("limit", "30"))
	out, err := h.service.FeedUserGraph(c.Request.Context(), limit)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// ProfileGraphList 读取用户图列表。
func (h *Handler) ProfileGraphList(c *gin.Context) {
	uuid := c.Query("userUuid")
	if uuid == "" {
		common.Fail(c, fault.New(fault.Invalid, "查询参数不合法"))
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	out, err := h.service.ProfileGraphPage(c.Request.Context(), uuid, c.Query("keyword"), c.Query("sort"), page, size)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// FollowingGraphList 读取关注图列表。
func (h *Handler) FollowingGraphList(c *gin.Context) { h.followingResource(c, "graph") }

// FollowingUserList 读取关注用户列表。
func (h *Handler) FollowingUserList(c *gin.Context) { h.followingResource(c, "user") }

func (h *Handler) followingResource(c *gin.Context, resource string) {
	session, err := h.identity.Session(c.Request.Context(), auth.Token(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	switch resource {
	case "graph":
		out, err := h.service.FollowingGraphPage(c.Request.Context(), session.User.ID, page, size)
		if err != nil {
			common.Fail(c, err)
			return
		}
		common.Reply(c, out)
	case "user":
		out, err := h.service.FollowingUserPage(c.Request.Context(), session.User.ID, page, size)
		if err != nil {
			common.Fail(c, err)
			return
		}
		common.Reply(c, out)
	}
}
