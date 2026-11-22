package action

import (
	"strings"
	"testing"
)

func TestExpressionTitleFromMarkdown(t *testing.T) {
	if got := expressionTitle("# 我的攻略\n\n第二阶段留爆发。"); got != "我的攻略" {
		t.Fatalf("表达标题应取首个非空行: %q", got)
	}
	if got := expressionTitle("**攻略**\n正文"); got != "攻略" {
		t.Fatalf("表达标题应去掉 Markdown 强调: %q", got)
	}
	if got := expressionTitle(strings.Repeat("字", 40)); len([]rune(got)) != 32 {
		t.Fatalf("表达标题应截断到 32 字: %d", len([]rune(got)))
	}
	if got := expressionTitle("\n\n"); got != "" {
		t.Fatalf("空表达不应生成标题: %q", got)
	}
}
