package channel

import (
	"bytes"
	"io"
	"mime"
	"net/http"
	"net/url"
	"path"
	"strings"

	common2 "github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

type externalMediaResolver func(c *gin.Context, rawURL string) (base64Data string, mimeType string, err error)

var resolveExternalMedia externalMediaResolver = defaultResolveExternalMedia

func defaultResolveExternalMedia(c *gin.Context, rawURL string) (string, string, error) {
	return service.GetBase64Data(c, types.NewURLFileSource(rawURL), "inline_external_media")
}

var candidateMediaKeys = [][]byte{
	[]byte(`"image_url"`),
	[]byte(`"video_url"`),
	[]byte(`"audio_url"`),
	[]byte(`"file_url"`),
	[]byte(`"file_data"`),
	[]byte(`"source"`),
	[]byte(`"fileData"`),
	[]byte(`"image"`),
	[]byte(`"mask"`),
	[]byte(`"images"`),
	[]byte(`"image_urls"`),
	[]byte(`"reference_image"`),
}

type resolvedMediaEntry struct {
	base64Data string
	mimeType   string
	dataURI    string
}

func inlineExternalMediaURLsInReader(c *gin.Context, requestBody io.Reader) (io.Reader, error) {
	if !common2.InlineExternalMediaURL || requestBody == nil {
		return requestBody, nil
	}
	if c != nil && c.Request != nil {
		contentType := strings.ToLower(c.Request.Header.Get("Content-Type"))
		if strings.Contains(contentType, "multipart/form-data") || strings.Contains(contentType, "application/octet-stream") {
			return requestBody, nil
		}
	}

	if rb, ok := requestBody.(common2.ReplayableBody); ok {
		if rb.Size() == 0 {
			return requestBody, nil
		}
		rc, err := rb.NewReader()
		if err != nil {
			return nil, err
		}
		raw, err := io.ReadAll(rc)
		_ = rc.Close()
		if err != nil {
			return nil, err
		}
		rewritten, modified, err := InlineExternalMediaURLsInJSON(c, raw)
		if err != nil {
			return nil, err
		}
		if !modified {
			return requestBody, nil
		}
		return bytes.NewReader(rewritten), nil
	}

	raw, err := io.ReadAll(requestBody)
	if err != nil {
		return nil, err
	}
	rewritten, modified, err := InlineExternalMediaURLsInJSON(c, raw)
	if err != nil {
		return nil, err
	}
	if !modified {
		return bytes.NewReader(raw), nil
	}
	return bytes.NewReader(rewritten), nil
}

// InlineExternalMediaURLsInJSON scans JSON relay payloads for external http(s)
// media URLs, fetches them locally via DoDownloadRequest (which honors
// DOWNLOAD_PROXY), and replaces them with inline base64 data before forwarding
// to upstream channels so upstream hosts never see or dial client-supplied URLs.
func InlineExternalMediaURLsInJSON(c *gin.Context, raw []byte) ([]byte, bool, error) {
	if !common2.InlineExternalMediaURL || len(raw) == 0 {
		return raw, false, nil
	}
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || (trimmed[0] != '{' && trimmed[0] != '[') {
		return raw, false, nil
	}
	if !hasExternalHTTPURLHint(trimmed) || !hasCandidateMediaKeyHint(trimmed) {
		return raw, false, nil
	}

	var payload any
	if err := common2.Unmarshal(raw, &payload); err != nil {
		return raw, false, nil
	}

	cache := make(map[string]resolvedMediaEntry)
	modified, err := walkAndInlineMedia(c, payload, 0, cache)
	if err != nil {
		return nil, false, err
	}
	if !modified {
		return raw, false, nil
	}

	rewritten, err := common2.Marshal(payload)
	if err != nil {
		return nil, false, err
	}
	return rewritten, true, nil
}

func hasExternalHTTPURLHint(raw []byte) bool {
	return bytes.Contains(raw, []byte("http://")) ||
		bytes.Contains(raw, []byte("https://")) ||
		bytes.Contains(raw, []byte("HTTP://")) ||
		bytes.Contains(raw, []byte("HTTPS://")) ||
		bytes.Contains(raw, []byte(`http:\/\/`)) ||
		bytes.Contains(raw, []byte(`https:\/\/`))
}

func hasCandidateMediaKeyHint(raw []byte) bool {
	for _, key := range candidateMediaKeys {
		if bytes.Contains(raw, key) {
			return true
		}
	}
	return false
}

func isExternalHTTPURL(s string) bool {
	trimmed := strings.TrimSpace(s)
	if len(trimmed) < 8 {
		return false
	}
	lower := strings.ToLower(trimmed)
	return strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://")
}

func isGeminiManagedFileURI(raw string) bool {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return false
	}
	return strings.EqualFold(u.Scheme, "https") && strings.EqualFold(u.Hostname(), "generativelanguage.googleapis.com")
}

