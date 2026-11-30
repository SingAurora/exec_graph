package action

import (
	"context"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/application/submission"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// Service 通过事务端口确认行动和文档事实。
type Service struct{ store Store }

// New 注入行动事务仓储。
func New(store Store) *Service { return &Service{store: store} }

// Create 直接创建节点；行动和引用由用户输入，只有表达生成使用 AI。
func (s *Service) Create(ctx context.Context, actor identity.Actor, key string, input CreateActionInput) (catalogue.ActionView, error) {
	var out catalogue.ActionView
	action := strings.TrimSpace(input.ActionMarkdown)
	if !id.Valid(input.GraphID) || (input.ParentID != "" && !id.Valid(input.ParentID)) || action == "" || utf8.RuneCountInString(action) > constants.ActionContentLimit {
		return out, fault.New(fault.Invalid, "行动正文不能为空且不能超过长度限制")
	}
	if len(input.Citations) > constants.DirectSourceLimit {
		return out, fault.New(fault.Invalid, "引用表达过多")
	}
	err := s.store.Within(ctx, actor, func(tx Transaction) error {
		var err error
		out, err = submission.Run(tx, "actions/create", key, input, func() (catalogue.ActionView, error) {
			return createNode(tx, actor, input)
		})
		return err
	})
	return out, err
}

func createNode(tx Transaction, actor identity.Actor, input CreateActionInput) (catalogue.ActionView, error) {
	var zero catalogue.ActionView
	graph, err := tx.Graph(input.GraphID)
	if err != nil {
		return zero, err
	}
	action := strings.TrimSpace(input.ActionMarkdown)
	level, count := uint32(1), uint32(0)
	if input.ParentID != "" {
		parent, ok := nodeByID(graph, input.ParentID)
		if !ok {
			return zero, fault.New(fault.Conflict, "承接节点不属于当前图")
		}
		if input.ParentVersion == 0 || parent.Version != input.ParentVersion {
			return zero, fault.New(fault.Conflict, "承接节点已变化，请刷新后重试")
		}
		if !terminal(graph, parent.ID) {
			return zero, fault.New(fault.Conflict, "只能接续当前终点")
		}
		level = parent.Level + 1
		count = uint32(len(HistoryNodeIDs(graph, []string{parent.ID})))
	}
	sources, err := ResolveCitations(graph, input.Citations, actor.UserID)
	if err != nil {
		return zero, err
	}
	if input.ParentID != "" {
		parent, _ := nodeByID(graph, input.ParentID)
		sources = append([]GenerationSource{{
			GraphID: graph.ID, NodeID: parent.ID, Kind: "primary", Version: parent.Version,
			ExpressionID: parent.Expression.ID, ExpressionText: parent.Expression.Markdown,
			Stance: "adopt", Snapshot: parent.Expression.Markdown,
		}}, sources...)
	}
	node := Publication{
		ID: id.New(), ActorID: actor.UserID, GraphID: graph.ID,
		Number: publicationNumber(graph, nil), Level: level, HistoryCount: count,
		Generation: Generation{Title: actionTitle(action), Objective: action},
		Sources:    sources, CreatedAt: time.Now().UTC(),
	}
	if err := tx.Publish(node); err != nil {
		return zero, err
	}
	if err := tx.NotifyCitationsPublished(node.ID); err != nil {
		return zero, err
	}
	return tx.View(node.ID)
}

func actionTitle(markdown string) string {
	for _, line := range strings.Split(markdown, "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		runes := []rune(line)
		if len(runes) > constants.ActionTitleLimit {
			runes = runes[:constants.ActionTitleLimit]
		}
		return string(runes)
	}
	return "行动"
}

func nodeByID(graph Graph, uuid string) (Node, bool) {
	for _, node := range graph.Nodes {
		if node.ID == uuid {
			return node, true
		}
	}
	return Node{}, false
}

// publicationNumber 在整张图被删空后重新从 1 开始根节点编号，避免 next_node_number
// 遗留值触发表约束；图内已有节点时仍严格使用持锁分配的下一个编号。
func publicationNumber(graph Graph, sources []GenerationSource) uint32 {
	if len(sources) == 0 && len(graph.Nodes) == 0 {
		return 1
	}
	return graph.NextNumber
}

func editable(tx Transaction, uuid string, expected uint32) (Graph, Node, error) {
	graphID, err := tx.NodeGraph(uuid)
	if err != nil {
		return Graph{}, Node{}, err
	}
	graph, err := tx.Graph(graphID)
	if err != nil {
		return Graph{}, Node{}, err
	}
	node, err := EditableNode(graph, uuid, expected)
	return graph, node, err
}

// UpdateExpression 只采用本节点连续对话的服务端输出，行动事实和原始对话保持不变。
func (s *Service) UpdateExpression(ctx context.Context, actor identity.Actor, input UpdateExpressionInput) (catalogue.ActionView, error) {
	var out catalogue.ActionView
	if !id.Valid(input.NodeID) || !id.Valid(input.GenerationID) || input.ExpectedVersion == 0 {
		return out, fault.New(fault.Invalid, "表达修改参数不合法")
	}
	err := s.store.Within(ctx, actor, func(tx Transaction) error {
		graph, node, err := editable(tx, input.NodeID, input.ExpectedVersion)
		if err != nil {
			return err
		}
		if node.AuthorID != actor.UserID {
			return fault.New(fault.Forbidden, "只能修改自己的表达")
		}
		generation, err := tx.Generation(input.GenerationID)
		if err != nil {
			return err
		}
		if err := validateGeneration(generation, actor.UserID); err != nil {
			return err
		}
		if generation.RequesterID != actor.UserID {
			return fault.New(fault.Forbidden, "不能确认他人的生成结果")
		}
		if generation.Mode != "expression" || generation.GraphID != graph.ID || generation.ConversationNodeID != node.ID || generation.BaseVersion != node.Version || generation.Guide != graph.Guide || generation.InheritedExpressionID != node.Expression.ID {
			return fault.New(fault.Conflict, "表达生成背景已变化，请重新生成")
		}
		if err := ValidateDocument(generation.Expression, false); err != nil {
			return err
		}
		titleOverride := input.ExpressionTitle
		if titleOverride == "" {
			titleOverride = generation.Expression.Title
		}
		if err := revise(tx, actor, graph.ID, node, "expression", node.Expression, generation.Expression, generation.ID, titleOverride); err != nil {
			return err
		}
		if err := tx.NotifyExpressionPublished(node.ID); err != nil {
			return err
		}
		if err := tx.Confirm(generation.ID, node.ID, false); err != nil {
			return err
		}
		out, err = tx.View(node.ID)
		return err
	})
	return out, err
}

func expressionTitle(markdown string) string {
	line := ""
	for _, candidate := range strings.Split(markdown, "\n") {
		line = strings.TrimSpace(strings.TrimLeft(candidate, "#"))
		line = strings.Trim(line, "*_` ")
		if line != "" {
			break
		}
	}
	runes := []rune(line)
	if len(runes) > constants.ExpressionTitleLimit {
		runes = runes[:constants.ExpressionTitleLimit]
	}
	return string(runes)
}

func revise(tx Transaction, actor identity.Actor, graphID string, node Node, kind string, previous Document, doc DocumentUpdate, generationID, titleOverride string) error {
	text := ""
	if doc.Markdown != nil {
		text = *doc.Markdown
	}
	if strings.TrimSpace(text) == strings.TrimSpace(previous.Markdown) {
		return fault.New(fault.Conflict, "内容未变化，无需保存")
	}
	change, number := "supplement", uint32(1)
	if strings.TrimSpace(previous.Markdown) != "" {
		change = "modify"
	}
	if doc.Mode == "clear" {
		change = "clear"
	}
	if previous.NodeID == node.ID {
		number = previous.Revision + 1
	}
	title := ""
	if kind == "expression" && doc.Mode != "clear" {
		title = strings.TrimSpace(titleOverride)
		if title == "" {
			title = expressionTitle(text)
		} else if runes := []rune(title); len(runes) > constants.ExpressionTitleLimit {
			title = string(runes[:constants.ExpressionTitleLimit])
		}
	}
	return tx.Revise(Revision{NodeID: node.ID, Title: title, GraphID: graphID, Kind: kind, Previous: previous, Document: doc, GenerationID: generationID, ActorID: actor.UserID, ExpectedVersion: node.Version, Number: number, ChangeKind: change})
}

// PublishNodeDocument 将终端节点的 AI 草案发布为当前版本；被接续后不可再发布。
func (s *Service) PublishNodeDocument(ctx context.Context, actor identity.Actor, input PublishNodeDocumentInput) (catalogue.ActionView, error) {
	var out catalogue.ActionView
	if !id.Valid(input.NodeID) || input.ExpectedVersion == 0 || input.Kind != "expression" {
		return out, fault.New(fault.Invalid, "节点或文档类型不合法")
	}
	err := s.store.Within(ctx, actor, func(tx Transaction) error {
		graph, node, err := editable(tx, input.NodeID, input.ExpectedVersion)
		if err != nil {
			return err
		}
		if node.AuthorID != actor.UserID {
			return fault.New(fault.Forbidden, "只能发布自己的文档")
		}
		if input.Kind != "expression" {
			return fault.New(fault.Invalid, "只支持发布表达文档")
		}
		documents, err := tx.NodeDocuments(node.ID)
		if err != nil {
			return err
		}
		var draft string
		for _, document := range documents {
			if document.Kind == input.Kind {
				if document.Status != "draft" {
					return fault.New(fault.Conflict, "文档没有待发布的 AI 草案")
				}
				draft = strings.TrimSpace(document.DraftMarkdown)
				break
			}
		}
		if draft == "" {
			return fault.New(fault.Conflict, "文档草案为空，不能发布")
		}
		markdown := draft
		if err := revise(tx, actor, graph.ID, node, "expression", node.Expression, DocumentUpdate{Mode: "update", Markdown: &markdown}, "", ""); err != nil {
			return err
		}
		if err := tx.NotifyExpressionPublished(node.ID); err != nil {
			return err
		}
		out, err = tx.View(node.ID)
		return err
	})
	return out, err
}

// NodeDocuments 只向节点作者返回待发布的 AI 草案；公开节点读取不暴露草案。
func (s *Service) NodeDocuments(ctx context.Context, actor identity.Actor, nodeID string) ([]NodeDocument, error) {
	if !id.Valid(nodeID) {
		return nil, fault.New(fault.Invalid, "节点不合法")
	}
	var out []NodeDocument
	err := s.store.Within(ctx, actor, func(tx Transaction) error {
		graphID, err := tx.NodeGraph(nodeID)
		if err != nil {
			return err
		}
		graph, err := tx.Graph(graphID)
		if err != nil {
			return err
		}
		for _, node := range graph.Nodes {
			if node.ID != nodeID {
				continue
			}
			if node.AuthorID != actor.UserID {
				return fault.New(fault.Forbidden, "只能查看自己的节点文档")
			}
			out, err = tx.NodeDocuments(nodeID)
			return err
		}
		return fault.New(fault.NotFound, "行动不存在")
	})
	return out, err
}

// Delete 只允许作者删除尚未被接续的终端节点。
func (s *Service) Delete(ctx context.Context, actor identity.Actor, input DeleteNodeInput) error {
	if !id.Valid(input.NodeID) || input.ExpectedVersion == 0 {
		return fault.New(fault.Invalid, "节点或版本不合法")
	}
	return s.store.Within(ctx, actor, func(tx Transaction) error {
		graph, node, err := editable(tx, input.NodeID, input.ExpectedVersion)
		if err != nil {
			return err
		}
		if node.AuthorID != actor.UserID {
			return fault.New(fault.Forbidden, "只能删除自己的行动节点")
		}
		return tx.DeleteNode(graph.ID, node.ID)
	})
}

// DocumentHistory 返回节点自行发布的表达版本，不沿祖先继承。
func (s *Service) DocumentHistory(ctx context.Context, actor identity.Actor, nodeID string) ([]DocumentVersionView, error) {
	if !id.Valid(nodeID) {
		return nil, fault.New(fault.Invalid, "节点不合法")
	}
	var out []DocumentVersionView
	err := s.store.Within(ctx, actor, func(tx Transaction) error {
		graphID, err := tx.NodeGraph(nodeID)
		if err != nil {
			return err
		}
		if _, err := tx.Graph(graphID); err != nil {
			return err
		}
		out, err = tx.DocumentHistory(nodeID)
		return err
	})
	return out, err
}
