package id

import "testing"

func TestFormatAndParseCode(t *testing.T) {
	if got := FormatCode('E', 38); got != "E38" {
		t.Fatalf("unexpected format: %s", got)
	}
	if got := FormatCode('A', 0); got != "" {
		t.Fatalf("expected empty for 0, got %s", got)
	}

	for _, tc := range []struct {
		prefix byte
		raw    string
		want   uint64
		ok     bool
	}{
		{'E', "E38", 38, true},
		{'E', " e38 ", 38, true},
		{'E', "#E102", 102, true},
		{'A', "A12", 12, true},
		{'A', "E12", 0, false},
		{'E', "E0", 0, false},
		{'E', "E01", 0, false},
		{'E', "E12a", 0, false},
		{'E', "", 0, false},
	} {
		got, ok := ParseCode(tc.prefix, tc.raw)
		if ok != tc.ok || got != tc.want {
			t.Fatalf("ParseCode(%c, %q) = (%d, %v), want (%d, %v)", tc.prefix, tc.raw, got, ok, tc.want, tc.ok)
		}
	}
}
