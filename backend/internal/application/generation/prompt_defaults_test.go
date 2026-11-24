package generation

import (
	"strings"
	"testing"
)

func TestDefaultPromptsExposeGenerationDirection(t *testing.T) {
	defaults := DefaultPrompts()
	if defaults.Action == "" || defaults.Expression == "" || defaults.Agreement == "" {
		t.Fatal("默认提示词未完整返回")
	}
	if !strings.Contains(defaults.Action, "行动说明") || !strings.Contains(defaults.Expression, "引用表达") || !strings.Contains(defaults.Agreement, "回应表达") {
		t.Fatal("默认提示词没有区分行动、表达和约定的语义")
	}
}
