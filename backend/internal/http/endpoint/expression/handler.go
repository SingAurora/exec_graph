// Package expression 提供论文式表达、三前提 AI 推理与引文图谱的 HTTP 适配层。
package expression

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	app "github.com/singaurora/exec-graph/backend/internal/application/expression"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

// Handler 持有表达应用服务与身份验证服务。
type Handler struct {
	service *app.Service
	auth    *identity.Service
}

// New 创建表达 HTTP 处理器。
func New(service *app.Service, auth *identity.Service) *Handler {
	return &Handler{service: service, auth: auth}
}

// Generate 基于图规范、个人行动依据、引用观点与对话输入，调用平台固定 AI 推理生成候选表达；
// 当请求头携带 Accept: text/event-stream 时以 SSE 实时推送只读工具检索进度与最终结果。
func (h *Handler) Generate(c *gin.Context) {
	if strings.Contains(strings.ToLower(c.GetHeader("Accept")), "text/event-stream") {
		h.generateSSE(c)
		return
	}
	common.CommandWithTimeout(c, h.auth, constants.AITimeout+constants.HTTPRequestTimeout, func(ctx context.Context, actor identity.Actor, idempKey string, input app.GenerateInput) (app.GenerateResult, error) {
		if strings.TrimSpace(input.RequestKey) == "" && strings.TrimSpace(idempKey) != "" {
			input.RequestKey = strings.TrimSpace(idempKey)
		}
		return h.service.Generate(ctx, actor.UserID, input)
	})
}

func (h *Handler) generateSSE(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.AITimeout+constants.HTTPRequestTimeout)
	defer cancel()
	actor, err := h.auth.Authorize(ctx, common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	var input app.GenerateInput
	if err := common.Bind(c, &input); err != nil {
		common.Fail(c, err)
		return
	}
	if strings.TrimSpace(input.RequestKey) == "" {
		if idempKey := strings.TrimSpace(c.GetHeader("Idempotency-Key")); idempKey != "" {
			input.RequestKey = idempKey
		}
	}

	flusher, _ := c.Writer.(http.Flusher)
	header := c.Writer.Header()
	header.Set("Content-Type", "text/event-stream; charset=utf-8")
	header.Set("Cache-Control", "no-cache")
	header.Set("Connection", "keep-alive")
	header.Set("X-Accel-Buffering", "no")
	c.Status(http.StatusOK)

	writeEvent := func(ev app.StreamEvent) {
		payload, merr := json.Marshal(ev)
		if merr != nil {
			return
		}
		_, _ = fmt.Fprintf(c.Writer, "event: %s\ndata: %s\n\n", ev.Type, payload)
		if flusher != nil {
			flusher.Flush()
		}
	}

	out, err := h.service.GenerateStream(ctx, actor.UserID, input, writeEvent)
	if err != nil {
		msg := "平台 AI 推理失败，请稍后重试"
		var appErr *fault.Error
		if errors.As(err, &appErr) && strings.TrimSpace(appErr.Message) != "" {
			msg = appErr.Message
		}
		writeEvent(app.StreamEvent{Type: "error", Error: msg})
		return
	}
	writeEvent(app.StreamEvent{Type: "result", Result: &out})
}

// Create 确认一轮成功的 AI 推理结果并正式发布新表达。
func (h *Handler) Create(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, input app.CreateInput) (app.ExpressionView, error) {
		return h.service.Create(ctx, actor.UserID, input)
	})
}

// Update 确认继续对话的新一轮 AI 生成结果并更新已有表达。
func (h *Handler) Update(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, input app.UpdateInput) (app.ExpressionView, error) {
		return h.service.Update(ctx, actor.UserID, input)
	})
}

// Delete 删除作者本人的表达。
func (h *Handler) Delete(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, input app.DeleteInput) (app.DeleteResult, error) {
		if err := h.service.Delete(ctx, actor.UserID, input); err != nil {
			return app.DeleteResult{}, err
		}
		return app.DeleteResult{Deleted: true}, nil
	})
}

func (h *Handler) optionalViewerUUID(c *gin.Context) string {
	token := common.SessionToken(c)
	if token == "" || h.auth == nil {
		return ""
	}
	actor, err := h.auth.Authorize(c.Request.Context(), token)
	if err != nil {
		return ""
	}
	return actor.UserID
}

