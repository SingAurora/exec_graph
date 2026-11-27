package generation

import (
	"context"
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/application/action"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// RevalidateExpression 按当前表达重新核对直接来源的约定，并写回引用边。
// 行动生成时给出的状态只是当时的记录；表达被修改后必须重新判定。
func (s *Service) RevalidateExpression(ctx context.Context, actor identity.Actor, input RevalidateInput) error {
	if !id.Valid(input.NodeID) {
		return fault.New(fault.Invalid, "节点标识不合法")
	}
	var graph action.Graph
	var target action.Node
	var found bool
	if err := s.store.Within(ctx, actor, func(tx Transaction) error {
		graphID, err := tx.NodeGraph(input.NodeID)
		if err != nil {
			return err
		}
		graph, err = tx.Graph(graphID)
		if err != nil {
			return err
		}
		for _, node := range graph.Nodes {
			if node.ID == input.NodeID {
				target, found = node, true
				break
			}
		}
		if !found {
			return fault.New(fault.NotFound, "节点不存在")
		}
		if target.AuthorID != actor.UserID {
			return fault.New(fault.Forbidden, "只能重新核对自己的表达")
		}
		return nil
	}); err != nil {
		return err
	}

	sources := make([]action.GenerationSource, 0)
	for _, edge := range graph.Edges {
		if edge.TargetID != input.NodeID {
			continue
		}
		source, ok := nodeByID(graph, edge.SourceID)
		if !ok {
			continue
		}
		sources = append(sources, action.GenerationSource{
			NodeID:         source.ID,
			ExpressionText: source.Expression.Markdown,
			AgreementText:  source.Agreement.Markdown,
		})
	}
	updates := make([]ReferenceStatus, 0, len(sources))
	expression := strings.TrimSpace(target.Expression.Markdown)
	reviews := map[string]action.SourceAssessment{}
	if expression != "" {
		for _, review := range s.reviewActionAgreements(ctx, sources, expression, nil) {
			reviews[review.SourceID] = review
		}
	}
	for _, source := range sources {
		if strings.TrimSpace(source.AgreementText) == "" {
			updates = append(updates, ReferenceStatus{SourceID: source.NodeID, Status: "unrestricted"})
			continue
		}
		reason := "未能证明满足约定"
		status := "exception"
		if review, ok := reviews[source.NodeID]; ok && review.Complies != nil && *review.Complies {
			status = "satisfied"
			reason = ""
		} else if review, ok := reviews[source.NodeID]; ok && review.ExceptionReason != nil && strings.TrimSpace(*review.ExceptionReason) != "" {
			reason = strings.TrimSpace(*review.ExceptionReason)
		}
		var reasonPtr *string
		if status == "exception" {
			reasonPtr = &reason
		}
		updates = append(updates, ReferenceStatus{SourceID: source.NodeID, Status: status, Reason: reasonPtr})
	}
	if len(updates) == 0 {
		return nil
	}
	return s.store.Within(ctx, actor, func(tx Transaction) error {
		return tx.UpdateReferenceStatuses(input.NodeID, updates)
	})
}

func nodeByID(graph action.Graph, nodeID string) (action.Node, bool) {
	for _, node := range graph.Nodes {
		if node.ID == nodeID {
			return node, true
		}
	}
	return action.Node{}, false
}
