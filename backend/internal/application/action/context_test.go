package action

import (
	"strings"
	"testing"
)

const (
	rootID  = "00000000-0000-4000-8000-000000000001"
	otherID = "00000000-0000-4000-8000-000000000002"
)

func citationGraph() Graph {
	return Graph{ID: "graph", Nodes: []Node{
		{ID: rootID, Version: 2, Level: 1, Objective: "root action", Expression: Document{ID: "root-expression", Markdown: "root paper"}, ExpressionStatus: "published"},
		{ID: otherID, Version: 1, Level: 1, Objective: "other action", Expression: Document{ID: "other-expression", Markdown: "other paper"}, ExpressionStatus: "published"},
	}, Edges: []Edge{{SourceID: rootID, TargetID: otherID, Kind: "citation"}}}
}

func createWith(sources []SourceVersion, citations []CitationStance) CreateActionInput {
	input := CreateActionInput{GraphID: "graph", MergedParentIDs: []string{}, SourceVersions: sources, Citations: citations}
	if len(sources) > 0 {
		input.ParentID = sources[0].NodeID
	}
	return input
}

func TestResolveSourcesIndependentPaper(t *testing.T) {
	sources, history, level, err := ResolveSources(citationGraph(), createWith([]SourceVersion{}, []CitationStance{}))
	if err != nil || len(sources) != 0 || history != 0 || level != 1 {
		t.Fatalf("independent paper: sources=%v history=%d level=%d err=%v", sources, history, level, err)
	}
}

func TestResolveSourcesDefaultsToAdoptWithSnapshot(t *testing.T) {
	sources, _, _, err := ResolveSources(citationGraph(), createWith(
		[]SourceVersion{{NodeID: rootID, Version: 2}},
		[]CitationStance{{SourceID: rootID}},
	))
	if err != nil || len(sources) != 1 {
		t.Fatalf("default citation: sources=%v err=%v", sources, err)
	}
	got := sources[0]
	if got.Stance != "adopt" || got.Reason != "" || got.Snapshot != "root action" || got.ExpressionText != "root paper" || got.Kind != "primary" {
		t.Fatalf("unexpected citation: %+v", got)
	}
}

func TestResolveSourcesRequiresReasonForDoubtAndReject(t *testing.T) {
	for _, stance := range []string{"doubt", "reject"} {
		_, _, _, err := ResolveSources(citationGraph(), createWith(
			[]SourceVersion{{NodeID: rootID, Version: 2}},
			[]CitationStance{{SourceID: rootID, Stance: stance}},
		))
		if err == nil || !strings.Contains(err.Error(), "理由") {
			t.Fatalf("%s without reason should fail, got %v", stance, err)
		}
		reason := "  because  "
		sources, _, _, err := ResolveSources(citationGraph(), createWith(
			[]SourceVersion{{NodeID: rootID, Version: 2}},
			[]CitationStance{{SourceID: rootID, Stance: stance, Reason: &reason}},
		))
		if err != nil || sources[0].Stance != stance || sources[0].Reason != "because" {
			t.Fatalf("%s with reason: %+v err=%v", stance, sources, err)
		}
	}
}

func TestResolveSourcesRejectsInvalidCitations(t *testing.T) {
	cases := []CreateActionInput{
		createWith([]SourceVersion{{NodeID: rootID, Version: 2}}, []CitationStance{{SourceID: rootID, Stance: "mention"}}),
		createWith([]SourceVersion{{NodeID: rootID, Version: 2}}, []CitationStance{{SourceID: otherID}}),
		createWith([]SourceVersion{{NodeID: rootID, Version: 1}}, []CitationStance{{SourceID: rootID}}),
		createWith([]SourceVersion{{NodeID: rootID, Version: 2}, {NodeID: rootID, Version: 2}}, []CitationStance{{SourceID: rootID}}),
	}
	for _, input := range cases {
		if _, _, _, err := ResolveSources(citationGraph(), input); err == nil {
			t.Fatalf("expected invalid citation for %+v", input)
		}
	}
}

func TestResolveSourcesSupportsAdditionalCitations(t *testing.T) {
	reason := "other branch is only comparison"
	input := CreateActionInput{
		GraphID: "graph", ParentID: rootID, MergedParentIDs: []string{otherID},
		SourceVersions: []SourceVersion{{NodeID: rootID, Version: 2}, {NodeID: otherID, Version: 1}},
		Citations:      []CitationStance{{SourceID: rootID}, {SourceID: otherID, Stance: "doubt", Reason: &reason}},
	}
	sources, _, _, err := ResolveSources(citationGraph(), input)
	if err != nil || len(sources) != 2 {
		t.Fatalf("additional citation: %+v err=%v", sources, err)
	}
	if sources[0].Kind != "primary" || sources[0].Stance != "adopt" || sources[1].Kind != "citation" || sources[1].Stance != "doubt" || sources[1].Reason != reason {
		t.Fatalf("unexpected sources: %+v", sources)
	}
}

func TestResolveSourcesRequiresPublishedExpression(t *testing.T) {
	graph := citationGraph()
	graph.Nodes[0].ExpressionStatus = "draft"
	_, _, _, err := ResolveSources(graph, createWith(
		[]SourceVersion{{NodeID: rootID, Version: 2}},
		[]CitationStance{{SourceID: rootID}},
	))
	if err == nil || !strings.Contains(err.Error(), "表达尚未发布") {
		t.Fatalf("draft expression should not be citable, got %v", err)
	}
}