func normalizeMediaMIME(mimeType string) string {
	trimmed := strings.TrimSpace(mimeType)
	if trimmed == "" {
		return "application/octet-stream"
	}
	return trimmed
}

func formatDataURI(mimeType, base64Data string) string {
	return "data:" + normalizeMediaMIME(mimeType) + ";base64," + base64Data
}

func fallbackFilename(rawURL, mimeType string) string {
	if u, err := url.Parse(strings.TrimSpace(rawURL)); err == nil {
		base := path.Base(u.Path)
		if base != "" && base != "." && base != "/" {
			return base
		}
	}
	ext := ".bin"
	if exts, err := mime.ExtensionsByType(normalizeMediaMIME(mimeType)); err == nil && len(exts) > 0 {
		ext = exts[0]
	}
	return "file" + ext
}

func resolveMediaEntry(c *gin.Context, rawURL string, cache map[string]resolvedMediaEntry) (resolvedMediaEntry, error) {
	trimmed := strings.TrimSpace(rawURL)
	if cached, ok := cache[trimmed]; ok {
		return cached, nil
	}
	b64, mimeType, err := resolveExternalMedia(c, trimmed)
	if err != nil {
		if c != nil {
			logger.LogWarn(c, common2.LogText("inline external media url failed (%s): %s", common2.MaskSensitiveInfo(trimmed), common2.MaskSensitiveInfo(err.Error())))
		}
		return resolvedMediaEntry{}, types.WithOpenAIError(types.OpenAIError{
			Message: "failed to fetch external media URL",
			Type:    "invalid_request_error",
			Code:    "invalid_media_url",
		}, http.StatusBadRequest, types.ErrOptionWithSkipRetry())
	}
	mimeNorm := normalizeMediaMIME(mimeType)
	entry := resolvedMediaEntry{
		base64Data: b64,
		mimeType:   mimeNorm,
		dataURI:    formatDataURI(mimeNorm, b64),
	}
	cache[trimmed] = entry
	return entry, nil
}

