package action

import "testing"

func TestRootFlagOnlyMarksFirstNode(t *testing.T) {
	if rootFlag(1) != 1 {
		t.Fatal("first node must be root")
	}
	for _, number := range []uint32{2, 5, 100} {
		if rootFlag(number) != 0 {
			t.Fatalf("independent paper #%d must not be root", number)
		}
	}
}
