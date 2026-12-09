// Package problem 适配行动图下问题发起、列表查询和回答 AI 评审接口。
package problem

import (
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/problem"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
)

// Handler 持有问题服务与身份校验依赖。
type Handler struct {
	service *app.Service
	auth    *identity.Service
}

// New 创建问题 HTTP 适配器。
func New(service *app.Service, auth *identity.Service) *Handler {
	return &Handler{service: service, auth: auth}
}

// List 分页返回行动图下的问题列表。
func (h *Handler) List(c *gin.Context) {
	graphID, err := common.Query(c, "graphUuid")
	if err != nil {
		common.Fail(c, err)
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("pageSize", strconv.Itoa(constants.ProblemPageSize)))
	out, err := h.service.List(c.Request.Context(), graphID, page, size)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// FeedList 分页返回发现页跨图问题列表。
func (h *Handler) FeedList(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("pageSize", strconv.Itoa(constants.ProblemPageSize)))
	keyword := c.Query("keyword")
	sort := c.DefaultQuery("sort", app.FeedSortRecent)
	out, err := h.service.ListFeed(c.Request.Context(), keyword, sort, page, size)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// Get 返回问题完整说明、演进规则和置顶最佳回答详情。
func (h *Handler) Get(c *gin.Context) {
	problemID, err := common.Query(c, "problemUuid")
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.Get(c.Request.Context(), problemID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// ListAnswers 分页返回问题下的有效回答演进列表；已登录用户同时获取最近未通过提示。
func (h *Handler) ListAnswers(c *gin.Context) {
	problemID, err := common.Query(c, "problemUuid")
	if err != nil {
		common.Fail(c, err)
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("pageSize", strconv.Itoa(constants.ProblemAnswerPageSize)))
	viewerID := ""
	if token := common.SessionToken(c); token != "" {
		if session, err := h.auth.Session(c.Request.Context(), token); err == nil {
			viewerID = session.User.ID
		}
	}
	out, err := h.service.ListAnswers(c.Request.Context(), problemID, viewerID, page, size)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// Create 发起行动图下的问题。
func (h *Handler) Create(c *gin.Context) {
	common.Command(c, h.auth, h.service.Create)
}

// Update 允许问题发起人更新标题、背景与演进规则。
func (h *Handler) Update(c *gin.Context) {
	common.Mutation(c, h.auth, h.service.Update)
}

// SubmitAnswer 提交本图内含表达节点执行 AI 规则与擂台对比评审。
func (h *Handler) SubmitAnswer(c *gin.Context) {
	common.CommandWithTimeout(c, h.auth, constants.AIRequestTimeout, h.service.SubmitAnswer)
}