// GetInfo 读取单篇表达详情（最终文本 + 可展开的依据行动、引用、被引用、AI 推理对话与当前用户私有标签）。
func (h *Handler) GetInfo(c *gin.Context) {
	exprUUID := strings.TrimSpace(c.Query("expressionUuid"))
	viewerUUID := h.optionalViewerUUID(c)
	out, err := h.service.GetInfo(c.Request.Context(), viewerUUID, exprUUID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// List 分页读取指定图（或 graphUuid 省略时全站未删除引文图）下的表达列表，支持关键词与本人私有标签精确/前缀筛选。
func (h *Handler) List(c *gin.Context) {
	graphUUID := strings.TrimSpace(c.Query("graphUuid"))
	keyword := c.Query("keyword")
	tag := c.Query("tag")
	tagPrefix := c.Query("tagPrefix")
	onlyTagged := strings.EqualFold(strings.TrimSpace(c.Query("onlyTagged")), "true")
	sort := c.Query("sort")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	viewerUUID := h.optionalViewerUUID(c)
	out, err := h.service.ListByGraph(c.Request.Context(), viewerUUID, graphUUID, keyword, tag, tagPrefix, onlyTagged, sort, page, pageSize)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// SetTags 设置当前登录用户对某篇观点的个人私有标签集合。
func (h *Handler) SetTags(c *gin.Context) {
	common.Mutation(c, h.auth, func(ctx context.Context, actor identity.Actor, input app.SetTagsInput) (app.ExpressionTagsView, error) {
		return h.service.SetTags(ctx, actor.UserID, input)
	})
}

// ListUserTags 读取当前登录用户在指定引文图（或全局）使用过的私有标签及常用建议。
func (h *Handler) ListUserTags(c *gin.Context) {
	actor, err := h.auth.Authorize(c.Request.Context(), common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	graphUUID := strings.TrimSpace(c.Query("graphUuid"))
	out, err := h.service.ListUserTags(c.Request.Context(), actor.UserID, graphUUID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// ProfileList 分页读取指定作者的表达列表。
func (h *Handler) ProfileList(c *gin.Context) {
	userUUID := strings.TrimSpace(c.Query("userUuid"))
	keyword := c.Query("keyword")
	sort := c.Query("sort")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	viewerUUID := h.optionalViewerUUID(c)
	out, err := h.service.ListByAuthor(c.Request.Context(), viewerUUID, userUUID, keyword, sort, page, pageSize)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// FeedList 分页读取发现页跨图表达流，支持关键词与本人私有标签精确/前缀筛选。
func (h *Handler) FeedList(c *gin.Context) {
	keyword := c.Query("keyword")
	tag := c.Query("tag")
	tagPrefix := c.Query("tagPrefix")
	onlyTagged := strings.EqualFold(strings.TrimSpace(c.Query("onlyTagged")), "true")
	sort := c.Query("sort")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	viewerUUID := h.optionalViewerUUID(c)
	out, err := h.service.ListFeed(c.Request.Context(), viewerUUID, keyword, tag, tagPrefix, onlyTagged, sort, page, pageSize)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// HighlightList 读取用户主页置顶精选表达列表。
func (h *Handler) HighlightList(c *gin.Context) {
	userUUID := strings.TrimSpace(c.Query("userUuid"))
	out, err := h.service.ListHighlights(c.Request.Context(), userUUID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// FollowingList 分页读取当前用户关注的人与关注图下最新表达。
func (h *Handler) FollowingList(c *gin.Context) {
	actor, err := h.auth.Authorize(c.Request.Context(), common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	out, err := h.service.ListFollowingExpressions(c.Request.Context(), actor.UserID, page, pageSize)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// FollowingCitationList 分页读取他人引用当前用户表达的记录。
func (h *Handler) FollowingCitationList(c *gin.Context) {
	actor, err := h.auth.Authorize(c.Request.Context(), common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
	out, err := h.service.ListFollowingCitations(c.Request.Context(), actor.UserID, page, pageSize)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// GraphNetwork 读取某张图的完整引文关系网络，供「探索」画布展示。
func (h *Handler) GraphNetwork(c *gin.Context) {
	graphUUID := strings.TrimSpace(c.Query("graphUuid"))
	out, err := h.service.GraphNetwork(c.Request.Context(), graphUUID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// DraftInfo 按草稿 UUID 指针批量还原写观点工作台所需的实时对话、生成草稿与有效关联。
func (h *Handler) DraftInfo(c *gin.Context) {
	actor, err := h.auth.Authorize(c.Request.Context(), common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.service.ResolveDraft(c.Request.Context(), actor.UserID, app.DraftResolveInput{
		GraphUUID:        strings.TrimSpace(c.Query("graphUuid")),
		ConversationUUID: strings.TrimSpace(c.Query("conversationUuid")),
		GenerationUUID:   strings.TrimSpace(c.Query("generationUuid")),
		ProblemUUID:      strings.TrimSpace(c.Query("problemUuid")),
		ActionUUIDs:      c.QueryArray("actionUuid"),
		CitationUUIDs:    c.QueryArray("citationUuid"),
	})
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}
