package action

import (
	"fmt"
	"strings"
	"testing"

	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
)

const (
	testImageOne = "11111111-1111-4111-8111-111111111111"
	testImageTwo = "22222222-2222-4222-8222-222222222222"
)

func TestValidateGenerationImagesMatchesBodyOrder(t *testing.T) {
	markdown := "正文\n\n![成品](asset:" + testImageOne + ")\n\n![过程](asset:" + testImageTwo + ")"
	images := []ImageInput{{AssetID: testImageOne, Alt: "成品"}, {AssetID: testImageTwo, Alt: "过程"}}
	if err := validateGenerationImages(markdown, images); err != nil {
		t.Fatal(err)
	}
	if err := validateGenerationImages(markdown, []ImageInput{{AssetID: testImageTwo, Alt: "过程"}, {AssetID: testImageOne, Alt: "成品"}}); err == nil {
		t.Fatal("图片顺序不一致被接受")
	}
	if err := validateGenerationImages(markdown, images[:1]); err == nil {
		t.Fatal("图片数量不一致被接受")
	}
}

func TestExtractActionImages(t *testing.T) {
	upper := strings.ToUpper(testImageOne)
	markdown := fmt.Sprintf("记录\n![ 现场图 ](asset:%s)\n![重复图](asset:%s)\n![](asset:%s)", upper, testImageOne, testImageTwo)
	images, err := extractActionImages(markdown)
	if err != nil {
		t.Fatalf("extractActionImages failed: %v", err)
	}
	if len(images) != 2 {
		t.Fatalf("expected 2 deduplicated images, got %d: %+v", len(images), images)
	}
	if images[0].AssetID != testImageOne || images[0].Alt != "现场图" {
		t.Fatalf("unexpected first image: %+v", images[0])
	}
	if images[1].AssetID != testImageTwo || images[1].Alt != "" {
		t.Fatalf("unexpected second image: %+v", images[1])
	}

	var over []string
	for i := 0; i <= constants.ActionImageLimit; i++ {
		over = append(over, fmt.Sprintf("![图%d](asset:%08d-1111-4111-8111-111111111111)", i, i+1))
	}
	if _, err := extractActionImages(strings.Join(over, "\n")); err == nil {
		t.Fatal("expected error when exceeding image limit")
	}
}
