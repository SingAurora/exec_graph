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
		if edge.Kind == "primary" {
			parents[edge.TargetID] = append(parents[edge.TargetID], edge.SourceID)
		}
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
		if edge.Kind == "primary" && edge.SourceID == nodeID {
			return false
		}
	}
	return true
}

// ResolveParent 校验建点时的接续规则：空图创建唯一开始节点，非空图必须接续任意已有节点。
func ResolveParent(graph Graph, parentID string, parentVersion uint32) (Node, bool, error) {
	if parentID == "" {
		if len(graph.Nodes) > 0 {
			return Node{}, false, fault.New(fault.Invalid, "已有节点的图必须选择一个接续节点")
		}
		return Node{}, false, nil
	}
	for _, node := range graph.Nodes {
		if node.ID == parentID {
			if parentVersion == 0 || node.Version != parentVersion {
				return Node{}, false, fault.New(fault.Conflict, "承接节点已变化，请刷新后重试")
			}
			return node, true, nil
		}
	}
	return Node{}, false, fault.New(fault.Conflict, "承接节点不属于当前图")
}

// ResolveExpressionCitations 校验表达对其他节点表达的正式引用：不允许引用自身、接续父节点或后代节点（防止成环）。
func ResolveExpressionCitations(graph Graph, nodeID string, citations []CitationStance, actorID string) ([]GenerationSource, error) {
	if len(citations) == 0 {
		return nil, nil
	}
	sources, err := ResolveCitations(graph, citations, actorID)
	if err != nil {
		return nil, err
	}
	primaryParent := ""
	outgoing := map[string][]string{}
	for _, edge := range graph.Edges {
		outgoing[edge.SourceID] = append(outgoing[edge.SourceID], edge.TargetID)
		if edge.Kind == "primary" && edge.TargetID == nodeID {
			primaryParent = edge.SourceID
		}
	}
	descendants := map[string]bool{}
	queue := []string{nodeID}
	for len(queue) > 0 {
		cur := queue[0]
		queue = queue[1:]
		if descendants[cur] {
			continue
		}
		descendants[cur] = true
		queue = append(queue, outgoing[cur]...)
	}
	for _, source := range sources {
		if source.NodeID == nodeID {
			return nil, fault.New(fault.Invalid, "不能引用节点自己的表达")
		}
		if primaryParent != "" && source.NodeID == primaryParent {
			return nil, fault.New(fault.Invalid, "接续节点不能同时作为引用来源")
		}
		if descendants[source.NodeID] {
			return nil, fault.New(fault.Invalid, "不能引用当前节点的后续节点，避免形成循环")
		}
	}
	return sources, nil
}

// EditableNode 验证当前节点版本，供表达 AI 对话与最终确认共用；表达允许在节点被接续后继续修改。
func EditableNode(graph Graph, uuid string, expected uint32) (Node, error) {
	for _, node := range graph.Nodes {
		if node.ID == uuid {
			if node.Version != expected {
				return Node{}, fault.New(fault.Conflict, "节点已变化，请刷新后查看")
			}
			return node, nil
		}
	}
	return Node{}, fault.New(fault.NotFound, "行动不存在")
}

// DeletableNode 验证当前节点版本与未被接续的终端状态，仅允许删除尚未被接续的节点。
func DeletableNode(graph Graph, uuid string, expected uint32) (Node, error) {
	for _, node := range graph.Nodes {
		if node.ID == uuid {
			if node.Version != expected || !terminal(graph, uuid) {
				return Node{}, fault.New(fault.Conflict, "节点已变化或已被接续，不能删除")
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

// ResolveCitations 校验直接输入的引用表达：只能引用其他人的已发布表达。
func ResolveCitations(graph Graph, citations []CitationStance, actorID string) ([]GenerationSource, error) {
	if len(citations) > constants.DirectSourceLimit {
		return nil, fault.New(fault.Invalid, "引用表达过多")
	}
	byID := map[string]Node{}
	for _, node := range graph.Nodes {
		byID[node.ID] = node
	}
	seen := map[string]bool{}
	sources := make([]GenerationSource, 0, len(citations))
	for _, citation := range citations {
		if !id.Valid(citation.SourceID) || citation.Version == 0 || seen[citation.SourceID] {
			return nil, fault.New(fault.Invalid, "引用版本不合法或重复")
		}
		seen[citation.SourceID] = true
		node, ok := byID[citation.SourceID]
		if !ok {
			return nil, fault.New(fault.Conflict, "引用表达不属于当前图")
		}
		if node.AuthorID == actorID {
			return nil, fault.New(fault.Invalid, "引用只能指向其他人的表达")
		}
		if node.Version != citation.Version {
			return nil, fault.New(fault.Conflict, "引用表达已变化，请刷新后重试")
		}
		if strings.TrimSpace(node.Expression.Markdown) == "" {
			return nil, fault.New(fault.Conflict, "只能引用非空的表达")
		}
		stance := citation.Stance
		if stance == "" {
			stance = "adopt"
		}
		if stance != "adopt" && stance != "doubt" && stance != "reject" {
			return nil, fault.New(fault.Invalid, "引用态度只能是 adopt、doubt 或 reject")
		}
		if citation.Opinion == nil {
			return nil, fault.New(fault.Invalid, "引用必须填写观点")
		}
		opinion := strings.TrimSpace(*citation.Opinion)
		if opinion == "" {
			return nil, fault.New(fault.Invalid, "引用必须填写观点")
		}
		if utf8.RuneCountInString(opinion) > constants.ContextGuideLimit {
			return nil, fault.New(fault.Invalid, "引用观点不合法")
		}
		sources = append(sources, GenerationSource{GraphID: graph.ID, NodeID: node.ID, Kind: "citation", Version: node.Version, ExpressionID: node.Expression.ID, ExpressionText: node.Expression.Markdown, Stance: stance, Opinion: opinion, Snapshot: node.Expression.Markdown})
	}
	return sources, nil
}
