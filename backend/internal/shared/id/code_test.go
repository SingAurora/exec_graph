package id

import (
	"strings"
	"testing"
	"unicode"
)

func TestNewNodeCodeHasMixedCharacterClasses(t *testing.T) {
	for i := 0; i < 200; i++ {
		code, err := NewNodeCode()
		if err != nil {
			t.Fatal(err)
		}
		if len(code) != 6 {
			t.Fatalf("code length = %d", len(code))
		}
		var upper, lower, digit bool
		for _, r := range code {
			upper = upper || unicode.IsUpper(r)
			lower = lower || unicode.IsLower(r)
			digit = digit || unicode.IsDigit(r)
		}
		if !upper || !lower || !digit || strings.ContainsAny(code, " \t\n") {
			t.Fatalf("invalid mixed code %q", code)
		}
	}
}
