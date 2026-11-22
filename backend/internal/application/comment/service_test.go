package comment

import (
	"context"
	"strings"
	"testing"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
)

func TestCreateValidatesCommentBody(t *testing.T) {
	service := New(nil)
	actor := identity.Actor{UserID: "11111111-1111-4111-8111-111111111111"}
	base := CreateInput{ExpressionNodeUUID: "22222222-2222-4222-8222-222222222222"}
	for _, body := range []string{"", "   ", strings.Repeat("字", 501)} {
		if _, err := service.Create(context.Background(), actor, CreateInput{ExpressionNodeUUID: base.ExpressionNodeUUID, Body: body}); err == nil {
			t.Fatalf("非法评论应被拒绝: %q", body)
		}
	}
}

func TestDeleteRequiresCommentUUID(t *testing.T) {
	if err := New(nil).Delete(context.Background(), identity.Actor{}, DeleteInput{}); err == nil {
		t.Fatal("缺少评论标识应被拒绝")
	}
}
