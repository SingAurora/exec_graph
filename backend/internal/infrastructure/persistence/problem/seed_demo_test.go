package problem

import (
	"testing"
	"unicode/utf8"
)

func TestBuildDemoProblemSpecsConstraints(t *testing.T) {
	specs := buildDemoProblemSpecs()
	if len(specs) == 0 {
		t.Fatal("期望至少包含一条演示问题")
	}

	seenProblemAlias := map[string]bool{}
	seenAnswerAlias := map[string]bool{}
	hasEmpty := false
	hasMultiGen := false
	hasNonBestAccepted := false
	nodeProblems := map[string]int{}

	for _, spec := range specs {
		if seenProblemAlias[spec.Alias] {
			t.Fatalf("重复的问题别名: %s", spec.Alias)
		}
		seenProblemAlias[spec.Alias] = true

		if n := utf8.RuneCountInString(spec.Title); n == 0 || n > 64 {
			t.Fatalf("问题标题长度越界 (%s): %d", spec.Alias, n)
		}
		if spec.CitationRule != "cite_best" && spec.CitationRule != "cite_latest" && spec.CitationRule != "open" {
			t.Fatalf("非法引用规则 (%s): %s", spec.Alias, spec.CitationRule)
		}
		if len(spec.Answers) == 0 {
			hasEmpty = true
			continue
		}
		for _, ans := range spec.Answers {
			if seenAnswerAlias[ans.Alias] {
				t.Fatalf("重复的回答别名: %s", ans.Alias)
			}
			seenAnswerAlias[ans.Alias] = true
			if n := utf8.RuneCountInString(ans.ReviewSummary); n == 0 || n > 500 {
				t.Fatalf("评审摘要长度越界 (%s): %d", ans.Alias, n)
			}
			if ans.BestGeneration > 1 {
				hasMultiGen = true
			}
			if !ans.IsBest {
				hasNonBestAccepted = true
			}
			nodeProblems[ans.NodeUUID]++
		}
	}

	hasMultiProblemNode := false
	for _, count := range nodeProblems {
		if count > 1 {
			hasMultiProblemNode = true
			break
		}
	}

	if !hasEmpty || !hasMultiGen || !hasNonBestAccepted || !hasMultiProblemNode {
		t.Fatalf("演示数据集未完整覆盖全部状态: empty=%v multiGen=%v nonBest=%v multiProblemNode=%v", hasEmpty, hasMultiGen, hasNonBestAccepted, hasMultiProblemNode)
	}
}
