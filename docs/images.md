# Images

[Documentation index](README.md) · [Architecture](architecture.md) · [Configuration](configuration.md#images-and-mcp)

The daemon stores images that tools produce and can hand the latest few (two to four) to a vision-capable model. The window shows them too: pictures you attach stay in your message, and pictures a tool takes stack on a pile card while the turn runs, then stay as small pictures on their steps (see [Screenshots in the chat window](#screenshots-in-the-chat-window)).

## Producers

The daemon ingests static PNG, JPEG and WebP images. Files are limited to 20 MiB and 40 million decoded pixels; multi-frame images and MIME/format mismatches are rejected. Original bytes are retained, and a normalized PNG preview fits within 1600 × 1600 without upscaling.

| Producer | What is available |
| --- | --- |
| MCP tools returning image content blocks | Structured ingestion with source/tool attribution |
| `view_image` | Import an image from the permitted workspace |
| `capture_window` | A picture of an app's window by its name, on macOS (needs Screen Recording permission), Windows, and Linux desktops that allow it. On macOS and Windows it can return the window's text too |
| `open` | Opens an app, file, folder or link behind Demesne (asks once per app); returns a picture of the window it opened where windows can be pictured |
| `show` | Puts a file, picture, the running app (live) or a web page (a picture) in the preview card on the right; never asks |
| `generate_image` | Generate or edit using a separately configured Images-compatible backend |

Enabling `vision`, image generation, or MCP servers registers the image path; `capture_window` is there when the system can picture windows; macOS asks for Screen Recording permission once. Generation credentials are separate from ChatGPT sign-in.

Storing an image does not give its pixels to the language model. With vision enabled, the latest two to four retained tool-image IDs in model context are resolved into image inputs at the provider boundary (older ones leave three at a time, so the conversation is not rewritten at every new picture; see [Prompt caching](caching.md)). Older images keep metadata; missing cached bytes fall back to text. The chat model, the image-generation model and the tool that captured a screenshot can all differ; keep those labels distinct when describing a result.

## Data flow

```mermaid
flowchart LR
    Producer[Tool or MCP image result] --> Validate[Validate format, bytes and pixels]
    Validate --> Original[Immutable original file]
    Validate --> Preview[Normalized PNG preview]
    Validate --> Descriptor[(SQLite artifact descriptor)]
    Descriptor --> Event[Artifact-created journal event]
    Original --> API[Authenticated content API]
    Preview --> API
    Descriptor --> Vision[Opt-in image hydration for model context]
    Preview --> Vision
```

## Modules

| Responsibility | Implementation |
| --- | --- |
| Contracts | [ImageArtifact / ArtifactPage](../packages/protocol/src/index.ts) |
| Validation, content addressing, derivative encoding | [artifacts.ts](../apps/daemon/src/artifacts.ts) |
| Descriptor persistence and idempotent events | [storage](../packages/storage/src/index.ts) |
| Workspace image import and structured tool output | [tools.ts](../apps/daemon/src/tools.ts) |
| MCP image content normalization | [mcp.ts](../apps/daemon/src/mcp.ts) |
| Window capture | [window-capture.ts](../apps/daemon/src/window-capture.ts), [screen package](../packages/screen/src/index.ts) |
| Images-compatible generation/edit requests | [image-generation.ts](../apps/daemon/src/image-generation.ts) |
| Latest-image model inputs | [image-inputs.ts](../apps/daemon/src/image-inputs.ts) |
| Authenticated routes | [app.ts](../apps/daemon/src/app.ts) |
| Metadata/content client | [client](../packages/client/src/index.ts) |

## Ingestion and storage

`ImageOutput` contains bytes, declared MIME type, and optional filename/model/revision/viewport metadata. Structured tool results carry text plus images; string-only tools remain supported.

Sharp verifies PNG/JPEG/WebP, rejects animated/mismatched or oversized inputs, applies orientation, and creates a PNG preview up to 1600 pixels on either edge. Ingestion caps each input at 20 MiB/40 million pixels. MCP JSON-RPC image frames are separately bounded at 32 MiB; normal text results remain bounded.

Original and preview files use SHA-256 names under `artifacts/` beside the database. Writes use temporary files and rename, with owner-only permissions. SQLite stores the descriptor and a producer-output idempotency key based on tool-call ID/output index, preventing duplicate journal delivery from creating duplicate artifacts. Original image bytes are not embedded in model-message/event JSON.

Artifacts are session-scoped. The descriptor links to a recorded turn/tool and stores an explicit `revisionOf` only if the referenced artifact exists in that session. This is not arbitrary filesystem serving: client IDs resolve through metadata to the content-addressed files.

## HTTP contract

| Route | Behavior |
| --- | --- |
| `GET /v1/sessions/:id/input-capabilities` | Effective model/provider and image-input enablement, MIME types, byte/count limits; follows the Assistant's pinned model |
| `POST /v1/sessions/:id/attachments` | Stage PNG/JPEG/WebP bytes for a message, up to 20 MiB each; returns the attachment identifier |
| `GET /v1/sessions/:id/artifacts?after=N&limit=N` | Cursor page, next cursor and event watermark; limit 1–100, default 50 |
| `GET /v1/sessions/:id/artifacts/:artifactId` | Session-scoped descriptor |
| `GET /v1/sessions/:id/artifacts/:artifactId/content?variant=preview` | PNG derivative; default variant |
| `GET /v1/sessions/:id/artifacts/:artifactId/content?variant=original` | Original bytes and MIME type |
| `POST /v1/sessions/:id/artifacts/import` | Import permitted workspace image; optional reference/viewport metadata |

All routes require production daemon authentication. Content responses include MIME type, length and ETag. Missing files return an unavailable/not-found response. Reference import requires a session with a workspace and existing turn. The [typed client](../packages/client/src/index.ts) is the source for request/response shapes.

Messages can name up to six staged `attachmentIds`. Clients that require actual pixels should also send `requireImageInput: true`: the turn route rechecks the effective inference configuration before creating work or consuming uploads. Unsupported image input returns `image_input_unavailable`; omitting the flag preserves legacy names-only behavior. Capability reads do not load a model or change provider settings. Native CLI transports without image forwarding report disabled.

## Model input and packaging

Vision hydration selects the last two to four retained image IDs in tool messages, resolves their previews, and adds data URLs only at the provider boundary. The engine reserves additional context for those image inputs. A missing file does not prevent text-only replay. Chat Completions and Responses serialize image inputs differently through their respective adapters.

Compiled daemons load native image dependencies beside the real executable, outside Bun's embedded filesystem. Keep `dist/node_modules` with `demesned`; building only the executable and omitting those codecs is incomplete packaging.

## Screenshots in the chat window

Pictures leave the right side once they have done their job. While a turn runs, its pictures (the ones you sent with it and the ones the chat takes with `capture_window`, `open`, `show` or `look_at_page`) stack on one pile card on the right, newest on top; hover fans it out and a click flips through them. When the answer is done the pile lifts away. Nothing is lost: a picture you sent stays in your message, and a picture the chat took stays as a small picture beside the turn's step count, and on the step that took it once the steps are unfolded. A click opens it full size. A screenshot you took and have not sent keeps its own card until you send it.

What the chat shows you on purpose (`open` and `show`) sits on the right as just the picture: edge to edge in the column, at its own shape (a live page at 16:10), with a small green dot when it is live and no buttons. Rest the pointer on it and a bigger copy, up to 720 px wide, floats out over the chat with its name under it; nothing in the column moves, and it goes when the pointer leaves. A click fills the window, and a live page stays usable there; Esc, or a click outside it, comes back. The card shows only what the chat's last answer showed, so it goes once you send your next message, and a picture stays small on its step (`shownCardHTML`, `peekShown` and `lookShown` in `apps/desktop/workspace/shown-card.ts`; `bun scripts/check-open-show.ts` checks it in the real app).

The pile is drawn from the running turn only (`chatPile` in `apps/desktop/workspace/shot-pile.ts`, called from `renderCards`), so nothing is stored about what was shown or removed. `bun scripts/check-shot-leaves.ts` checks it in the real app with a stand-in window capture.

Read about it: [Progressive Disclosure, Nielsen Norman Group](https://www.nngroup.com/articles/progressive-disclosure/) on showing what is needed now and keeping the rest one step away.

## Verification

```sh
bun test apps/daemon/test/artifacts.test.ts apps/daemon/test/image-inputs.test.ts apps/daemon/test/image-generation.test.ts
bun test packages/storage/test
```

Coverage includes immutable originals, MIME/size rejection, authenticated/session-scoped access, duplicate delivery, model hydration, replay and reference import. Tests with fake producers do not establish a live provider's model availability or image-generation entitlement.
