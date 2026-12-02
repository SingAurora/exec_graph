package catalogue

import (
	"reflect"
	"testing"
)

func TestSplitSearchTerms(t *testing.T) {
	if got := splitSearchTerms("   "); got != nil {
		t.Fatalf("expected nil for whitespace input, got %v", got)
	}
	got := splitSearchTerms("  番茄   CHAO  番茄  chao ")
	want := []string{"番茄", "CHAO"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("expected %v, got %v", want, got)
	}
	capped := splitSearchTerms("1 2 3 4 5 6 7 8 9 10")
	if len(capped) != maxSearchTerms {
		t.Fatalf("expected %d terms, got %d", maxSearchTerms, len(capped))
	}
}

func TestEscapeLike(t *testing.T) {
	got := escapeLike(`a\b%c_d`)
	want := `a\\b\%c\_d`
	if got != want {
		t.Fatalf("expected %q, got %q", want, got)
	}
}
