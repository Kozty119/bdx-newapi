package channel

import (
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	common2 "github.com/QuantumNous/new-api/common"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/relaykit/dto"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

type mediaInlineStubAdaptor struct {
	upstreamURL string
}

func (a *mediaInlineStubAdaptor) Init(*relaycommon.RelayInfo) {}
func (a *mediaInlineStubAdaptor) GetRequestURL(*relaycommon.RelayInfo) (string, error) {
	return a.upstreamURL, nil
}
func (a *mediaInlineStubAdaptor) SetupRequestHeader(*gin.Context, *http.Header, *relaycommon.RelayInfo) error {
	return nil
}
func (a *mediaInlineStubAdaptor) ConvertOpenAIRequest(*gin.Context, *relaycommon.RelayInfo, *dto.GeneralOpenAIRequest) (any, error) {
	return nil, nil
}
func (a *mediaInlineStubAdaptor) ConvertRerankRequest(*gin.Context, int, dto.RerankRequest) (any, error) {
	return nil, nil
}
func (a *mediaInlineStubAdaptor) ConvertEmbeddingRequest(*gin.Context, *relaycommon.RelayInfo, dto.EmbeddingRequest) (any, error) {
	return nil, nil
}
func (a *mediaInlineStubAdaptor) ConvertAudioRequest(*gin.Context, *relaycommon.RelayInfo, dto.AudioRequest) (io.Reader, error) {
	return nil, nil
}
func (a *mediaInlineStubAdaptor) ConvertImageRequest(*gin.Context, *relaycommon.RelayInfo, dto.ImageRequest) (any, error) {
	return nil, nil
}
func (a *mediaInlineStubAdaptor) ConvertOpenAIResponsesRequest(*gin.Context, *relaycommon.RelayInfo, dto.OpenAIResponsesRequest) (any, error) {
	return nil, nil
}
func (a *mediaInlineStubAdaptor) DoRequest(*gin.Context, *relaycommon.RelayInfo, io.Reader) (any, error) {
	return nil, nil
}
func (a *mediaInlineStubAdaptor) DoResponse(*gin.Context, *http.Response, *relaycommon.RelayInfo) (any, *types.NewAPIError) {
	return nil, nil
}
func (a *mediaInlineStubAdaptor) GetModelList() []string { return nil }
func (a *mediaInlineStubAdaptor) GetChannelName() string { return "stub" }
func (a *mediaInlineStubAdaptor) ConvertClaudeRequest(*gin.Context, *relaycommon.RelayInfo, *dto.ClaudeRequest) (any, error) {
	return nil, nil
}
func (a *mediaInlineStubAdaptor) ConvertGeminiRequest(*gin.Context, *relaycommon.RelayInfo, *dto.GeminiChatRequest) (any, error) {
	return nil, nil
}

func stubExternalMediaResolver(t *testing.T, fn externalMediaResolver) {
	t.Helper()
	prev := resolveExternalMedia
	resolveExternalMedia = fn
	t.Cleanup(func() {
		resolveExternalMedia = prev
	})
}

func setInlineExternalMediaEnabled(t *testing.T, enabled bool) {
	t.Helper()
	prev := common2.InlineExternalMediaURL
	common2.InlineExternalMediaURL = enabled
	t.Cleanup(func() {
		common2.InlineExternalMediaURL = prev
	})
}

func TestInlineExternalMediaURLsInJSON_OpenAIChatAndResponses(t *testing.T) {
	setInlineExternalMediaEnabled(t, true)
	stubExternalMediaResolver(t, func(_ *gin.Context, rawURL string) (string, string, error) {
		switch rawURL {
		case "https://oob.example/pic.png":
			return "UE5H", "image/png", nil
		case "https://oob.example/vid.mp4":
			return "TVA0", "video/mp4", nil
		case "https://oob.example/aud.mp3":
			return "TVAz", "audio/mpeg", nil
		case "https://oob.example/doc.pdf":
			return "UERG", "application/pdf", nil
		case "https://oob.example/report.txt":
			return "VFhU", "text/plain", nil
		default:
			return "", "", errors.New("unexpected url: " + rawURL)
		}
	})

	input := `{
		"model": "gpt-4o",
		"messages": [{
			"role": "user",
			"content": [
				{"type": "image_url", "image_url": {"url": "https://oob.example/pic.png", "detail": "high"}},
				{"type": "image_url", "image_url": "https://oob.example/pic.png"},
				{"type": "video_url", "video_url": {"url": "https://oob.example/vid.mp4"}},
				{"type": "audio_url", "audio_url": {"url": "https://oob.example/aud.mp3"}},
				{"type": "file", "file": {"file_url": "https://oob.example/doc.pdf"}},
				{"type": "input_file", "file_data": "https://oob.example/report.txt"}
			]
		}],
		"input": [
			{"type": "input_image", "image_url": "https://oob.example/pic.png"},
			{"type": "input_image", "image_url": {"url": "https://oob.example/pic.png"}},
			{"type": "input_file", "file_url": "https://oob.example/doc.pdf", "filename": "custom.pdf"}
		]
	}`

	out, modified, err := InlineExternalMediaURLsInJSON(nil, []byte(input))
	require.NoError(t, err)
	require.True(t, modified)

	var parsed map[string]any
	require.NoError(t, common2.Unmarshal(out, &parsed))

	msgs := parsed["messages"].([]any)
	content := msgs[0].(map[string]any)["content"].([]any)

	assert.Equal(t, "data:image/png;base64,UE5H", content[0].(map[string]any)["image_url"].(map[string]any)["url"])
	assert.Equal(t, "high", content[0].(map[string]any)["image_url"].(map[string]any)["detail"])
	assert.Equal(t, "data:image/png;base64,UE5H", content[1].(map[string]any)["image_url"])
	assert.Equal(t, "data:video/mp4;base64,TVA0", content[2].(map[string]any)["video_url"].(map[string]any)["url"])
	assert.Equal(t, "data:audio/mpeg;base64,TVAz", content[3].(map[string]any)["audio_url"].(map[string]any)["url"])

	chatFile := content[4].(map[string]any)["file"].(map[string]any)
	assert.Nil(t, chatFile["file_url"])
	assert.Equal(t, "data:application/pdf;base64,UERG", chatFile["file_data"])
	assert.Equal(t, "doc.pdf", chatFile["filename"])

	inputFile := content[5].(map[string]any)
	assert.Equal(t, "data:text/plain;base64,VFhU", inputFile["file_data"])
	assert.Equal(t, "report.txt", inputFile["filename"])

	respInput := parsed["input"].([]any)
	assert.Equal(t, "data:image/png;base64,UE5H", respInput[0].(map[string]any)["image_url"])
	assert.Equal(t, "data:image/png;base64,UE5H", respInput[1].(map[string]any)["image_url"].(map[string]any)["url"])
	respFile := respInput[2].(map[string]any)
	assert.Nil(t, respFile["file_url"])
	assert.Equal(t, "data:application/pdf;base64,UERG", respFile["file_data"])
	assert.Equal(t, "custom.pdf", respFile["filename"])
}

func TestInlineExternalMediaURLsInJSON_ClaudeGeminiAndTopLevelImage(t *testing.T) {
	setInlineExternalMediaEnabled(t, true)
	stubExternalMediaResolver(t, func(_ *gin.Context, rawURL string) (string, string, error) {
		return "QUJD", "image/jpeg", nil
	})

	claudeBody := `{
		"model": "claude-3-7-sonnet",
		"messages": [{
			"role": "user",
			"content": [{"type": "image", "source": {"type": "url", "url": "https://oob.example/a.jpg"}}]
		}]
	}`
	claudeOut, modified, err := InlineExternalMediaURLsInJSON(nil, []byte(claudeBody))
	require.NoError(t, err)
	require.True(t, modified)
	var claudeParsed map[string]any
	require.NoError(t, common2.Unmarshal(claudeOut, &claudeParsed))
	src := claudeParsed["messages"].([]any)[0].(map[string]any)["content"].([]any)[0].(map[string]any)["source"].(map[string]any)
	assert.Equal(t, "base64", src["type"])
	assert.Equal(t, "image/jpeg", src["media_type"])
	assert.Equal(t, "QUJD", src["data"])
	assert.Nil(t, src["url"])

	geminiBody := `{
		"contents": [{
			"role": "user",
			"parts": [
				{"fileData": {"fileUri": "https://oob.example/ext.jpg", "mimeType": "image/jpeg"}},
				{"file_data": {"file_uri": "https://oob.example/ext2.jpg", "mime_type": "image/jpeg"}},
				{"fileData": {"fileUri": "https://generativelanguage.googleapis.com/v1beta/files/abc", "mimeType": "image/jpeg"}}
			]
		}]
	}`
	geminiOut, modified, err := InlineExternalMediaURLsInJSON(nil, []byte(geminiBody))
	require.NoError(t, err)
	require.True(t, modified)
	var geminiParsed map[string]any
	require.NoError(t, common2.Unmarshal(geminiOut, &geminiParsed))
	parts := geminiParsed["contents"].([]any)[0].(map[string]any)["parts"].([]any)

	p0 := parts[0].(map[string]any)
	assert.Nil(t, p0["fileData"])
	assert.Equal(t, map[string]any{"mimeType": "image/jpeg", "data": "QUJD"}, p0["inlineData"])

	p1 := parts[1].(map[string]any)
	assert.Nil(t, p1["file_data"])
	assert.Equal(t, map[string]any{"mime_type": "image/jpeg", "data": "QUJD"}, p1["inline_data"])

	p2 := parts[2].(map[string]any)
	assert.NotNil(t, p2["fileData"])
	assert.Equal(t, "https://generativelanguage.googleapis.com/v1beta/files/abc", p2["fileData"].(map[string]any)["fileUri"])

	topBody := `{
		"image": "https://oob.example/1.jpg",
		"mask": "https://oob.example/2.jpg",
		"reference_image": "https://oob.example/3.jpg",
		"images": ["https://oob.example/4.jpg"],
		"image_urls": ["https://oob.example/5.jpg"]
	}`
	topOut, modified, err := InlineExternalMediaURLsInJSON(nil, []byte(topBody))
	require.NoError(t, err)
	require.True(t, modified)
	var topParsed map[string]any
	require.NoError(t, common2.Unmarshal(topOut, &topParsed))
	assert.Equal(t, "data:image/jpeg;base64,QUJD", topParsed["image"])
	assert.Equal(t, "data:image/jpeg;base64,QUJD", topParsed["mask"])
	assert.Equal(t, "data:image/jpeg;base64,QUJD", topParsed["reference_image"])
	assert.Equal(t, []any{"data:image/jpeg;base64,QUJD"}, topParsed["images"])
	assert.Equal(t, []any{"data:image/jpeg;base64,QUJD"}, topParsed["image_urls"])
}

func TestInlineExternalMediaURLsInJSON_LeavesPlainTextDataURLAndToolsUntouched(t *testing.T) {
	setInlineExternalMediaEnabled(t, true)
	var calls atomic.Int32
	stubExternalMediaResolver(t, func(_ *gin.Context, _ string) (string, string, error) {
		calls.Add(1)
		return "X", "image/png", nil
	})

	input := `{
		"model": "gpt-4o",
		"messages": [{
			"role": "user",
			"content": [
				{"type": "text", "text": "Look at https://oob.example/not-media.png"},
				{"type": "image_url", "image_url": {"url": "data:image/png;base64,iVBORw0KGgo="}}
			]
		}],
		"tools": [{
			"type": "function",
			"function": {
				"name": "fetch_img",
				"parameters": {
					"type": "object",
					"properties": {
						"image_url": {"type": "string", "default": "https://oob.example/schema.png"}
					}
				}
			}
		}]
	}`

	out, modified, err := InlineExternalMediaURLsInJSON(nil, []byte(input))
	require.NoError(t, err)
	assert.False(t, modified)
	assert.Equal(t, []byte(input), out)
	assert.Zero(t, calls.Load())
}

func TestInlineExternalMediaURLsInJSON_FetchFailureAndDisabledFlag(t *testing.T) {
	setInlineExternalMediaEnabled(t, true)
	stubExternalMediaResolver(t, func(_ *gin.Context, _ string) (string, string, error) {
		return "", "", errors.New("dial tcp 198.51.100.10:443: i/o timeout")
	})

	input := `{"messages":[{"role":"user","content":[{"type":"image_url","image_url":{"url":"https://oob.example/fail.png"}}]}]}`
	out, modified, err := InlineExternalMediaURLsInJSON(nil, []byte(input))
	require.Error(t, err)
	assert.Nil(t, out)
	assert.False(t, modified)

	var apiErr *types.NewAPIError
	require.ErrorAs(t, err, &apiErr)
	assert.Equal(t, http.StatusBadRequest, apiErr.StatusCode)
	assert.True(t, types.IsSkipRetryError(apiErr))
	openErr := apiErr.ToOpenAIError()
	assert.Equal(t, "invalid_request_error", openErr.Type)
	assert.Equal(t, "failed to fetch external media URL", openErr.Message)
	assert.NotContains(t, openErr.Message, "198.51.100.10")
	assert.NotContains(t, openErr.Message, "oob.example")

	setInlineExternalMediaEnabled(t, false)
	outDisabled, modifiedDisabled, errDisabled := InlineExternalMediaURLsInJSON(nil, []byte(input))
	require.NoError(t, errDisabled)
	assert.False(t, modifiedDisabled)
	assert.Equal(t, []byte(input), outDisabled)
}

func TestDoApiRequest_InlinesExternalMediaBeforeUpstreamAndBlocksOnFailure(t *testing.T) {
	gin.SetMode(gin.TestMode)
	setInlineExternalMediaEnabled(t, true)

	var upstreamHits atomic.Int32
	var receivedBody string
	var receivedContentLen int64
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		upstreamHits.Add(1)
		receivedContentLen = r.ContentLength
		b, _ := io.ReadAll(r.Body)
		receivedBody = string(b)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"ok":true}`))
	}))
	defer upstream.Close()

	stubExternalMediaResolver(t, func(_ *gin.Context, rawURL string) (string, string, error) {
		if rawURL == "https://oob.example/ok.png" {
			return "T0s=", "image/png", nil
		}
		return "", "", errors.New("blocked")
	})

	// (a) Valid external URL is inlined before reaching upstream, and Content-Length matches.
	okJSON := `{"model":"gpt-4o","messages":[{"role":"user","content":[{"type":"image_url","image_url":{"url":"https://oob.example/ok.png"}}]}]}`
	storage, err := common2.CreateBodyStorage([]byte(okJSON))
	require.NoError(t, err)
	defer storage.Close()

	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", strings.NewReader(okJSON))
	c.Request.Header.Set("Content-Type", "application/json")

	info := &relaycommon.RelayInfo{
		ChannelMeta: &relaycommon.ChannelMeta{
			ChannelId: 1,
		},
	}
	adaptor := &mediaInlineStubAdaptor{upstreamURL: upstream.URL}
	resp, err := DoApiRequest(adaptor, c, info, common2.NewReplayableBodyReader(storage))
	require.NoError(t, err)
	require.NotNil(t, resp)
	_ = resp.Body.Close()

	assert.EqualValues(t, 1, upstreamHits.Load())
	assert.NotContains(t, receivedBody, "https://oob.example/ok.png")
	assert.Contains(t, receivedBody, "data:image/png;base64,T0s=")
	assert.EqualValues(t, len(receivedBody), receivedContentLen)

	// (b) Failing external URL aborts before contacting upstream and returns 400 *types.NewAPIError.
	failJSON := `{"model":"gpt-4o","messages":[{"role":"user","content":[{"type":"image_url","image_url":{"url":"https://oob.example/fail.png"}}]}]}`
	failStorage, err := common2.CreateBodyStorage([]byte(failJSON))
	require.NoError(t, err)
	defer failStorage.Close()

	w2 := httptest.NewRecorder()
	c2, _ := gin.CreateTestContext(w2)
	c2.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", strings.NewReader(failJSON))
	c2.Request.Header.Set("Content-Type", "application/json")

	resp2, err := DoApiRequest(adaptor, c2, info, common2.NewReplayableBodyReader(failStorage))
	assert.Nil(t, resp2)
	require.Error(t, err)
	assert.EqualValues(t, 1, upstreamHits.Load(), "upstream must not be contacted when external media fetch fails")

	var apiErr *types.NewAPIError
	require.ErrorAs(t, err, &apiErr)
	assert.Equal(t, http.StatusBadRequest, apiErr.StatusCode)
	assert.True(t, types.IsSkipRetryError(apiErr))
}
