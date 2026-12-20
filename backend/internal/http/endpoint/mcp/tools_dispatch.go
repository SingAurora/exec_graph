package mcp

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	appexpression "github.com/singaurora/exec-graph/backend/internal/application/expression"
	appgraph "github.com/singaurora/exec-graph/backend/internal/application/graph"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	appmcp "github.com/singaurora/exec-graph/backend/internal/application/mcp"
	appproblem "github.com/singaurora/exec-graph/backend/internal/application/problem"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

func (h *Handler) dispatchTool(ctx context.Context, actor identity.Actor, baseURL, name string, rawArgs json.RawMessage) (any, bool) {
	if len(rawArgs) == 0 {
		rawArgs = json.RawMessage(`{}`)
	}
	switch name {
	case "list_graphs":
		var args struct {
			Keyword string `json:"keyword"`
			Filter  string `json:"filter"`
			Page    int    `json:"page"`
			Limit   int    `json:"limit"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if args.Page <= 0 {
			args.Page = 1
		}
		if args.Limit <= 0 || args.Limit > 40 {
			args.Limit = 20
		}
		if args.Filter == "mine" {
			out, err := h.catalogue.ProfileGraphPage(ctx, actor.UserID, args.Keyword, "latest", args.Page, args.Limit)
			return wrapResult(out, err)
		}
		out, err := h.catalogue.GraphsPage(ctx, args.Page, args.Limit, "", args.Keyword, "activity", actor.UserID)
		return wrapResult(out, err)

	case "get_graph_detail":
		var args struct {
			GraphUUID string `json:"graphUuid"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		graph, err := h.catalogue.Graph(ctx, args.GraphUUID)
		if err != nil {
			return errResult(err)
		}
		probs, _ := h.problems.List(ctx, args.GraphUUID, "", "answers", 1, 20)
		exprs, _ := h.expressions.ListByGraph(ctx, actor.UserID, args.GraphUUID, "", "", "", false, "citations", 1, 20)
		return map[string]any{
			"graph":       graph,
			"problems":    probs.Items,
			"expressions": exprs.Items,
		}, false

	case "create_graph":
		var args struct {
			Title               string `json:"title"`
			Description         string `json:"description"`
			DescriptionMarkdown *bool  `json:"descriptionMarkdown"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		descMD := true
		if args.DescriptionMarkdown != nil {
			descMD = *args.DescriptionMarkdown
		}
		out, err := h.graphs.Create(ctx, actor, id.New(), appgraph.CreateGraphInput{
			Title:               args.Title,
			Description:         args.Description,
			DescriptionMarkdown: descMD,
		})
		return wrapResult(out, err)

	case "list_problems":
		var args struct {
			GraphUUID string `json:"graphUuid"`
			Keyword   string `json:"keyword"`
			Sort      string `json:"sort"`
			Page      int    `json:"page"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if args.Page <= 0 {
			args.Page = 1
		}
		if strings.TrimSpace(args.GraphUUID) != "" {
			out, err := h.problems.List(ctx, args.GraphUUID, args.Keyword, args.Sort, args.Page, 20)
			return wrapResult(out, err)
		}
		out, err := h.problems.ListFeed(ctx, args.Keyword, args.Sort, args.Page, 20)
		return wrapResult(out, err)

	case "get_problem_detail":
		var args struct {
			ProblemUUID string `json:"problemUuid"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		prob, err := h.problems.Get(ctx, args.ProblemUUID)
		if err != nil {
			return errResult(err)
		}
		answers, _ := h.problems.ListAnswers(ctx, args.ProblemUUID, actor.UserID, 1, 20)
		return map[string]any{
			"problem": prob,
			"answers": answers.Items,
		}, false

	case "create_problem":
		var args struct {
			GraphUUID string `json:"graphUuid"`
			Title     string `json:"title"`
			RuleText  string `json:"ruleText"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		out, err := h.problems.Create(ctx, actor, id.New(), appproblem.CreateInput{
			GraphID:  args.GraphUUID,
			Title:    args.Title,
			RuleText: args.RuleText,
		})
		return wrapResult(out, err)

	case "update_problem":
		var args struct {
			ProblemUUID     string `json:"problemUuid"`
			ExpectedVersion uint32 `json:"expectedVersion"`
			Title           string `json:"title"`
			RuleText        string `json:"ruleText"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		out, err := h.problems.Update(ctx, actor, appproblem.UpdateInput{
			ProblemID:       args.ProblemUUID,
			ExpectedVersion: args.ExpectedVersion,
			Title:           args.Title,
			RuleText:        args.RuleText,
		})
		return wrapResult(out, err)

	case "list_my_actions":
		var args struct {
			Keyword string `json:"keyword"`
			Sort    string `json:"sort"`
			Page    int    `json:"page"`
			Limit   int    `json:"limit"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if args.Page <= 0 {
			args.Page = 1
		}
		if args.Limit <= 0 || args.Limit > 40 {
			args.Limit = 20
		}
		out, err := h.actions.ListByAuthor(ctx, actor.UserID, args.Keyword, args.Sort, args.Page, args.Limit)
		return wrapResult(out, err)

	case "get_action_detail":
		var args struct {
			ActionUUID string `json:"actionUuid"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		out, err := h.actions.GetInfo(ctx, args.ActionUUID)
		return wrapResult(out, err)

	case "create_image_upload":
		var args struct {
			Filename string `json:"filename"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		ticket, exp, err := h.tokens.IssueUploadTicket(actor)
		if err != nil {
			return errResult(err)
		}
		uploadURL := "/api/commands/mcp/upload"
		if baseURL != "" {
			uploadURL = baseURL + uploadURL
		}
		return map[string]any{
			"filename":        strings.TrimSpace(args.Filename),
			"uploadUrl":       uploadURL,
			"uploadMethod":    "POST",
			"uploadFormField": "file",
			"uploadHeaders": map[string]string{
				uploadTicketHeader: ticket,
			},
			"expiresAt": exp.Format(time.RFC3339),
			"usageHint": "请用 multipart/form-data（字段名为 file）向 uploadUrl 发送 POST 请求，响应 data.assetUuid 即可传给 save_action_draft 的 images 列表。",
		}, false

	case "save_action_draft":
		var args appmcp.SaveActionDraftInput
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		out, err := h.drafts.SaveActionDraft(ctx, actor, args)
		if err != nil {
			return errResult(err)
		}
		return map[string]any{
			"draft":       out,
			"previewHash": "#drafts?draftUuid=" + out.UUID,
			"nextStep":    "行动草稿已保存，请提醒用户打开网页端左侧「草稿」只读预览并点击确认发布；如需调整可直接携带 draftUuid 再次调用 save_action_draft 更新。",
		}, false

	case "save_expression_draft":
		var args appmcp.SaveExpressionDraftInput
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		out, err := h.drafts.SaveExpressionDraft(ctx, actor, args)
		if err != nil {
			return errResult(err)
		}
		return map[string]any{
			"draft":       out,
			"previewHash": "#drafts?draftUuid=" + out.UUID,
			"nextStep":    "观点草稿已保存，请提醒用户打开网页端左侧「草稿」只读预览并点击确认发布；如需调整可直接携带 draftUuid 再次调用 save_expression_draft 更新。",
		}, false

	case "list_mcp_drafts":
		out, err := h.drafts.ListDrafts(ctx, actor)
		if err != nil {
			return errResult(err)
		}
		return map[string]any{"items": out}, false

	case "get_mcp_draft":
		var args struct {
			DraftUUID string `json:"draftUuid"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		out, err := h.drafts.GetDraft(ctx, actor, args.DraftUUID)
		return wrapResult(out, err)

	case "delete_mcp_draft":
		var args struct {
			DraftUUID string `json:"draftUuid"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if err := h.drafts.DeleteDraft(ctx, actor, args.DraftUUID); err != nil {
			return errResult(err)
		}
		return map[string]any{"deleted": true}, false

	case "search_expressions":
		var args struct {
			GraphUUID  string `json:"graphUuid"`
			Keyword    string `json:"keyword"`
			Tag        string `json:"tag"`
			TagPrefix  string `json:"tagPrefix"`
			OnlyTagged bool   `json:"onlyTagged"`
			Sort       string `json:"sort"`
			Page       int    `json:"page"`
			Limit      int    `json:"limit"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if args.Page <= 0 {
			args.Page = 1
		}
		if args.Limit <= 0 || args.Limit > 40 {
			args.Limit = 20
		}
		out, err := h.expressions.ListByGraph(ctx, actor.UserID, args.GraphUUID, args.Keyword, args.Tag, args.TagPrefix, args.OnlyTagged, args.Sort, args.Page, args.Limit)
		return wrapResult(out, err)

	case "get_expression_detail":
		var args struct {
			ExpressionUUID string `json:"expressionUuid"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		out, err := h.expressions.GetInfo(ctx, actor.UserID, args.ExpressionUUID)
		return wrapResult(out, err)

	case "list_my_tags":
		var args struct {
			GraphUUID string `json:"graphUuid"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		out, err := h.expressions.ListUserTags(ctx, actor.UserID, args.GraphUUID)
		return wrapResult(out, err)

	case "set_expression_tags":
		var args appexpression.SetTagsInput
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		out, err := h.expressions.SetTags(ctx, actor.UserID, args)
		return wrapResult(out, err)

	case "search_users":
		var args struct {
			Keyword string `json:"keyword"`
			Sort    string `json:"sort"`
			Page    int    `json:"page"`
			Limit   int    `json:"limit"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if args.Page <= 0 {
			args.Page = 1
		}
		if args.Limit <= 0 || args.Limit > 40 {
			args.Limit = 20
		}
		out, err := h.catalogue.FeedUserPage(ctx, args.Keyword, args.Sort, args.Page, args.Limit)
		return wrapResult(out, err)

	case "get_user_profile":
		var args struct {
			UserUUID         string `json:"userUuid"`
			ActionsLimit     int    `json:"actionsLimit"`
			ExpressionsLimit int    `json:"expressionsLimit"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		if args.ActionsLimit <= 0 || args.ActionsLimit > 30 {
			args.ActionsLimit = 15
		}
		if args.ExpressionsLimit <= 0 || args.ExpressionsLimit > 30 {
			args.ExpressionsLimit = 15
		}
		profile, err := h.catalogue.ProfileInfo(ctx, args.UserUUID)
		if err != nil {
			return errResult(err)
		}
		stats, _ := h.catalogue.ProfileStats(ctx, args.UserUUID)
		actions, _ := h.actions.ListByAuthor(ctx, args.UserUUID, "", "latest", 1, args.ActionsLimit)
		expressions, _ := h.expressions.ListByAuthor(ctx, actor.UserID, args.UserUUID, "", "citations", 1, args.ExpressionsLimit)
		return map[string]any{
			"profile":     profile,
			"stats":       stats,
			"actions":     actions.Items,
			"expressions": expressions.Items,
		}, false

	case "list_following_feed":
		var args struct {
			Section string `json:"section"`
			Page    int    `json:"page"`
			Limit   int    `json:"limit"`
		}
		if err := json.Unmarshal(rawArgs, &args); err != nil {
			return errResult(err)
		}
		section := strings.TrimSpace(args.Section)
		if section == "" {
			section = "all"
		}
		if args.Page <= 0 {
			args.Page = 1
		}
		if args.Limit <= 0 || args.Limit > 30 {
			args.Limit = 15
		}
		result := map[string]any{"section": section}
		if section == "all" || section == "expressions" {
			exprs, err := h.expressions.ListFollowingExpressions(ctx, actor.UserID, args.Page, args.Limit)
			if err != nil {
				return errResult(err)
			}
			result["expressions"] = exprs
		}
		if section == "all" || section == "citations" {
			cits, err := h.expressions.ListFollowingCitations(ctx, actor.UserID, args.Page, args.Limit)
			if err != nil {
				return errResult(err)
			}
			result["citations"] = cits
		}
		if section == "all" || section == "problems" {
			probs, err := h.problems.ListFollowed(ctx, actor, args.Page, args.Limit)
			if err != nil {
				return errResult(err)
			}
			result["problems"] = probs
		}
		if h.notifications != nil {
			notif, err := h.notifications.List(ctx, actor, "all", 1, 20)
			if err == nil {
				result["unread"] = map[string]int64{
					"total":       notif.UnreadCount,
					"expressions": notif.UnreadExpressionCount,
					"citations":   notif.UnreadCitationCount,
				}
				result["recentNotifications"] = notif.Items
			}
		}
		return result, false

	default:
		return map[string]any{"error": fmt.Sprintf("未知 MCP 工具: %s", name)}, true
	}
}

func wrapResult(data any, err error) (any, bool) {
	if err != nil {
		return errResult(err)
	}
	return data, false
}

func errResult(err error) (any, bool) {
	return map[string]any{"error": err.Error()}, true
}
