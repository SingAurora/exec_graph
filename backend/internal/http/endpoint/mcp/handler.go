// Package mcp 提供标准 Streamable HTTP MCP 协议端点、图片直传端点与个人访问令牌管理端点。
package mcp

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	appcatalogue "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	appexpression "github.com/singaurora/exec-graph/backend/internal/application/expression"
	appgraph "github.com/singaurora/exec-graph/backend/internal/application/graph"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	appmcp "github.com/singaurora/exec-graph/backend/internal/application/mcp"
	appmedia "github.com/singaurora/exec-graph/backend/internal/application/media"
	apppersonalaction "github.com/singaurora/exec-graph/backend/internal/application/personalaction"
	appproblem "github.com/singaurora/exec-graph/backend/internal/application/problem"
	"github.com/singaurora/exec-graph/backend/internal/http/endpoint/common"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

const (
	mcpServerName      = "exec-graph"
	mcpServerVersion   = "1.0.0"
	mcpProtocolVersion = "2025-03-26"
	uploadTicketHeader = "X-MCP-Upload-Ticket"
)

// Handler 聚合 MCP 协议处理、图片直传、待发布草稿预览发布与网页端个人访问令牌管理。
type Handler struct {
	tokens      *appmcp.TokenService
	drafts      *appmcp.DraftService
	auth        *identity.Service
	catalogue   *appcatalogue.Service
	graphs      *appgraph.Service
	actions     *apppersonalaction.Service
	expressions *appexpression.Service
	problems    *appproblem.Service
	media       *appmedia.Service
}

// New 组装 MCP HTTP 适配器。
func New(
	tokens *appmcp.TokenService,
	drafts *appmcp.DraftService,
	auth *identity.Service,
	catalogue *appcatalogue.Service,
	graphs *appgraph.Service,
	actions *apppersonalaction.Service,
	expressions *appexpression.Service,
	problems *appproblem.Service,
	media *appmedia.Service,
) *Handler {
	return &Handler{
		tokens:      tokens,
		drafts:      drafts,
		auth:        auth,
		catalogue:   catalogue,
		graphs:      graphs,
		actions:     actions,
		expressions: expressions,
		problems:    problems,
		media:       media,
	}
}

// ListTokens 读取当前登录用户已签发的有效 MCP 个人访问令牌列表。
func (h *Handler) ListTokens(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	actor, err := h.auth.Authorize(ctx, common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	items, err := h.tokens.List(ctx, actor)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, gin.H{"items": items})
}

