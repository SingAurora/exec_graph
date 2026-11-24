package graph

import (
	"strings"
	"testing"
)

func TestValidTextLimits(t *testing.T) {
	if !validText(" 标题 ", "") {
		t.Fatal("普通标题应通过")
	}
	if !validText(strings.Repeat("a", 32), strings.Repeat("b", 512)) {
		t.Fatal("32 字标题和 512 字简介应通过")
	}
	if !validText("  "+strings.Repeat("a", 32)+"  ", "") {
		t.Fatal("首尾空白不应计入标题长度")
	}
	if validText(strings.Repeat("a", 33), "") {
		t.Fatal("33 字标题应被拒绝")
	}
	if validText("标题", strings.Repeat("b", 513)) {
		t.Fatal("513 字简介应被拒绝")
	}
	if validText("   ", "") {
		t.Fatal("纯空白标题应被拒绝")
	}
}

func TestNormalizePrompt(t *testing.T) {
	if value, ok := normalizePrompt(nil); !ok || value != nil {
		t.Fatal("未提交提示词应保持不修改")
	}
	if value, ok := normalizePrompt(ptr("  只记录实际发生的事  ")); !ok || value == nil || *value != "只记录实际发生的事" {
		t.Fatal("提示词应去除首尾空白")
	}
	if _, ok := normalizePrompt(ptr(strings.Repeat("字", 4001))); ok {
		t.Fatal("超长提示词应被拒绝")
	}
}

func ptr(value string) *string { return &value }
