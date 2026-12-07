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

func TestResolveCitationsRejectsOwnAndInvalidCitations(t *testing.T) {
	opinion := "理由"
	cases := []struct {
		name  string
		actor string
		cites []CitationStance
	}{
		{"own expression", aliceID, []CitationStance{{SourceID: rootID, Version: 2, Opinion: &opinion}}},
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
	if _, hasParent, err := ResolveParent(Graph{ID: "empty"}, "", 0, nil); err != nil || hasParent {
		t.Fatalf("empty graph root create should succeed, hasParent=%v err=%v", hasParent, err)
	}
	graph := citationGraph()
	if _, _, err := ResolveParent(graph, "", 0, nil); err == nil {
		t.Fatal("non-empty graph without parent should fail")
	}
	// 非终端节点也允许分叉接续。
	graph.Edges = []Edge{{SourceID: rootID, TargetID: otherID, Kind: "primary"}}
	parent, hasParent, err := ResolveParent(graph, rootID, 2, nil)
	if err != nil || !hasParent || parent.ID != rootID {
		t.Fatalf("continued node should allow branching continuation, got parent=%+v hasParent=%v err=%v", parent, hasParent, err)
	}
	if _, _, err := ResolveParent(graph, rootID, 1, nil); err == nil {
		t.Fatal("stale parent version should fail")
	}
	opinion := "重复引用"
	if _, _, err := ResolveParent(graph, rootID, 2, []CitationStance{{SourceID: rootID, Version: 2, Opinion: &opinion}}); err == nil {
		t.Fatal("parent also cited as citation source should fail")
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
