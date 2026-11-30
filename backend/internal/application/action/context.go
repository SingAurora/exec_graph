package action

import (
	"strings"
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// ValidateDocument 校验显式文档意图；首次行动及已有节点修改不能继承。
func ValidateDocument(doc DocumentUpdate, inherit bool) error {
	if doc.Mode == "inherit" && inherit && doc.Markdown == nil {
		return nil
	}
	if doc.Mode == "clear" && doc.Markdown == nil {
		return nil
	}
	if doc.Mode == "update" && doc.Markdown != nil && strings.TrimSpace(*doc.Markdown) != "" && utf8.RuneCountInString(*doc.Markdown) <= constants.DocumentLimit {
		return nil
	}
	return fault.New(fault.Invalid, "文档必须明确继承、更新非空内容或清空")
}

func known(graph Graph, start string) map[string]bool {
	parents := map[string][]string{}
	for _, edge := range graph.Edges {
		parents[edge.TargetID] = append(parents[edge.TargetID], edge.SourceID)
	}
	seen := map[string]bool{}
	queue := []string{start}
	for len(queue) > 0 {
		current := queue[len(queue)-1]
		queue = queue[:len(queue)-1]
		if seen[current] {
			continue
		}
		seen[current] = true
		queue = append(queue, parents[current]...)
	}
	return seen
}

func terminal(graph Graph, nodeID string) bool {
	for _, edge := range graph.Edges {
		if edge.SourceID == nodeID {
			return false
		}
	}
	return true
}

// EditableNode 验证当前节点版本和未被引用状态，供生成与最终确认共用。
func EditableNode(graph Graph, uuid string, expected uint32) (Node, error) {
	for _, node := range graph.Nodes {
		if node.ID == uuid {
			if node.Version != expected || !terminal(graph, uuid) {
				return Node{}, fault.New(fault.Conflict, "节点已变化或已有后续引用，请刷新后查看")
			}
			return node, nil
		}
	}
	return Node{}, fault.New(fault.NotFound, "行动不存在")
}

// HistoryNodeIDs 返回指定直接来源可达的事实并集，不包含图内无关路线。
func HistoryNodeIDs(graph Graph, sources []string) map[string]bool {
	ids := map[string]bool{}
	for _, uuid := range sources {
		for uuid := range known(graph, uuid) {
			ids[uuid] = true
		}
	}
	return ids
}

// ResolveSources 解析主路线和引用表达；引用默认 adopt，doubt/reject 需显式观点。
func ResolveSources(graph Graph, input CreateActionInput, actorID string) ([]GenerationSource, uint32, uint32, error) {
	if input.MergedParentIDs == nil || input.SourceVersions == nil || input.Citations == nil || len(input.MergedParentIDs)+1 > constants.DirectSourceLimit {
		return nil, 0, 0, fault.New(fault.Invalid, "来源、版本或引用态度列表不完整")
	}
	ids := []string{}
	if input.ParentID != "" {
		ids = append(ids, input.ParentID)
	}
	ids = append(ids, input.MergedParentIDs...)
	if len(ids) == 0 {
		return []GenerationSource{}, 0, 1, nil
	}
	byID := map[string]Node{}
	for _, node := range graph.Nodes {
		byID[node.ID] = node
	}
	if len(input.SourceVersions) != len(ids) {
		return nil, 0, 0, fault.New(fault.Invalid, "每个引用表达都需要版本")
	}
	versions := map[string]uint32{}
	for _, item := range input.SourceVersions {
		if !id.Valid(item.NodeID) || item.Version == 0 || versions[item.NodeID] != 0 {
			return nil, 0, 0, fault.New(fault.Invalid, "引用版本不合法或重复")
		}
		versions[item.NodeID] = item.Version
	}
	stances := map[string]CitationStance{}
	for _, citation := range input.Citations {
		if _, exists := stances[citation.SourceID]; exists {
			return nil, 0, 0, fault.New(fault.Invalid, "引用态度重复")
		}
		stance := citation.Stance
		if stance == "" {
			stance = "adopt"
		}
		if stance != "adopt" && stance != "doubt" && stance != "reject" {
			return nil, 0, 0, fault.New(fault.Invalid, "引用态度只能是 adopt、doubt 或 reject")
		}
		if citation.Opinion != nil {
			opinion := strings.TrimSpace(*citation.Opinion)
			if opinion == "" || utf8.RuneCountInString(opinion) > constants.ContextGuideLimit {
				return nil, 0, 0, fault.New(fault.Invalid, "引用观点不合法")
			}
			citation.Opinion = &opinion
		}
		if stance != "adopt" && citation.Opinion == nil {
			return nil, 0, 0, fault.New(fault.Invalid, "存疑或不采纳必须说明观点")
		}
		stances[citation.SourceID] = citation
	}
	for sourceID := range stances {
		if versions[sourceID] == 0 {
			return nil, 0, 0, fault.New(fault.Invalid, "引用态度指向了未引用的表达")
		}
	}
	seen := map[string]bool{}
	sources := make([]GenerationSource, 0, len(ids))
	history := map[string]bool{}
	level := uint32(1)
	for index, uuid := range ids {
		node, ok := byID[uuid]
		if !ok || seen[uuid] {
			return nil, 0, 0, fault.New(fault.Conflict, "引用表达不属于当前图或重复")
		}
		seen[uuid] = true
		if versions[uuid] != node.Version {
			return nil, 0, 0, fault.New(fault.Conflict, "引用版本已变化，请重新确认")
		}
		if !nodeDocumentsPublished(node) {
			return nil, 0, 0, fault.New(fault.Conflict, "引用节点的表达尚未发布，暂不能引用")
		}
		if strings.TrimSpace(node.Expression.Markdown) == "" {
			return nil, 0, 0, fault.New(fault.Conflict, "不能引用空表达")
		}
		stance := "adopt"
		opinion := ""
		if citation, exists := stances[uuid]; exists {
			if citation.Stance != "" {
				stance = citation.Stance
			}
			if citation.Opinion != nil {
				opinion = *citation.Opinion
			}
		}
		kind := "citation"
		if index == 0 && input.ParentID != "" {
			kind = "primary"
		}
		if kind == "citation" && node.AuthorID == actorID {
			return nil, 0, 0, fault.New(fault.Invalid, "引用只能指向其他人的表达")
		}
		sources = append(sources, GenerationSource{GraphID: graph.ID, NodeID: uuid, Kind: kind, Version: node.Version, ExpressionID: node.Expression.ID, ExpressionText: node.Expression.Markdown, Stance: stance, Opinion: opinion, Snapshot: node.Expression.Markdown})
		for ancestor := range known(graph, uuid) {
			history[ancestor] = true
		}
		if node.Level >= level {
			level = node.Level + 1
		}
	}
	return sources, uint32(len(history)), level, nil
}

func sameSources(left, right []GenerationSource) bool {
	if len(left) != len(right) {
		return false
	}
	for i, a := range left {
		b := right[i]
		if a.NodeID != b.NodeID || a.Kind != b.Kind || a.Version != b.Version || a.ExpressionID != b.ExpressionID || a.Stance != b.Stance || a.Opinion != b.Opinion || a.Snapshot != b.Snapshot {
			return false
		}
	}
	return true
}

// nodeDocumentsPublished 只要求引用节点的表达已发布；空状态用于没有 node_documents 行的旧节点。
func nodeDocumentsPublished(node Node) bool {
	return node.ExpressionStatus == "" || node.ExpressionStatus == "published"
}