// CreateToken 为当前登录用户签发一枚新的 MCP 个人访问令牌（明文仅返回一次）。
func (h *Handler) CreateToken(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	actor, err := h.auth.Authorize(ctx, common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	var input appmcp.CreateTokenInput
	if err := common.Bind(c, &input); err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.tokens.Create(ctx, actor, input)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// RevokeToken 吊销当前登录用户的一枚 MCP 令牌。
func (h *Handler) RevokeToken(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	actor, err := h.auth.Authorize(ctx, common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	var input appmcp.RevokeTokenInput
	if err := common.Bind(c, &input); err != nil {
		common.Fail(c, err)
		return
	}
	if err := h.tokens.Revoke(ctx, actor, input); err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, gin.H{"revoked": true})
}

// ListDrafts 读取当前登录用户所有等待网页端确认发布的 MCP 草稿。
func (h *Handler) ListDrafts(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	actor, err := h.auth.Authorize(ctx, common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	items, err := h.drafts.ListDrafts(ctx, actor)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, gin.H{"items": items})
}

// GetDraft 读取单条待发布 MCP 草稿的水合只读预览详情。
func (h *Handler) GetDraft(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	actor, err := h.auth.Authorize(ctx, common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	draftUUID, err := common.Query(c, "draftUuid")
	if err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.drafts.GetDraft(ctx, actor, draftUUID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// PublishDraft 由用户在网页只读预览后确认发布 MCP 草稿。
func (h *Handler) PublishDraft(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	actor, err := h.auth.Authorize(ctx, common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	var input struct {
		DraftUUID string `json:"draftUuid"`
	}
	if err := common.Bind(c, &input); err != nil {
		common.Fail(c, err)
		return
	}
	out, err := h.drafts.PublishDraft(ctx, actor, input.DraftUUID)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

// DeleteDraft 放弃一条待发布 MCP 草稿。
func (h *Handler) DeleteDraft(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	actor, err := h.auth.Authorize(ctx, common.SessionToken(c))
	if err != nil {
		common.Fail(c, err)
		return
	}
	var input struct {
		DraftUUID string `json:"draftUuid"`
	}
	if err := common.Bind(c, &input); err != nil {
		common.Fail(c, err)
		return
	}
	if err := h.drafts.DeleteDraft(ctx, actor, input.DraftUUID); err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, gin.H{"deleted": true})
}

// UploadImage 供外部 MCP 客户端两步直传本地图片（支持短效 X-MCP-Upload-Ticket 或直接 Bearer PAT）。
func (h *Handler) UploadImage(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	actor, err := h.authenticateUpload(ctx, c)
	if err != nil {
		common.Fail(c, err)
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, constants.MaxImageBytes+constants.MultipartOverhead)
	if err := c.Request.ParseMultipartForm(constants.MaxImageBytes + constants.MultipartOverhead); err != nil {
		if c.Request.MultipartForm != nil {
			_ = c.Request.MultipartForm.RemoveAll()
		}
		common.Fail(c, fault.New(fault.Invalid, "请使用 multipart/form-data 上传不超过 8 MB 的图片"))
		return
	}
	form := c.Request.MultipartForm
	defer form.RemoveAll()
	files := form.File["file"]
	if len(files) != 1 {
		common.Fail(c, fault.New(fault.Invalid, "请只提交一个 file 图片文件"))
		return
	}
	file, err := files[0].Open()
	if err != nil {
		common.Fail(c, fault.New(fault.Invalid, "无法读取上传文件"))
		return
	}
	defer file.Close()
	body, err := io.ReadAll(io.LimitReader(file, constants.MaxImageBytes+1))
	if err != nil {
		common.Fail(c, fault.New(fault.Invalid, "无法读取上传文件"))
		return
	}
	out, err := h.media.Upload(ctx, actor, body)
	if err != nil {
		common.Fail(c, err)
		return
	}
	common.Reply(c, out)
}

func (h *Handler) authenticateUpload(ctx context.Context, c *gin.Context) (identity.Actor, error) {
	if ticket := strings.TrimSpace(c.GetHeader(uploadTicketHeader)); ticket != "" {
		return h.tokens.VerifyUploadTicket(ticket)
	}
	if bearer := extractBearerToken(c.GetHeader("Authorization")); bearer != "" {
		return h.tokens.Authenticate(ctx, bearer)
	}
	return identity.Actor{}, fault.New(fault.Unauthenticated, "缺少图片上传凭证或 MCP 访问令牌")
}

type jsonRPCRequest struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      json.RawMessage `json:"id,omitempty"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

type jsonRPCResponse struct {
	JSONRPC string        `json:"jsonrpc"`
	ID      any           `json:"id,omitempty"`
	Result  any           `json:"result,omitempty"`
	Error   *jsonRPCError `json:"error,omitempty"`
}

type jsonRPCError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

// ServeMCP 实现标准 Streamable HTTP MCP 协议入口（JSON-RPC 2.0）。
func (h *Handler) ServeMCP(c *gin.Context) {
	setMCPHeaders(c)
	if c.Request.Method == http.MethodOptions {
		c.Status(http.StatusNoContent)
		return
	}
	if c.Request.Method == http.MethodDelete {
		c.Status(http.StatusNoContent)
		return
	}
	if c.Request.Method == http.MethodGet {
		c.JSON(http.StatusOK, gin.H{
			"name":            mcpServerName,
			"version":         mcpServerVersion,
			"protocolVersion": mcpProtocolVersion,
			"transport":       "streamable-http",
			"status":          "ready",
		})
		return
	}
	if c.Request.Method != http.MethodPost {
		c.Status(http.StatusMethodNotAllowed)
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()

	bearer := extractBearerToken(c.GetHeader("Authorization"))
	if bearer == "" {
		bearer = strings.TrimSpace(c.Query("token"))
	}
	actor, err := h.tokens.Authenticate(ctx, bearer)
	if err != nil {
		c.Header("WWW-Authenticate", `Bearer realm="exec-graph-mcp"`)
		c.JSON(http.StatusUnauthorized, jsonRPCResponse{
			JSONRPC: "2.0",
			Error:   &jsonRPCError{Code: -32001, Message: err.Error()},
		})
		return
	}

	body, err := io.ReadAll(io.LimitReader(c.Request.Body, constants.MaxJSONBytes+1))
	if err != nil || int64(len(body)) > constants.MaxJSONBytes {
		c.JSON(http.StatusBadRequest, jsonRPCResponse{
			JSONRPC: "2.0",
			Error:   &jsonRPCError{Code: -32700, Message: "请求体过大或无法读取"},
		})
		return
	}
	var req jsonRPCRequest
	if err := json.Unmarshal(body, &req); err != nil {
		c.JSON(http.StatusBadRequest, jsonRPCResponse{
			JSONRPC: "2.0",
			Error:   &jsonRPCError{Code: -32700, Message: "JSON-RPC 解析失败"},
		})
		return
	}

	// JSON-RPC Notification（无 id）直接返回 202 Accepted。
	if len(req.ID) == 0 || string(req.ID) == "null" {
		if req.Method == "notifications/initialized" || strings.HasPrefix(req.Method, "notifications/") {
			c.Status(http.StatusAccepted)
			return
		}
	}

	var idVal any
	if len(req.ID) > 0 {
		_ = json.Unmarshal(req.ID, &idVal)
	}

	baseURL := resolveRequestBaseURL(c)
	resp := h.handleRPCMethod(ctx, actor, baseURL, idVal, req.Method, req.Params)
	c.JSON(http.StatusOK, resp)
}

func (h *Handler) handleRPCMethod(ctx context.Context, actor identity.Actor, baseURL string, idVal any, method string, params json.RawMessage) jsonRPCResponse {
	switch method {
	case "initialize":
		proto := mcpProtocolVersion
		var initParams struct {
			ProtocolVersion string `json:"protocolVersion"`
		}
		if len(params) > 0 && json.Unmarshal(params, &initParams) == nil && strings.TrimSpace(initParams.ProtocolVersion) != "" {
			proto = strings.TrimSpace(initParams.ProtocolVersion)
		}
		return jsonRPCResponse{
			JSONRPC: "2.0",
			ID:      idVal,
			Result: map[string]any{
				"protocolVersion": proto,
				"capabilities": map[string]any{
					"tools": map[string]any{
						"listChanged": false,
					},
				},
				"serverInfo": map[string]any{
					"name":    mcpServerName,
					"version": mcpServerVersion,
				},
				"instructions": mcpServerInstructions,
			},
		}
	case "ping":
		return jsonRPCResponse{JSONRPC: "2.0", ID: idVal, Result: map[string]any{}}
	case "tools/list":
		return jsonRPCResponse{
			JSONRPC: "2.0",
			ID:      idVal,
			Result: map[string]any{
				"tools": mcpToolDefinitions(),
			},
		}
	case "tools/call":
		var callParams struct {
			Name      string          `json:"name"`
			Arguments json.RawMessage `json:"arguments"`
		}
		if err := json.Unmarshal(params, &callParams); err != nil || strings.TrimSpace(callParams.Name) == "" {
			return jsonRPCResponse{
				JSONRPC: "2.0",
				ID:      idVal,
				Error:   &jsonRPCError{Code: -32602, Message: "tools/call 参数无效"},
			}
		}
		res, isErr := h.dispatchTool(ctx, actor, baseURL, strings.TrimSpace(callParams.Name), callParams.Arguments)
		textBytes, _ := json.MarshalIndent(res, "", "  ")
		return jsonRPCResponse{
			JSONRPC: "2.0",
			ID:      idVal,
			Result: map[string]any{
				"content": []map[string]any{
					{"type": "text", "text": string(textBytes)},
				},
				"isError": isErr,
			},
		}
	default:
		return jsonRPCResponse{
			JSONRPC: "2.0",
			ID:      idVal,
			Error:   &jsonRPCError{Code: -32601, Message: "不支持的 MCP 方法: " + method},
		}
	}
}

func setMCPHeaders(c *gin.Context) {
	if origin := strings.TrimSpace(c.GetHeader("Origin")); origin != "" {
		c.Header("Access-Control-Allow-Origin", origin)
		c.Header("Vary", "Origin")
	} else {
		c.Header("Access-Control-Allow-Origin", "*")
	}
	c.Header("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, "+uploadTicketHeader)
	c.Header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
	c.Header("Cache-Control", "no-store")
}

func extractBearerToken(header string) string {
	trimmed := strings.TrimSpace(header)
	if len(trimmed) < 7 || !strings.EqualFold(trimmed[:7], "Bearer ") {
		return ""
	}
	return strings.TrimSpace(trimmed[7:])
}

func resolveRequestBaseURL(c *gin.Context) string {
	scheme := "http"
	if proto := strings.TrimSpace(c.GetHeader("X-Forwarded-Proto")); proto != "" {
		scheme = strings.Split(proto, ",")[0]
	} else if c.Request.TLS != nil {
		scheme = "https"
	}
	host := strings.TrimSpace(c.GetHeader("X-Forwarded-Host"))
	if host == "" {
		host = c.Request.Host
	}
	if host == "" {
		return ""
	}
	return scheme + "://" + host
}
