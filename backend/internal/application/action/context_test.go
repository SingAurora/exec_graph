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
		{ID: rootID, AuthorID: aliceID, Version: 2, Level: 1, Objective: "root action", Expression: Document{ID: "root-expression", Markdown: "root paper"}, ExpressionStatus: "published"},
		{ID: otherID, AuthorID: aliceID, Version: 1, Level: 1, Objective: "other action", Expression: Document{ID: "other-expression", Markdown: "other paper"}, ExpressionStatus: "published"},
	}}
}

func TestResolveCitationsDefaultsToAdoptWithExpressionSnapshot(t *testing.T) {
	sources, err := ResolveCitations(citationGraph(), []CitationStance{{SourceID: rootID, Version: 2}}, bobID)
	if err != nil || len(sources) != 1 {
		t.Fatalf("default citation: sources=%v err=%v", sources, err)
	}
	got := sources[0]
	if got.Stance != "adopt" || got.Opinion != "" || got.Snapshot != "root paper" || got.Kind != "citation" || got.ExpressionID != "root-expression" {
		t.Fatalf("unexpected citation: %+v", got)
	}
}

func TestResolveCitationsRequiresOpinionForDoubtAndReject(t *testing.T) {
	for _, stance := range []string{"doubt", "reject"} {
		_, err := ResolveCitations(citationGraph(), []CitationStance{{SourceID: rootID, Version: 2, Stance: stance}}, bobID)
		if err == nil || !strings.Contains(err.Error(), "观点") {
			t.Fatalf("%s without opinion should fail, got %v", stance, err)
		}
		opinion := "  because  "
		sources, err := ResolveCitations(citationGraph(), []CitationStance{{SourceID: rootID, Version: 2, Stance: stance, Opinion: &opinion}}, bobID)
		if err != nil || sources[0].Stance != stance || sources[0].Opinion != "because" {
			t.Fatalf("%s with opinion: %+v err=%v", stance, sources, err)
		}
	}
}

func TestResolveCitationsRejectsOwnAndInvalidCitations(t *testing.T) {
	cases := []struct {
		name  string
		actor string
		cites []CitationStance
	}{
		{"own expression", aliceID, []CitationStance{{SourceID: rootID, Version: 2}}},
		{"invalid stance", bobID, []CitationStance{{SourceID: rootID, Version: 2, Stance: "mention"}}},
		{"unknown source", bobID, []CitationStance{{SourceID: "00000000-0000-4000-8000-0000000000ff", Version: 1}}},
		{"stale version", bobID, []CitationStance{{SourceID: rootID, Version: 1}}},
		{"duplicate", bobID, []CitationStance{{SourceID: rootID, Version: 2}, {SourceID: rootID, Version: 2}}},
		{"zero version", bobID, []CitationStance{{SourceID: rootID}}},
	}
	for _, tc := range cases {
		if _, err := ResolveCitations(citationGraph(), tc.cites, tc.actor); err == nil {
			t.Fatalf("%s should fail", tc.name)
		}
	}
}

func TestResolveCitationsRequiresPublishedNonEmptyExpression(t *testing.T) {
	graph := citationGraph()
	graph.Nodes[0].ExpressionStatus = "draft"
	if _, err := ResolveCitations(graph, []CitationStance{{SourceID: rootID, Version: 2}}, bobID); err == nil || !strings.Contains(err.Error(), "已发布") {
		t.Fatalf("draft expression should not be citable, got %v", err)
	}
	graph = citationGraph()
	graph.Nodes[0].Expression.Markdown = "  "
	if _, err := ResolveCitations(graph, []CitationStance{{SourceID: rootID, Version: 2}}, bobID); err == nil || !strings.Contains(err.Error(), "已发布") {
		t.Fatalf("empty expression should not be citable, got %v", err)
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
