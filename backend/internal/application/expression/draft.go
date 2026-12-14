package expression

import (
	"context"
	"strings"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
)

// ResolveDraft 按草稿中保存的 UUID 指针批量读取实时有效的问题、行动、引文、未发布对话与生成草稿；已删除或无权项自动忽略。
func (s *Service) ResolveDraft(ctx context.Context, userUUID string, input DraftResolveInput) (DraftResolvedView, error) {
	if !id.Valid(userUUID) {
		return DraftResolvedView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.GraphUUID) {
		return DraftResolvedView{}, fault.New(fault.Invalid, "图标识无效")
	}
	out := DraftResolvedView{
		Messages:  []MessageView{},
		Actions:   []EvidenceActionView{},
		Citations: []DraftCitationItemView{},
	}

	if convID := strings.TrimSpace(input.ConversationUUID); id.Valid(convID) {
		if msgs, err := s.repo.LoadConversationMessages(ctx, input.GraphUUID, userUUID, convID); err == nil {
			out.ConversationUUID = convID
			out.Messages = toMessageViews(msgs)
		}
	}

	if genID := strings.TrimSpace(input.GenerationUUID); id.Valid(genID) {
		if gen, err := s.repo.FindGeneration(ctx, genID); err == nil &&
			gen.RequestedByUUID == userUUID &&
			gen.GraphUUID == input.GraphUUID &&
			gen.Status == "succeeded" &&
			strings.TrimSpace(gen.GeneratedMarkdown) != "" {
			probID := ""
			if gen.ProblemUUID != nil {
				probID = strings.TrimSpace(*gen.ProblemUUID)
			}
			out.Generation = &DraftGenerationView{
				UUID:                 gen.UUID,
				Model:                gen.Model,
				Title:                gen.GeneratedTitle,
				Markdown:             gen.GeneratedMarkdown,
				ProblemUUID:          probID,
				ProblemRuleSatisfied: gen.ProblemRuleSatisfied,
				ProblemRuleFeedback:  gen.ProblemRuleFeedback,
				GraphPromptFeedback:  gen.GraphPromptFeedback,
			}
		}
	}

	if probID := strings.TrimSpace(input.ProblemUUID); id.Valid(probID) {
		if prob, err := s.repo.FindProblemByUUID(ctx, input.GraphUUID, probID); err == nil {
			out.Problem = &ProblemTagSummary{
				UUID:     prob.UUID,
				Kind:     prob.Kind,
				Title:    prob.Title,
				RuleText: prob.RuleText,
			}
		}
	}

	actionIDs := cleanValidUniqueIDs(input.ActionUUIDs, maxEvidenceActions)
	if len(actionIDs) > 0 {
		found, err := s.repo.FindActionsByUUIDs(ctx, userUUID, actionIDs)
		if err != nil {
			return DraftResolvedView{}, err
		}
		for _, a := range found {
			out.Actions = append(out.Actions, EvidenceActionView{
				UUID:      a.UUID,
				Title:     a.Title,
				Markdown:  a.Markdown,
				CreatedAt: timezone.InChina(a.CreatedAt).Format(time.RFC3339),
			})
		}
	}

	citationIDs := cleanValidUniqueIDs(input.CitationUUIDs, maxExpressionCites)
	if len(citationIDs) > 0 {
		found, err := s.repo.FindExpressionsByUUIDs(ctx, citationIDs)
		if err != nil {
			return DraftResolvedView{}, err
		}
		byID := make(map[string]CitationPremise, len(found))
		for _, item := range found {
			byID[item.UUID] = item
		}
		for _, uid := range citationIDs {
			item, ok := byID[uid]
			if !ok {
				continue
			}
			out.Citations = append(out.Citations, DraftCitationItemView{
				UUID:       item.UUID,
				GraphUUID:  item.GraphUUID,
				GraphTitle: item.GraphTitle,
				AuthorUUID: item.AuthorUUID,
				AuthorName: item.AuthorName,
				Title:      item.Title,
				Markdown:   item.Markdown,
			})
		}
	}

	return out, nil
}

func cleanValidUniqueIDs(raw []string, limit int) []string {
	if len(raw) == 0 {
		return nil
	}
	seen := make(map[string]struct{}, len(raw))
	out := make([]string, 0, len(raw))
	for _, item := range raw {
		v := strings.TrimSpace(item)
		if !id.Valid(v) {
			continue
		}
		if _, dup := seen[v]; dup {
			continue
		}
		seen[v] = struct{}{}
		out = append(out, v)
		if len(out) >= limit {
			break
		}
	}
	return out
}

func toMessageViews(items []StoredMessage) []MessageView {
	out := make([]MessageView, 0, len(items))
	for _, m := range items {
		out = append(out, MessageView{
			UUID:           m.UUID,
			SequenceNumber: m.SequenceNumber,
			Speaker:        m.Speaker,
			Body:           m.Body,
			CreatedAt:      timezone.InChina(m.CreatedAt).Format(time.RFC3339),
		})
	}
	return out
}
