// Package problem 适配行动图下问题发起、列表查询和回答 AI 评审接口。
package problem

import (
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/problem"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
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

// List 分页返回行动图下的问题列表，支持可选关键词过滤和排序。
func (h *Handler) List(c *gin.Context) {
	graphID, keyword, sort, page, size, err := pagedSearchQuery(c, "graphUuid", constants.ProblemPageSize)
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.List(c.Request.Context(), graphID, keyword, sort, page, size)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// ProfileList 分页返回指定用户发起的问题列表，支持可选关键词过滤和排序。
func (h *Handler) ProfileList(c *gin.Context) {
	userID, keyword, sort, page, size, err := pagedSearchQuery(c, "userUuid", constants.ProblemPageSize)
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.ListByAuthor(c.Request.Context(), userID, keyword, sort, page, size)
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

// FollowedList 返回当前账号关注的话题及未读进展。
func (h *Handler) FollowedList(c *gin.Context) {
	actor, err := h.auth.Authorize(c.Request.Context(), common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	page, _ := strconv.Atoi(c.Query("page"))
	size, _ := strconv.Atoi(c.Query("pageSize"))
	out, err := h.service.ListFollowed(c.Request.Context(), actor, page, size)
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
	problemID, page, size, err := pagedQuery(c, "problemUuid", constants.ProblemAnswerPageSize)
	if err != nil {
		common.Fail(c, err)
		return
	}
	viewerID := ""
	if token := common.SessionToken(c); token != "" && h.auth != nil {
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

func pagedQuery(c *gin.Context, requiredKey string, defaultSize int) (string, int, int, error) {
	required, _, _, page, size, err := parsePagedQuery(c, requiredKey, false, defaultSize)
	return required, page, size, err
}

func pagedSearchQuery(c *gin.Context, requiredKey string, defaultSize int) (string, string, string, int, int, error) {
	return parsePagedQuery(c, requiredKey, true, defaultSize)
}

func parsePagedQuery(c *gin.Context, requiredKey string, allowSearch bool, defaultSize int) (string, string, string, int, int, error) {
	values := c.Request.URL.Query()
	for key, list := range values {
		if len(list) != 1 {
			return "", "", "", 0, 0, fault.New(fault.Invalid, "查询参数不合法")
		}
		if key != requiredKey && key != "page" && key != "pageSize" && (!allowSearch || (key != "keyword" && key != "sort")) {
			return "", "", "", 0, 0, fault.New(fault.Invalid, "查询参数不合法")
		}
	}
	required := values.Get(requiredKey)
	if required == "" {
		return "", "", "", 0, 0, fault.New(fault.Invalid, "查询参数不合法")
	}
	page := 1
	if rawPage := values.Get("page"); rawPage != "" {
		parsed, err := strconv.Atoi(rawPage)
		if err != nil {
			return "", "", "", 0, 0, fault.New(fault.Invalid, "查询参数不合法")
		}
		page = parsed
	}
	size := defaultSize
	if rawSize := values.Get("pageSize"); rawSize != "" {
		parsed, err := strconv.Atoi(rawSize)
		if err != nil {
			return "", "", "", 0, 0, fault.New(fault.Invalid, "查询参数不合法")
		}
		size = parsed
	}
	return required, values.Get("keyword"), values.Get("sort"), page, size, nil
}

// Create 发起行动图下的问题。
func (h *Handler) Create(c *gin.Context) {
	common.Command(c, h.auth, h.service.Create)
}

// Update 允许问题发起人更新标题与演进规则。
func (h *Handler) Update(c *gin.Context) {
	common.Mutation(c, h.auth, h.service.Update)
}

// SubmitAnswer 提交本图内含表达节点执行 AI 规则与擂台对比评审。
func (h *Handler) SubmitAnswer(c *gin.Context) {
	common.CommandWithTimeout(c, h.auth, constants.AIRequestTimeout, h.service.SubmitAnswer)
}
