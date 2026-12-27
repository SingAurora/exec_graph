package storage

import (
	"container/list"
	"context"
	"sync"
)

type cacheEntry struct {
	key  string
	data []byte
}

// byteCache 是按总字节容量控制的线程安全 LRU 热图缓存。
type byteCache struct {
	mu           sync.Mutex
	maxBytes     int
	maxItemBytes int
	usedBytes    int
	items        map[string]*list.Element
	order        *list.List
}

func newByteCache(maxBytes, maxItemBytes int) *byteCache {
	if maxBytes <= 0 || maxItemBytes <= 0 {
		return nil
	}
	return &byteCache{
		maxBytes:     maxBytes,
		maxItemBytes: maxItemBytes,
		items:        make(map[string]*list.Element),
		order:        list.New(),
	}
}

func (c *byteCache) Get(key string) ([]byte, bool) {
	if c == nil {
		return nil, false
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	elem, ok := c.items[key]
	if !ok {
		return nil, false
	}
	c.order.MoveToFront(elem)
	return elem.Value.(*cacheEntry).data, true
}

func (c *byteCache) Set(key string, data []byte) {
	if c == nil || len(data) == 0 || len(data) > c.maxItemBytes || len(data) > c.maxBytes {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if elem, ok := c.items[key]; ok {
		entry := elem.Value.(*cacheEntry)
		c.usedBytes += len(data) - len(entry.data)
		entry.data = data
		c.order.MoveToFront(elem)
	} else {
		entry := &cacheEntry{key: key, data: data}
		elem := c.order.PushFront(entry)
		c.items[key] = elem
		c.usedBytes += len(data)
	}
	for c.usedBytes > c.maxBytes {
		tail := c.order.Back()
		if tail == nil {
			break
		}
		entry := c.order.Remove(tail).(*cacheEntry)
		delete(c.items, entry.key)
		c.usedBytes -= len(entry.data)
	}
}

func (c *byteCache) Delete(key string) {
	if c == nil {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	elem, ok := c.items[key]
	if !ok {
		return
	}
	entry := c.order.Remove(elem).(*cacheEntry)
	delete(c.items, entry.key)
	c.usedBytes -= len(entry.data)
}

type flightCall struct {
	done chan struct{}
	val  []byte
	err  error
}

// flightGroup 合并同一对象键的并发回源请求，避免冷图并发击穿 COS。
type flightGroup struct {
	mu    sync.Mutex
	calls map[string]*flightCall
}

func (g *flightGroup) Do(ctx context.Context, key string, fn func() ([]byte, error)) ([]byte, error) {
	g.mu.Lock()
	if g.calls == nil {
		g.calls = make(map[string]*flightCall)
	}
	if call, ok := g.calls[key]; ok {
		g.mu.Unlock()
		select {
		case <-call.done:
			return call.val, call.err
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
	call := &flightCall{done: make(chan struct{})}
	g.calls[key] = call
	g.mu.Unlock()

	go func() {
		defer func() {
			g.mu.Lock()
			delete(g.calls, key)
			g.mu.Unlock()
			close(call.done)
		}()
		call.val, call.err = fn()
	}()

	select {
	case <-call.done:
		return call.val, call.err
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}
