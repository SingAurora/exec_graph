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
	}, Edges: []Edge{{SourceID: rootID, TargetID: otherID, Kind: "citation"}}}
}

func citedWith(sources []SourceVersion, citations []CitationStance) CreateActionInput {
	ids := make([]string, 0, len(sources))
	for _, source := range sources {
		ids = append(ids, source.NodeID)
	}
	return CreateActionInput{GraphID: "graph", MergedParentIDs: ids, SourceVersions: sources, Citations: citations}
}

func TestResolveSourcesIndependentPaper(t *testing.T) {
	sources, history, level, err := ResolveSources(citationGraph(), CreateActionInput{GraphID: "graph", MergedParentIDs: []string{}, SourceVersions: []SourceVersion{}, Citations: []CitationStance{}}, bobID)
	if err != nil || len(sources) != 0 || history != 0 || level != 1 {
		t.Fatalf("independent paper: sources=%v history=%d level=%d err=%v", sources, history, level, err)
	}
}

func TestResolveSourcesDefaultsToAdoptWithExpressionSnapshot(t *testing.T) {
	sources, _, _, err := ResolveSources(citationGraph(), citedWith(
		[]SourceVersion{{NodeID: rootID, Version: 2}},
		[]CitationStance{{SourceID: rootID}},
	), bobID)
	if err != nil || len(sources) != 1 {
		t.Fatalf("default citation: sources=%v err=%v", sources, err)
	}
	got := sources[0]
	if got.Stance != "adopt" || got.Opinion != "" || got.Snapshot != "root paper" || got.ExpressionText != "root paper" || got.Kind != "citation" || got.ExpressionID != "root-expression" {
		t.Fatalf("unexpected citation: %+v", got)
	}
}

func TestResolveSourcesRequiresOpinionForDoubtAndReject(t *testing.T) {
	for _, stance := range []string{"doubt", "reject"} {
		_, _, _, err := ResolveSources(citationGraph(), citedWith(
			[]SourceVersion{{NodeID: rootID, Version: 2}},
			[]CitationStance{{SourceID: rootID, Stance: stance}},
		), bobID)
		if err == nil || !strings.Contains(err.Error(), "观点") {
			t.Fatalf("%s without opinion should fail, got %v", stance, err)
		}
		opinion := "  because  "
		sources, _, _, err := ResolveSources(citationGraph(), citedWith(
			[]SourceVersion{{NodeID: rootID, Version: 2}},
			[]CitationStance{{SourceID: rootID, Stance: stance, Opinion: &opinion}},
		), bobID)
		if err != nil || sources[0].Stance != stance || sources[0].Opinion != "because" {
			t.Fatalf("%s with opinion: %+v err=%v", stance, sources, err)
		}
	}
}

func TestResolveSourcesRejectsOwnAndInvalidCitations(t *testing.T) {
	cases := []struct {
		name  string
		actor string
		input CreateActionInput
	}{
		{"own expression", aliceID, citedWith([]SourceVersion{{NodeID: rootID, Version: 2}}, []CitationStance{{SourceID: rootID}})},
		{"invalid stance", bobID, citedWith([]SourceVersion{{NodeID: rootID, Version: 2}}, []CitationStance{{SourceID: rootID, Stance: "mention"}})},
		{"unknown citation", bobID, citedWith([]SourceVersion{{NodeID: rootID, Version: 2}}, []CitationStance{{SourceID: otherID}})},
		{"stale version", bobID, citedWith([]SourceVersion{{NodeID: rootID, Version: 1}}, []CitationStance{{SourceID: rootID}})},
		{"duplicate source", bobID, citedWith([]SourceVersion{{NodeID: rootID, Version: 2}, {NodeID: rootID, Version: 2}}, []CitationStance{{SourceID: rootID}})},
	}
	for _, tc := range cases {
		if _, _, _, err := ResolveSources(citationGraph(), tc.input, tc.actor); err == nil {
			t.Fatalf("%s should fail", tc.name)
		}
	}
}

func TestResolveSourcesSupportsLineageAndAdditionalCitations(t *testing.T) {
	opinion := "other branch is only comparison"
	input := CreateActionInput{
		GraphID: "graph", ParentID: rootID, MergedParentIDs: []string{otherID},
		SourceVersions: []SourceVersion{{NodeID: rootID, Version: 2}, {NodeID: otherID, Version: 1}},
		Citations:      []CitationStance{{SourceID: otherID, Stance: "doubt", Opinion: &opinion}},
	}
	sources, _, _, err := ResolveSources(citationGraph(), input, bobID)
	if err != nil || len(sources) != 2 {
		t.Fatalf("additional citation: %+v err=%v", sources, err)
	}
	if sources[0].Kind != "primary" || sources[0].Stance != "adopt" || sources[1].Kind != "citation" || sources[1].Stance != "doubt" || sources[1].Opinion != opinion {
		t.Fatalf("unexpected sources: %+v", sources)
	}
}

func TestResolveSourcesRequiresPublishedNonEmptyExpression(t *testing.T) {
	graph := citationGraph()
	graph.Nodes[0].ExpressionStatus = "draft"
	_, _, _, err := ResolveSources(graph, citedWith(
		[]SourceVersion{{NodeID: rootID, Version: 2}},
		[]CitationStance{{SourceID: rootID}},
	), bobID)
	if err == nil || !strings.Contains(err.Error(), "表达尚未发布") {
		t.Fatalf("draft expression should not be citable, got %v", err)
	}
	graph = citationGraph()
	graph.Nodes[0].Expression.Markdown = "  "
	_, _, _, err = ResolveSources(graph, citedWith(
		[]SourceVersion{{NodeID: rootID, Version: 2}},
		[]CitationStance{{SourceID: rootID}},
	), bobID)
	if err == nil || !strings.Contains(err.Error(), "空表达") {
		t.Fatalf("empty expression should not be citable, got %v", err)
	}
}
