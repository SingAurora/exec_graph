package graph

import (
	"strings"
	"testing"
)

func TestValidTextLimits(t *testing.T) {
	if !validText(" 标题 ", "") {
		t.Fatal("普通标题应通过")
	}
	if !validText(strings.Repeat("a", 64), strings.Repeat("b", 256)) {
		t.Fatal("64 字标题和 256 字简介应通过")
	}
	if !validText("  "+strings.Repeat("a", 64)+"  ", "") {
		t.Fatal("首尾空白不应计入标题长度")
	}
	if validText(strings.Repeat("a", 65), "") {
		t.Fatal("65 字标题应被拒绝")
	}
	if validText("标题", strings.Repeat("b", 257)) {
		t.Fatal("257 字简介应被拒绝")
	}
	if validText("   ", "") {
		t.Fatal("纯空白标题应被拒绝")
	}
}
