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
