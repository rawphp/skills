# The decisions file

A JSON list. `scripts/send.py` sends one decision per entry.

```json
[
  {
    "key": "d1",
    "source": "Casebook",
    "screen": "client record page",
    "title": "should the tabs start under the client's name?",
    "context": "What is wrong today and why you recommend the first option.\n\nNo answer by Thursday 5pm Brisbane: I take the first option.",
    "priority": "high",
    "due_at": "2026-12-17T07:00:00Z",
    "links": [{ "url": "https://example.com/write-up", "title": "The write-up" }],
    "options": [
      {
        "label": "Move tabs under the name (recommended)",
        "description": "You'll see: the result.\n\nTrade-off: what they lose.\n\nWhy this one: the reason.",
        "image": "d1-opt1.png",
        "links": []
      },
      { "label": "Keep tabs where they are", "description": "You'll see: ...\n\nTrade-off: ...", "image": "d1-opt2.png" }
    ]
  }
]
```

| Field | Required | Notes |
|---|---|---|
| `key` | yes | Short and unique in the file. Names the decision in output, `--only` and the state file |
| `source` | yes | The product, by the name the decider uses. Sent as the start of the title |
| `screen` | no | The screen or area, after the source. Give it whenever the decision is about one |
| `title` | yes | With `source` and `screen` in front ("source · screen: title"), 200 characters at most |
| `options` | yes | 1 to 20. Each: `label` (1 to 120), optional `description` (1,000), `image`, `links` |
| `context` | no | Up to 5,000 characters, plain text |
| `priority` | no | `low`, `normal`, `high` or `urgent`; default `normal` |
| `due_at` | no | RFC 3339 with a zone, such as `2026-12-17T07:00:00Z` |
| `image` | yes, on every option | One picture file name per option (shown large), unless `no_pictures` is set |
| `no_pictures` | no | Why a picture would show nothing, 15 characters or more. Added to the end of the context as "No pictures: ..." |
| `compare` | no | A decision-level picture file name (a thumbnail). Allowed only when every option has its own picture |
| `allow_jargon` | no | Why the decider needs a tracker number or pixel value in the card text, 15 characters or more. Without it such text is refused |
| `links` | no | `url` (http or https) and optional `title`, on the decision or an option |

Picture file names resolve against `--images-dir`, which defaults to the folder holding the JSON file. Pictures plus links may total at most 10 per decision.

The state file `<name>.state.json` sits beside the JSON file, keyed by recipient and `key`. It holds each decision's `request_id`, upload ids, decision id and status. Keep it while the decisions are live; delete an entry only to send that decision again as a new one.
