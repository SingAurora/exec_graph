package generation

import "testing"

func TestDefaultPromptsExposeGenerationDirections(t *testing.T) {
	defaults := DefaultPrompts()
	if defaults.Action == "" || defaults.Expression == "" || defaults.Agreement == "" {
		t.Fatal("默认内容方向未完整返回")
	}
}
