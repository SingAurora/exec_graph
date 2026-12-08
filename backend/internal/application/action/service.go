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

// Create 直接创建行动节点；行动由用户输入，表达和正式引用在发布后通过 AI 生成。
func (s *Service) Create(ctx context.Context, actor identity.Actor, key string, input CreateActionInput) (catalogue.ActionView, error) {
	var out catalogue.ActionView
	action := strings.TrimSpace(input.ActionMarkdown)
	if !id.Valid(input.GraphID) || (input.ParentID != "" && !id.Valid(input.ParentID)) || action == "" || utf8.RuneCountInString(action) > constants.ActionContentLimit {
		return out, fault.New(fault.Invalid, "行动正文不能为空且不能超过长度限制")
	}
	images, err := extractActionImages(action)
	if err != nil {
		return out, err
	}
	err = s.store.Within(ctx, actor, func(tx Transaction) error {
		var err error
		out, err = submission.Run(tx, "actions/create", key, input, func() (catalogue.ActionView, error) {
			return createNode(tx, actor, input, images)
		})
		return err
	})
	return out, err
}

func createNode(tx Transaction, actor identity.Actor, input CreateActionInput, images []ImageInput) (catalogue.ActionView, error) {
	var zero catalogue.ActionView
	graph, err := tx.Graph(input.GraphID)
	if err != nil {
		return zero, err
	}
	if len(images) > 0 {
		if err := tx.CheckAssets(imageAssetPointers(images)...); err != nil {
			return zero, err
		}
	}
	action := strings.TrimSpace(input.ActionMarkdown)
	level, count := uint32(1), uint32(0)
	parent, hasParent, err := ResolveParent(graph, input.ParentID, input.ParentVersion)
	if err != nil {
		return zero, err
	}
	var sources []GenerationSource
	if hasParent {
		level = parent.Level + 1
		count = uint32(len(HistoryNodeIDs(graph, []string{parent.ID})))
		sources = []GenerationSource{{
			GraphID: graph.ID, NodeID: parent.ID, Kind: "primary", Version: parent.Version,
			ExpressionID: parent.Expression.ID, ExpressionText: parent.Expression.Markdown,
			Stance: "adopt", Snapshot: parent.Expression.Markdown,
		}}
	}
	node := Publication{
		ID: id.New(), ActorID: actor.UserID, GraphID: graph.ID,
		Number: publicationNumber(graph, nil), Level: level, HistoryCount: count,
		Generation: Generation{Title: actionTitle(action), Objective: action},
		Sources:    sources, Images: images, CreatedAt: time.Now().UTC(),
	}
	if err := tx.Publish(node); err != nil {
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

func deletable(tx Transaction, uuid string, expected uint32) (Graph, Node, error) {
	graphID, err := tx.NodeGraph(uuid)
	if err != nil {
		return Graph{}, Node{}, err
	}
	graph, err := tx.Graph(graphID)
	if err != nil {
		return Graph{}, Node{}, err
	}
	node, err := DeletableNode(graph, uuid, expected)
	return graph, node, err
}

// Update 只允许作者修改自己发布的行动正文，不影响已发布的表达、已有引用及后续节点。
func (s *Service) Update(ctx context.Context, actor identity.Actor, input UpdateActionInput) (catalogue.ActionView, error) {
	var out catalogue.ActionView
	markdown := strings.TrimSpace(input.ActionMarkdown)
	if !id.Valid(input.NodeID) || input.ExpectedVersion == 0 || markdown == "" || utf8.RuneCountInString(markdown) > constants.ActionContentLimit {
		return out, fault.New(fault.Invalid, "行动修改参数或正文不合法")
	}
	images, err := extractActionImages(markdown)
	if err != nil {
		return out, err
	}
	err = s.store.Within(ctx, actor, func(tx Transaction) error {
		graph, node, err := editable(tx, input.NodeID, input.ExpectedVersion)
		if err != nil {
			return err
		}
		if node.AuthorID != actor.UserID {
			return fault.New(fault.Forbidden, "只能修改自己的行动")
		}
		if strings.TrimSpace(node.Objective) == markdown {
			return fault.New(fault.Invalid, "行动内容没有变化")
		}
		if len(images) > 0 {
			if err := tx.CheckAssets(imageAssetPointers(images)...); err != nil {
				return err
			}
		}
		if err := tx.UpdateObjective(graph.ID, node.ID, actionTitle(markdown), markdown, images, node.Version, time.Now().UTC()); err != nil {
			return err
		}
		out, err = tx.View(node.ID)
		return err
	})
	return out, err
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
		var nextCitations []GenerationSource
		if generation.Expression.Mode != "clear" {
			var citationInputs []CitationStance
			for _, src := range generation.Sources {
				if src.Kind != "citation" {
					continue
				}
				opinion := src.Opinion
				citationInputs = append(citationInputs, CitationStance{
					SourceID: src.NodeID,
					Version:  src.Version,
					Stance:   src.Stance,
					Opinion:  &opinion,
				})
			}
			nextCitations, err = ResolveExpressionCitations(graph, node.ID, citationInputs, actor.UserID)
			if err != nil {
				return err
			}
		}
		titleOverride := input.ExpressionTitle
		if titleOverride == "" {
			titleOverride = generation.Expression.Title
		}
		if err := revise(tx, actor, graph.ID, node, "expression", node.Expression, generation.Expression, generation.ID, titleOverride, len(nextCitations) > 0 || hasCitations(graph, node.ID)); err != nil {
			return err
		}
		if err := tx.ReplaceCitations(graph.ID, node.ID, nextCitations); err != nil {
			return err
		}
		if generation.Expression.Mode == "clear" {
			if err := tx.ClearExpressionExtras(graph.ID, node.ID); err != nil {
				return err
			}
		}
		if err := tx.NotifyExpressionPublished(node.ID); err != nil {
			return err
		}
		if len(nextCitations) > 0 {
			if err := tx.NotifyCitationsPublished(node.ID); err != nil {
				return err
			}
		}
		if err := tx.Confirm(generation.ID, node.ID, false); err != nil {
			return err
		}
		out, err = tx.View(node.ID)
		return err
	})
	return out, err
}