func walkAndInlineMedia(c *gin.Context, node any, depth int, cache map[string]resolvedMediaEntry) (bool, error) {
	switch v := node.(type) {
	case map[string]any:
		modified := false

		// 1. OpenAI Chat / Responses media URL fields ("image_url", "video_url", "audio_url").
		for _, key := range []string{"image_url", "video_url", "audio_url"} {
			val, exists := v[key]
			if !exists {
				continue
			}
			switch typed := val.(type) {
			case string:
				if isExternalHTTPURL(typed) {
					entry, err := resolveMediaEntry(c, typed, cache)
					if err != nil {
						return false, err
					}
					v[key] = entry.dataURI
					modified = true
				}
			case map[string]any:
				if urlStr, ok := typed["url"].(string); ok && isExternalHTTPURL(urlStr) {
					entry, err := resolveMediaEntry(c, urlStr, cache)
					if err != nil {
						return false, err
					}
					typed["url"] = entry.dataURI
					modified = true
				}
			}
		}

		// 2. OpenAI Chat "file" / Responses "input_file".
		if fileURL, ok := v["file_url"].(string); ok && isExternalHTTPURL(fileURL) {
			entry, err := resolveMediaEntry(c, fileURL, cache)
			if err != nil {
				return false, err
			}
			v["file_data"] = entry.dataURI
			delete(v, "file_url")
			if fn, _ := v["filename"].(string); strings.TrimSpace(fn) == "" {
				v["filename"] = fallbackFilename(fileURL, entry.mimeType)
			}
			modified = true
		} else if fileData, ok := v["file_data"].(string); ok && isExternalHTTPURL(fileData) {
			entry, err := resolveMediaEntry(c, fileData, cache)
			if err != nil {
				return false, err
			}
			v["file_data"] = entry.dataURI
			if fn, _ := v["filename"].(string); strings.TrimSpace(fn) == "" {
				v["filename"] = fallbackFilename(fileData, entry.mimeType)
			}
			modified = true
		}

		// 3. Anthropic / Claude media source: {"source": {"type": "url", "url": "https://..."}}.
		if src, ok := v["source"].(map[string]any); ok {
			if typ, _ := src["type"].(string); strings.EqualFold(strings.TrimSpace(typ), "url") {
				if srcURL, ok := src["url"].(string); ok && isExternalHTTPURL(srcURL) {
					entry, err := resolveMediaEntry(c, srcURL, cache)
					if err != nil {
						return false, err
					}
					v["source"] = map[string]any{
						"type":       "base64",
						"media_type": entry.mimeType,
						"data":       entry.base64Data,
					}
					modified = true
				}
			}
		}

		// 4. Gemini Native fileData / file_data -> inlineData / inline_data.
		for _, spec := range [][4]string{
			{"fileData", "fileUri", "inlineData", "mimeType"},
			{"file_data", "file_uri", "inline_data", "mime_type"},
		} {
			fdKey, uriKey, inlineKey, mimeKey := spec[0], spec[1], spec[2], spec[3]
			fd, ok := v[fdKey].(map[string]any)
			if !ok {
				continue
			}
			uri, _ := fd[uriKey].(string)
			if uri == "" {
				if uriKey == "fileUri" {
					uri, _ = fd["file_uri"].(string)
				} else {
					uri, _ = fd["fileUri"].(string)
				}
			}
			if isExternalHTTPURL(uri) && !isGeminiManagedFileURI(uri) {
				entry, err := resolveMediaEntry(c, uri, cache)
				if err != nil {
					return false, err
				}
				v[inlineKey] = map[string]any{
					mimeKey: entry.mimeType,
					"data":  entry.base64Data,
				}
				delete(v, fdKey)
				modified = true
			}
		}

		// 5. Top-level image-to-image JSON fields.
		if depth == 0 {
			for _, key := range []string{"image", "mask", "reference_image"} {
				if urlStr, ok := v[key].(string); ok && isExternalHTTPURL(urlStr) {
					entry, err := resolveMediaEntry(c, urlStr, cache)
					if err != nil {
						return false, err
					}
					v[key] = entry.dataURI
					modified = true
				}
			}
			for _, key := range []string{"images", "image_urls"} {
				if arr, ok := v[key].([]any); ok {
					for i, item := range arr {
						if urlStr, ok := item.(string); ok && isExternalHTTPURL(urlStr) {
							entry, err := resolveMediaEntry(c, urlStr, cache)
							if err != nil {
								return false, err
							}
							arr[i] = entry.dataURI
							modified = true
						}
					}
				}
			}
		}

		// 6. Recurse into remaining children, skipping top-level tool/function schemas.
		for key, child := range v {
			if depth == 0 && (key == "tools" || key == "functions") {
				continue
			}
			switch key {
			case "image_url", "video_url", "audio_url", "file_url", "file_data", "source", "fileData":
				continue
			}
			childModified, err := walkAndInlineMedia(c, child, depth+1, cache)
			if err != nil {
				return false, err
			}
			if childModified {
				modified = true
			}
		}
		return modified, nil

	case []any:
		modified := false
		for _, item := range v {
			itemModified, err := walkAndInlineMedia(c, item, depth+1, cache)
			if err != nil {
				return false, err
			}
			if itemModified {
				modified = true
			}
		}
		return modified, nil

	default:
		return false, nil
	}
}
