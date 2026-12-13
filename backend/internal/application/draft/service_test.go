package draft

import (
	"testing"

	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

func TestValidateScope(t *testing.T) {
	graphID := id.New()
	nodeID := id.New()

	if err := validateScope(Scope{Type: "personal_action"}); err != nil {
		t.Fatalf("expected personal_action without graphUuid to be valid, got %v", err)
	}
	if err := validateScope(Scope{Type: "personal_action", GraphUUID: graphID}); err == nil {
		t.Fatalf("expected personal_action with graphUuid to be rejected")
	}
	if err := validateScope(Scope{Type: "expression", GraphUUID: graphID}); err != nil {
		t.Fatalf("expected expression with graphUuid to be valid, got %v", err)
	}
	if err := validateScope(Scope{Type: "expression", GraphUUID: graphID, NodeUUID: &nodeID}); err != nil {
		t.Fatalf("expected expression revising scope to be valid, got %v", err)
	}
	if err := validateScope(Scope{Type: "expression"}); err == nil {
		t.Fatalf("expected expression without graphUuid to be rejected")
	}
	if got := ScopeKey(Scope{Type: "personal_action"}); got != "personal_action:::" {
		t.Fatalf("unexpected personal_action scope key: %q", got)
	}
}
