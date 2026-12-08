package action

import (
	"strings"
	"testing"
)

const (
	rootID  = "00000000-0000-4000-8000-000000000001"
	otherID = "00000000-0000-4000-8000-000000000002"
	aliceID = "00000000-0000-4000-8000-0000000000a1"
	bobID   = "00000000-0000-4000-8000-0000000000b1"
)

func citationGraph() Graph {
	return Graph{ID: "graph", Nodes: []Node{
		{ID: rootID, AuthorID: aliceID, Version: 2, Level: 1, Objective: "root action", Expression: Document{ID: "root-expression", Markdown: "root paper"}},
		{ID: otherID, AuthorID: aliceID, Version: 1, Level: 1, Objective: "other action", Expression: Document{ID: "other-expression", Markdown: "other paper"}},
	}}
}

func TestResolveCitationsDefaultsToAdoptWithExpressionSnapshot(t *testing.T) {
	opinion := "  支持这个做法  "
	sources, err := ResolveCitations(citationGraph(), []CitationStance{{SourceID: rootID, Version: 2, Opinion: &opinion}}, bobID)
	if err != nil || len(sources) != 1 {
		t.Fatalf("default citation: sources=%v err=%v", sources, err)
	}
	got := sources[0]
	if got.Stance != "adopt" || got.Opinion != "支持这个做法" || got.Snapshot != "root paper" || got.Kind != "citation" || got.ExpressionID != "root-expression" {
		t.Fatalf("unexpected citation: %+v", got)
	}
}

func TestResolveCitationsRequiresOpinionForAllStances(t *testing.T) {
	blank := "   "
	valid := "  because  "
	for _, stance := range []string{"", "adopt", "doubt", "reject"} {
		if _, err := ResolveCitations(citationGraph(), []CitationStance{{SourceID: rootID, Version: 2, Stance: stance}}, bobID); err == nil || !strings.Contains(err.Error(), "观点") {
			t.Fatalf("%q with nil opinion should fail, got %v", stance, err)
		}
		if _, err := ResolveCitations(citationGraph(), []CitationStance{{SourceID: rootID, Version: 2, Stance: stance, Opinion: &blank}}, bobID); err == nil || !strings.Contains(err.Error(), "观点") {
			t.Fatalf("%q with blank opinion should fail, got %v", stance, err)
		}
		sources, err := ResolveCitations(citationGraph(), []CitationStance{{SourceID: rootID, Version: 2, Stance: stance, Opinion: &valid}}, bobID)
		expectedStance := stance
		if expectedStance == "" {
			expectedStance = "adopt"
		}
		if err != nil || sources[0].Stance != expectedStance || sources[0].Opinion != "because" {
			t.Fatalf("%q with opinion: %+v err=%v", stance, sources, err)
		}
	}
}

func TestResolveCitationsAllowsOwnOtherNodeAndRejectsInvalidCitations(t *testing.T) {
	opinion := "理由"
	ownSources, err := ResolveCitations(citationGraph(), []CitationStance{{SourceID: rootID, Version: 2, Opinion: &opinion}}, aliceID)
	if err != nil || len(ownSources) != 1 || ownSources[0].NodeID != rootID {
		t.Fatalf("own expression on another node should be citable, got sources=%+v err=%v", ownSources, err)
	}
	cases := []struct {
		name  string
		actor string
		cites []CitationStance
	}{
		{"invalid stance", bobID, []CitationStance{{SourceID: rootID, Version: 2, Stance: "mention", Opinion: &opinion}}},
		{"unknown source", bobID, []CitationStance{{SourceID: "00000000-0000-4000-8000-0000000000ff", Version: 1, Opinion: &opinion}}},
		{"stale version", bobID, []CitationStance{{SourceID: rootID, Version: 1, Opinion: &opinion}}},
		{"duplicate", bobID, []CitationStance{{SourceID: rootID, Version: 2, Opinion: &opinion}, {SourceID: rootID, Version: 2, Opinion: &opinion}}},
		{"zero version", bobID, []CitationStance{{SourceID: rootID, Opinion: &opinion}}},
	}
	for _, tc := range cases {
		if _, err := ResolveCitations(citationGraph(), tc.cites, tc.actor); err == nil {
			t.Fatalf("%s should fail", tc.name)
		}
	}
}

