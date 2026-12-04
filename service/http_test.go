package service

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
)

func TestIOCopyBytesGracefullyFiltersUpstreamHeaders(t *testing.T) {
	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", nil)
	c.Header(common.RequestIdKey, "gateway-id")
	c.Header("X-New-Api-Version", "gateway-version")
	c.Header("X-Content-Type-Options", "nosniff")
	c.Header("Access-Control-Allow-Origin", "*")
	src := &http.Response{
		StatusCode: http.StatusOK,
		Header: http.Header{
			"Content-Type":                {"application/json"},
			"Content-Length":              {"999"},
			"X-OneAPI-Request-ID":         {"private-upstream-id"},
			"X-New-Api-Version":           {"upstream-version"},
			"X-Content-Type-Options":      {"upstream-value"},
			"Access-Control-Allow-Origin": {"https://upstream.example"},
			"Trace-Id":                    {"upstream-trace"},
			"Cf-Ray":                      {"upstream-ray"},
			"Server":                      {"upstream-server"},
			"Via":                         {"upstream-proxy"},
			"Set-Cookie":                  {"upstream-cookie=1"},
			"X-Custom-Upstream":           {"https://upstream.example"},
		},
	}
	body := `{"ok":true}`
	IOCopyBytesGracefully(c, src, []byte(body))

	assert.Equal(t, http.StatusOK, recorder.Code)
	assert.Equal(t, body, recorder.Body.String())
	assert.Equal(t, http.Header{
		"Content-Type":                {"application/json"},
		"Content-Length":              {"11"},
		"X-Oneapi-Request-Id":         {"gateway-id"},
		"X-New-Api-Version":           {"gateway-version"},
		"X-Content-Type-Options":      {"nosniff"},
		"Access-Control-Allow-Origin": {"*"},
	}, recorder.Result().Header)
	assert.Equal(t, "private-upstream-id", c.GetString(common.UpstreamRequestIdKey))
}

func TestShouldCopyUpstreamHeaderRetainsClientMetadata(t *testing.T) {
	for _, name := range []string{
		"cOnTeNt-TyPe", "Content-Language", "Content-Disposition",
		"Content-Range", "Accept-Ranges", "Retry-After", "X-Reasoning-Included", "X-Codex-Turn-State",
	} {
		assert.True(t, ShouldCopyUpstreamHeader(nil, name, []string{"value"}), name)
	}
	assert.False(t, ShouldCopyUpstreamHeader(nil, "Content-Encoding", []string{"gzip"}))
	assert.False(t, ShouldCopyUpstreamHeader(nil, "Content-Type", nil))
}
