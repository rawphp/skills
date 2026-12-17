# The decisions file

A JSON list. `scripts/send.py` sends one decision per entry.

```json
[
  {
    "key": "d1",
    "title": "Which do we pull out first?",
    "context": "Why you are asked.\n\nThe choices:\n1. First\n2. Second\n\nNo answer by Thursday: I take choice 1.",
    "priority": "high",
    "due_at": "2026-12-17T07:00:00Z",
    "compare": "d1-compare.png",
    "links": [{ "url": "https://example.com/write-up", "title": "The write-up" }],
    "options": [
      {
        "label": "First (recommended)",
        "description": "Means: what changes.\n\nCosts: the main downside.\n\nThen: what happens next.",
        "image": "d1-opt1.png",
        "links": []
      },
      { "label": "Second", "description": "Means: ...\n\nCosts: ...\n\nThen: ..." }
    ]
  }
]
```

| Field | Required | Notes |
|---|---|---|
| `key` | yes | Short and unique in the file. Names the decision in output, `--only` and the state file |
| `title` | yes | 1 to 200 characters |
| `options` | yes | 1 to 20. Each: `label` (1 to 120), optional `description` (1,000), `image`, `links` |
| `context` | no | Up to 5,000 characters, plain text |
| `priority` | no | `low`, `normal`, `high` or `urgent`; default `normal` |
| `due_at` | no | RFC 3339 with a zone, such as `2026-12-17T07:00:00Z` |
| `compare` | no | A decision-level picture file name (shown as a thumbnail) |
| `image` | no | One picture file name per option (shown large) |
| `links` | no | `url` (http or https) and optional `title`, on the decision or an option |

Picture file names resolve against `--images-dir`, which defaults to the folder holding the JSON file. Pictures plus links may total at most 10 per decision.

The state file `<name>.state.json` sits beside the JSON file, keyed by recipient and `key`. It holds each decision's `request_id`, upload ids, decision id and status. Keep it while the decisions are live; delete an entry only to send that decision again as a new one.