// ClearExpression 直接清空作者自己发布的表达，清理本节点发出的引用、轻表态与精选，不影响行动事实和他人引用快照。
func (s *Service) ClearExpression(ctx context.Context, actor identity.Actor, input ClearExpressionInput) (catalogue.ActionView, error) {
	var out catalogue.ActionView
	if !id.Valid(input.NodeID) || input.ExpectedVersion == 0 {
		return out, fault.New(fault.Invalid, "节点或版本不合法")
	}
	err := s.store.Within(ctx, actor, func(tx Transaction) error {
		graph, node, err := editable(tx, input.NodeID, input.ExpectedVersion)
		if err != nil {
			return err
		}
		if node.AuthorID != actor.UserID {
			return fault.New(fault.Forbidden, "只能清空自己的表达")
		}
		if strings.TrimSpace(node.Expression.Markdown) == "" {
			return fault.New(fault.Conflict, "当前节点暂无可清空的表达")
		}
		if err := revise(tx, actor, graph.ID, node, "expression", node.Expression, DocumentUpdate{Mode: "clear"}, "", "", true); err != nil {
			return err
		}
		if err := tx.ReplaceCitations(graph.ID, node.ID, nil); err != nil {
			return err
		}
		if err := tx.ClearExpressionExtras(graph.ID, node.ID); err != nil {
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

func hasCitations(graph Graph, nodeID string) bool {
	for _, edge := range graph.Edges {
		if edge.Kind == "citation" && edge.TargetID == nodeID {
			return true
		}
	}
	return false
}

func revise(tx Transaction, actor identity.Actor, graphID string, node Node, kind string, previous Document, doc DocumentUpdate, generationID, titleOverride string, allowSameMarkdown bool) error {
	text := ""
	if doc.Markdown != nil {
		text = *doc.Markdown
	}
	if !allowSameMarkdown && strings.TrimSpace(text) == strings.TrimSpace(previous.Markdown) {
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

// Delete 只允许作者删除尚未被接续的终端节点。
func (s *Service) Delete(ctx context.Context, actor identity.Actor, input DeleteNodeInput) error {
	if !id.Valid(input.NodeID) || input.ExpectedVersion == 0 {
		return fault.New(fault.Invalid, "节点或版本不合法")
	}
	return s.store.Within(ctx, actor, func(tx Transaction) error {
		graph, node, err := deletable(tx, input.NodeID, input.ExpectedVersion)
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
