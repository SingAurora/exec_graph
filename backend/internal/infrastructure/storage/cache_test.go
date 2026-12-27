package storage

import (
	"context"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestByteCacheLRUEvictionAndLimits(t *testing.T) {
	cache := newByteCache(10, 6)
	cache.Set("a", []byte("1234"))
	cache.Set("b", []byte("5678"))
	if got, ok := cache.Get("a"); !ok || string(got) != "1234" {
		t.Fatalf("expected cache hit for a, got %q (%v)", got, ok)
	}
	// 此时 a 为最新，b 为最旧；写入 c(4字节) 应淘汰 b 而保留 a。
	cache.Set("c", []byte("9012"))
	if _, ok := cache.Get("b"); ok {
		t.Fatalf("expected b to be evicted")
	}
	if _, ok := cache.Get("a"); !ok {
		t.Fatalf("expected a to remain cached")
	}
	if _, ok := cache.Get("c"); !ok {
		t.Fatalf("expected c to be cached")
	}

	// 超过单图上限的对象不进入缓存。
	cache.Set("oversize", []byte("1234567"))
	if _, ok := cache.Get("oversize"); ok {
		t.Fatalf("expected oversized item not to be cached")
	}

	cache.Delete("a")
	if _, ok := cache.Get("a"); ok {
		t.Fatalf("expected deleted item a to be absent")
	}
}

func TestObjectsReadCacheAndSingleflight(t *testing.T) {
	var fetches atomic.Int32
	key := "exec-graph/v1/media/11111111-1111-4111-8111-111111111111.png"
	objects := &Objects{
		prefix: "exec-graph/v1/media/",
		cache:  newByteCache(1024, 512),
		fetcher: func(ctx context.Context, gotKey string) ([]byte, error) {
			fetches.Add(1)
			time.Sleep(30 * time.Millisecond)
			return []byte("png-bytes:" + gotKey), nil
		},
	}

	const workers = 16
	var wg sync.WaitGroup
	errs := make(chan error, workers)
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			body, err := objects.Read(context.Background(), key)
			if err != nil {
				errs <- err
				return
			}
			if string(body) != "png-bytes:"+key {
				errs <- context.DeadlineExceeded
			}
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatalf("concurrent read failed: %v", err)
	}
	if got := fetches.Load(); got != 1 {
		t.Fatalf("expected exactly 1 upstream fetch for concurrent reads, got %d", got)
	}

	// 再次读取应直接命中热图缓存，不再回源。
	if _, err := objects.Read(context.Background(), key); err != nil {
		t.Fatalf("cached read failed: %v", err)
	}
	if got := fetches.Load(); got != 1 {
		t.Fatalf("expected cached read not to fetch upstream, got %d", got)
	}
}