func TestResolveParentRules(t *testing.T) {
	if _, hasParent, err := ResolveParent(Graph{ID: "empty"}, "", 0); err != nil || hasParent {
		t.Fatalf("empty graph root create should succeed, hasParent=%v err=%v", hasParent, err)
	}
	graph := citationGraph()
	if _, _, err := ResolveParent(graph, "", 0); err == nil {
		t.Fatal("non-empty graph without parent should fail")
	}
	// 非终端节点也允许分叉接续。
	graph.Edges = []Edge{{SourceID: rootID, TargetID: otherID, Kind: "primary"}}
	parent, hasParent, err := ResolveParent(graph, rootID, 2)
	if err != nil || !hasParent || parent.ID != rootID {
		t.Fatalf("continued node should allow branching continuation, got parent=%+v hasParent=%v err=%v", parent, hasParent, err)
	}
	if _, _, err := ResolveParent(graph, rootID, 1); err == nil {
		t.Fatal("stale parent version should fail")
	}
}

func TestResolveExpressionCitations(t *testing.T) {
	opinion := "对比不同做法"
	thirdID := "00000000-0000-4000-8000-000000000003"
	graph := citationGraph()
	graph.Nodes = append(graph.Nodes, Node{
		ID: thirdID, AuthorID: bobID, Version: 1, Level: 2, Objective: "third action",
		Expression: Document{ID: "third-expression", Markdown: "third paper"},
	})
	graph.Edges = []Edge{{SourceID: rootID, TargetID: thirdID, Kind: "primary"}}

	// 跨分支可引用
	sources, err := ResolveExpressionCitations(graph, thirdID, []CitationStance{{SourceID: otherID, Version: 1, Stance: "doubt", Opinion: &opinion}}, bobID)
	if err != nil || len(sources) != 1 || sources[0].NodeID != otherID {
		t.Fatalf("cross-branch citation should succeed, sources=%+v err=%v", sources, err)
	}
	// 允许同时引用接续父节点
	parentSources, err := ResolveExpressionCitations(graph, thirdID, []CitationStance{{SourceID: rootID, Version: 2, Opinion: &opinion}}, bobID)
	if err != nil || len(parentSources) != 1 || parentSources[0].NodeID != rootID {
		t.Fatalf("primary parent should be citable, got sources=%+v err=%v", parentSources, err)
	}
	// 拒绝引用当前节点自身
	if _, err := ResolveExpressionCitations(graph, thirdID, []CitationStance{{SourceID: thirdID, Version: 1, Opinion: &opinion}}, bobID); err == nil {
		t.Fatal("self node must not be citable")
	}
	// 拒绝引用自身后代导致环路
	if _, err := ResolveExpressionCitations(graph, rootID, []CitationStance{{SourceID: thirdID, Version: 1, Opinion: &opinion}}, aliceID); err == nil {
		t.Fatal("descendant must not be citable to prevent cycles")
	}
}

func TestResolveCitationsRequiresNonEmptyExpression(t *testing.T) {
	opinion := "理由"
	graph := citationGraph()
	graph.Nodes[0].Expression.Markdown = "  "
	if _, err := ResolveCitations(graph, []CitationStance{{SourceID: rootID, Version: 2, Opinion: &opinion}}, bobID); err == nil || !strings.Contains(err.Error(), "非空") {
		t.Fatalf("empty expression should not be citable, got %v", err)
	}
}

func TestEditableNodeAllowsContinuedNodeWhileDeletableNodeRejectsIt(t *testing.T) {
	graph := citationGraph()
	graph.Edges = []Edge{{SourceID: rootID, TargetID: otherID, Kind: "primary"}}
	if _, err := EditableNode(graph, rootID, 2); err != nil {
		t.Fatalf("continued node should still allow editing expression: %v", err)
	}
	if _, err := DeletableNode(graph, rootID, 2); err == nil {
		t.Fatal("continued node should not be deletable")
	}
	if _, err := DeletableNode(graph, otherID, 1); err != nil {
		t.Fatalf("terminal node should be deletable: %v", err)
	}
}

func TestActionTitleUsesFirstLine(t *testing.T) {
	if got := actionTitle("第一行\n第二行"); got != "第一行" {
		t.Fatalf("title = %q", got)
	}
}

func TestCitationEdgeDoesNotCloseSourceForContinuation(t *testing.T) {
	graph := citationGraph()
	graph.Edges = []Edge{{SourceID: rootID, TargetID: otherID, Kind: "citation"}}
	if !terminal(graph, rootID) {
		t.Fatal("citation edge must not make the cited node non-terminal")
	}
	graph.Edges = append(graph.Edges, Edge{SourceID: rootID, TargetID: otherID, Kind: "primary"})
	if terminal(graph, rootID) {
		t.Fatal("primary child must close the source node")
	}
}
