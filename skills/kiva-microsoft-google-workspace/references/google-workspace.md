# Google Workspace through Google's APIs

Every request here is `kiva connect curl google <endpoint> ... --json`. A relative endpoint resolves against `https://www.googleapis.com`, which serves Gmail (`/gmail/v1/...`), Calendar (`/calendar/v3/...`) and Drive (`/drive/v3/...`). Other Google APIs need their absolute URL, such as `https://people.googleapis.com/v1/...`, `https://docs.googleapis.com/v1/...` or `https://sheets.googleapis.com/v4/...`. The provider's response is at `.data.data`.

Check the connection and the granted scopes first (SKILL.md, step 1), and get approval before any change (step 4). The recipes set `zone` and the `day` and `midnight` helpers from SKILL.md, step 3. Each bash call is a new shell, so put those lines in the same call as the request.

## Google's query rules

- **Ask only for the fields you need.** Drive takes a `fields` parameter, such as `files(id,name,webViewLink),nextPageToken`. Gmail's `format=metadata` leaves bodies out.
- **Paging:** a response with more results has `nextPageToken`. Send the same request again with `pageToken` set to it in `-d`. Stop as soon as you have enough.
- **Query parameters on a POST, PATCH or DELETE**, such as `sendUpdates=all`, go in the endpoint, because `-d` is the body there. Keep them to plain ASCII values.
- **Times** are RFC 3339 with an offset: `2026-12-03T00:00:00+03:00`. Calendar's `timeZone` parameter returns event times in the person's zone.
- **Gmail's `metadataHeaders`** repeats, so it is written into the endpoint: `?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`.

## Who they are, and their time zone

```bash
kiva connect curl google /gmail/v1/users/me/profile --json | jq '.data.data | {emailAddress, messagesTotal}'
kiva connect curl google /calendar/v3/users/me/settings/timezone --json | jq -r '.data.data.value'
```

The calendar's time zone setting is a good fallback when KIVA has no `time_zone` for them.

## Calendar

### Events in a range: today

`singleEvents: true` expands recurring meetings into their occurrences, and `orderBy: "startTime"` needs it.

```bash
zone=Europe/Istanbul
day() { local t=$(( $(date +%s) + ${1:-0} * 86400 )); TZ=$zone date -d "@$t" +%Y-%m-%d 2>/dev/null || TZ=$zone date -r "$t" +%Y-%m-%d; }
midnight() { local z; z=$(TZ=$zone date -d "$1" +%z 2>/dev/null || TZ=$zone date -j -f "%Y-%m-%d %H:%M:%S" "$1 00:00:00" +%z); echo "$1T00:00:00${z:0:3}:${z:3:2}"; }
kiva connect curl google /calendar/v3/calendars/primary/events \
  -d "$(jq -nc --arg s "$(midnight "$(day)")" --arg e "$(midnight "$(day 1)")" --arg z "$zone" '{timeMin: $s, timeMax: $e, timeZone: $z, singleEvents: true, orderBy: "startTime", maxResults: 250}')" --json \
  | jq -r '.data.data.items[] | (if .start.date then "all day    " else "\(.start.dateTime[11:16])–\(.end.dateTime[11:16])" end) + "  \(.summary // "(no title)")  \(.location // "")  \(.hangoutLink // "")  [\([(.attendees // [])[] | select(.self == true) | .responseStatus][0] // "own event")]"'
```

- For a week, use `midnight` of the first day and of the day after the last.
- An all-day event has `start.date` and no `start.dateTime`. Its `end.date` is the day after it ends.
- The person's own answer is in the attendee with `self: true`: `accepted`, `tentative`, `declined` or `needsAction`. An event with no attendees is their own.
- `hangoutLink` is the Google Meet link.

### Other calendars

```bash
kiva connect curl google /calendar/v3/users/me/calendarList --json | jq -r '.data.data.items[] | "\(.id)  \(.summary)  primary=\(.primary // false)  \(.accessRole)"'
```

Read one with `/calendar/v3/calendars/<calendarId>/events`, with the same parameters. Percent-encode the id in the path: `@` becomes `%40` and `#` becomes `%23`.

### One event in full

```bash
kiva connect curl google "/calendar/v3/calendars/primary/events/$eventId" -d "$(jq -nc --arg z "$zone" '{timeZone: $z}')" --json \
  | jq '.data.data | {summary, start, end, location, organizer: .organizer.email, attendees: [(.attendees // [])[] | "\(.email) (\(.responseStatus))"], meet: .hangoutLink, description, htmlLink}'
```

### Create an event (after approval)

`sendUpdates=all` emails the invitation to the attendees. Without it, Google adds the event to their calendars and sends nothing.

```bash
zone=Europe/Istanbul
kiva connect curl google "/calendar/v3/calendars/primary/events?sendUpdates=all&conferenceDataVersion=1" -X POST -d "$(jq -nc --arg z "$zone" --arg req "kiva-$(date +%s)" '{
  summary: "Q3 budget review",
  description: "Agenda: numbers, open questions.",
  location: "Room 4",
  start: {dateTime: "2026-12-04T10:00:00", timeZone: $z},
  end: {dateTime: "2026-12-04T10:30:00", timeZone: $z},
  attendees: [{email: "ayse@example.com"}],
  conferenceData: {createRequest: {requestId: $req, conferenceSolutionKey: {type: "hangoutsMeet"}}}
}')" --json | jq '.data.data | {id, summary, start, end, meet: .hangoutLink, htmlLink}'
```

Leave out `attendees` for a personal block, and `conferenceData` (with `conferenceDataVersion=1`) when it needs no Meet link. An all-day event uses `start: {date: "2026-12-04"}, end: {date: "2026-12-05"}`.

### Change, delete, respond (after approval)

```bash
# Move it: PATCH sends only what changes.
kiva connect curl google "/calendar/v3/calendars/primary/events/$eventId?sendUpdates=all" -X PATCH -d "$(jq -nc --arg z "$zone" '{start: {dateTime: "2026-12-04T11:00:00", timeZone: $z}, end: {dateTime: "2026-12-04T11:30:00", timeZone: $z}}')" --json

# Delete. For a meeting they organize, attendees get the cancellation.
kiva connect curl google "/calendar/v3/calendars/primary/events/$eventId?sendUpdates=all" -X DELETE --json
```

To answer an invitation, change their own attendee entry. A PATCH replaces the whole `attendees` list, so read it, change the entry with `self: true`, and send the list back:

```bash
attendees=$(kiva connect curl google "/calendar/v3/calendars/primary/events/$eventId" --json | jq -c '[.data.data.attendees[] | if .self == true then .responseStatus = "accepted" else . end]')
kiva connect curl google "/calendar/v3/calendars/primary/events/$eventId?sendUpdates=all" -X PATCH -d "$(jq -nc --argjson a "$attendees" '{attendees: $a}')" --json
```

The answer is `accepted`, `tentative` or `declined`. For a recurring meeting, `$eventId` from a `singleEvents` read is one occurrence; the series is `recurringEventId`. Ask which one they mean before changing a series.

### Free and busy

```bash
zone=Europe/Istanbul
kiva connect curl google /calendar/v3/freeBusy -X POST -d "$(jq -nc --arg z "$zone" '{
  timeMin: "2026-12-04T09:00:00+03:00", timeMax: "2026-12-04T18:00:00+03:00", timeZone: $z,
  items: [{id: "primary"}, {id: "ayse@example.com"}]
}')" --json | jq -r '.data.data.calendars | to_entries[] | "\(.key): \([.value.busy[] | "\(.start[11:16])–\(.end[11:16])"] | join(", "))  \(.value.errors // "" | tostring)"'
```

Busy blocks are listed; everything else in the range is free. A colleague whose calendar is not shared with them shows an `errors` entry instead.

## Gmail

### Unread and recent

A list returns only ids. Read each message's headers in a second request, and keep it to about 20.

```bash
# How many are unread in the inbox.
kiva connect curl google /gmail/v1/users/me/labels/INBOX --json | jq '.data.data | {messagesUnread, threadsUnread}'

# The newest unread, with sender, subject and a snippet.
kiva connect curl google /gmail/v1/users/me/messages -d '{"q":"is:unread in:inbox","maxResults":15}' --json | jq -r '.data.data.messages[]?.id' | while read -r id; do
  kiva connect curl google "/gmail/v1/users/me/messages/$id?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date" --json \
    | jq -r '.data.data | (.payload.headers | map({(.name): .value}) | add) as $h | "\(.id)  \($h.Date // "")\n  \($h.From // "")  \($h.Subject // "")\n  \(.snippet)"'
done
```

### Find mail

`q` takes Gmail's search syntax: `from:ayse@example.com`, `to:`, `subject:invoice`, `has:attachment`, `is:unread`, `in:inbox`, `label:work`, `newer_than:2d`, `after:2026/12/01`, `before:2026/12/31`, and words or `"an exact phrase"`.

```bash
kiva connect curl google /gmail/v1/users/me/messages -d "$(jq -nc --arg q 'from:ayse@example.com subject:budget newer_than:30d' '{q: $q, maxResults: 20}')" --json | jq -r '.data.data.messages[]?.id'
```

### Read a message

The body is in base64url parts. This prints the plain-text part, or the HTML part without tags when there is no plain-text one:

```bash
kiva connect curl google "/gmail/v1/users/me/messages/$id" -d '{"format":"full"}' --json > /tmp/message.json
jq -r '.data.data.payload.headers | map(select(.name | IN("From", "To", "Cc", "Date", "Subject")) | "\(.name): \(.value)") | .[]' /tmp/message.json
jq -r '[.data.data.payload | .. | objects | select(.mimeType? == "text/plain") | .body.data // empty][0] // empty | gsub("-"; "+") | gsub("_"; "/") | @base64d' /tmp/message.json
# no plain-text part:
jq -r '[.data.data.payload | .. | objects | select(.mimeType? == "text/html") | .body.data // empty][0] // empty | gsub("-"; "+") | gsub("_"; "/") | @base64d | gsub("<[^>]*>"; "")' /tmp/message.json
```

A whole conversation is `/gmail/v1/users/me/threads/<threadId>` with `{"format":"full"}`: its `messages[]` have the same shape.

### Attachments

```bash
# Parts with a filename are attachments.
jq -r '.data.data.payload | .. | objects | select(.filename? and .filename != "") | "\(.body.attachmentId)  \(.filename)  \(.mimeType)  \(.body.size)"' /tmp/message.json

# Save one into the workspace (keep it under a few MB).
kiva connect curl google "/gmail/v1/users/me/messages/$id/attachments/$attachmentId" --json | jq -r '.data.data.data' | tr '_-' '/+' | base64 -d > /workspace/uploads/report.pdf
```

### Send (after approval)

Gmail takes the whole message, encoded, in `raw`. This builds it with jq, so non-English text in the subject and the body comes through. Leave `cc`, `inReplyTo` and `thread` empty for a new message:

```bash
msg=$(jq -nc \
  --arg to "ayse@example.com" --arg cc "" \
  --arg subject "Yarınki toplantı" \
  --arg body $'Merhaba Ayşe,\n\nYarın 10:00 uygun mu?\n\nAnıl' \
  --arg inReplyTo "" --arg thread "" '
  {raw: ([
    "To: \($to)",
    (if $cc != "" then "Cc: \($cc)" else empty end),
    "Subject: =?UTF-8?B?\($subject | @base64)?=",
    (if $inReplyTo != "" then "In-Reply-To: \($inReplyTo)", "References: \($inReplyTo)" else empty end),
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    ($body | @base64)
  ] | join("\r\n") | @base64 | gsub("\\+"; "-") | gsub("/"; "_") | gsub("=+$"; ""))}
  + (if $thread != "" then {threadId: $thread} else {} end)')
kiva connect curl google /gmail/v1/users/me/messages/send -X POST -d "$msg" --json | jq '.data.data | {id, threadId, labelIds}'
```

`labelIds` containing `SENT` confirms it went. Separate several addresses in `To` and `Cc` with commas.

### Reply (after approval)

A reply goes in the same thread and names the message it answers. Read the original's headers first:

```bash
kiva connect curl google "/gmail/v1/users/me/messages/$id?format=metadata&metadataHeaders=Message-ID&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Reply-To" --json \
  | jq '.data.data | {threadId, headers: (.payload.headers | map({(.name | ascii_downcase): .value}) | add)}'
```

Then build `msg` as in Send, with:

- `to`: the original's `reply-to`, or else its `from`.
- `subject`: the original subject with `Re: ` in front, unless it already starts with it.
- `inReplyTo`: the original's `message-id`, angle brackets included.
- `thread`: the original's `threadId`.

### Save a draft instead

When they want to look before it goes, save a draft. It appears in Gmail's Drafts. Build `msg` as in Send, then:

```bash
kiva connect curl google /gmail/v1/users/me/drafts -X POST -d "$(jq -nc --argjson m "$msg" '{message: $m}')" --json | jq -r '.data.data.id'
kiva connect curl google /gmail/v1/users/me/drafts/send -X POST -d "$(jq -nc --arg id "$draftId" '{id: $id}')" --json   # when they say send
```

### Organize

```bash
kiva connect curl google "/gmail/v1/users/me/messages/$id/modify" -X POST -d '{"removeLabelIds":["UNREAD"]}' --json   # mark read
kiva connect curl google "/gmail/v1/users/me/messages/$id/modify" -X POST -d '{"removeLabelIds":["INBOX"]}' --json    # archive
kiva connect curl google "/gmail/v1/users/me/messages/$id/modify" -X POST -d '{"addLabelIds":["STARRED"]}' --json     # star
kiva connect curl google "/gmail/v1/users/me/messages/$id/trash" -X POST --json                                     # to Trash, restorable
kiva connect curl google /gmail/v1/users/me/labels --json | jq -r '.data.data.labels[] | "\(.id)  \(.name)"'
```

## Drive

```bash
fields='files(id,name,mimeType,modifiedTime,webViewLink,owners(displayName)),nextPageToken'

# By name
kiva connect curl google /drive/v3/files -d "$(jq -nc --arg q "name contains 'budget' and trashed = false" --arg f "$fields" '{q: $q, fields: $f, pageSize: 25, orderBy: "modifiedTime desc", supportsAllDrives: true, includeItemsFromAllDrives: true}')" --json \
  | jq -r '.data.data.files[] | "\(.id)  \(.modifiedTime[0:10])  \(.name)  \(.webViewLink)"'

# By content: fullText cannot be combined with orderBy.
kiva connect curl google /drive/v3/files -d "$(jq -nc --arg q "fullText contains 'quarterly targets' and trashed = false" --arg f "$fields" '{q: $q, fields: $f, pageSize: 25, supportsAllDrives: true, includeItemsFromAllDrives: true}')" --json

# Recently changed, a folder's contents, shared with them
#   q: "trashed = false", orderBy: "modifiedTime desc"
#   q: "'<folderId>' in parents and trashed = false"
#   q: "sharedWithMe = true"
```

In `q`, strings use single quotes; write an apostrophe inside one as `\'`. Give the person `webViewLink` to open a file.

### Read a Google Doc

Export it as plain text through Drive. The text comes back at `.data.data.data`:

```bash
kiva connect curl google "/drive/v3/files/$fileId/export" -d '{"mimeType":"text/plain"}' --json \
  | jq -r 'if (.data.data.data | type) == "string" then .data.data.data else "NOT READABLE: the text was split apart" end'
```

KIVA reads a plain-text answer that contains something like `a=b` (a link with a query string, for example) as form data and splits it into pieces. When that happens, `.data.data.data` is not a string. Say the Doc could not be read here and give the person its `webViewLink`. The Docs API (`docs.googleapis.com`) answers 403 for this connection, so it is no way around this.

### Read a Sheet

The Sheets API returns JSON. List the tabs, then read a range. Percent-encode the range, because tab names can hold spaces:

```bash
kiva connect curl google "https://sheets.googleapis.com/v4/spreadsheets/$fileId" -d '{"fields":"properties.title,sheets.properties(title,gridProperties)"}' --json \
  | jq -r '.data.data.sheets[].properties | "\(.title)  \(.gridProperties.rowCount)x\(.gridProperties.columnCount)"'
kiva connect curl google "https://sheets.googleapis.com/v4/spreadsheets/$fileId/values/$(jq -rn --arg r "'Sales 2026'!A1:F50" '$r | @uri')" --json \
  | jq -r '.data.data.values[] | @tsv'
```

Other files (PDFs, Office files, images) are not readable through this route. Give the person the link.

## Google Chat

The Chat API is on its own host, so use absolute URLs. A space's `name` is already `spaces/<id>`.

```bash
# Spaces and direct messages. A direct message has no displayName.
kiva connect curl google https://chat.googleapis.com/v1/spaces -d '{"pageSize":50}' --json \
  | jq -r '.data.data.spaces[] | "\(.name)  \(.spaceType)  \(.displayName // "(direct message)")"'

# Who is in one, such as the other person in a direct message.
kiva connect curl google "https://chat.googleapis.com/v1/$space/members" --json \
  | jq -r '.data.data.memberships[] | select(.member.type == "HUMAN") | .member.displayName // .member.name'

# Recent messages, newest first.
kiva connect curl google "https://chat.googleapis.com/v1/$space/messages" -d '{"pageSize":25,"orderBy":"createTime desc"}' --json \
  | jq -r '.data.data.messages[]? | "\(.createTime[0:16])  \(.sender.displayName // .sender.name): \(.text // "")"'

# Post a message (after approval).
kiva connect curl google "https://chat.googleapis.com/v1/$space/messages" -X POST -d "$(jq -nc --arg t "On my way." '{text: $t}')" --json | jq -r '.data.data.name'
```

`createTime` is UTC.

## Tasks

```bash
# Task lists
kiva connect curl google /tasks/v1/users/@me/lists --json | jq -r '.data.data.items[] | "\(.id)  \(.title)"'

# Open tasks in one list
kiva connect curl google "/tasks/v1/lists/$listId/tasks" -d '{"showCompleted":false,"maxResults":100}' --json \
  | jq -r '.data.data.items[]? | "\(.id)  \(.due[0:10] // "no date")  \(.title)"'

# Add one, or mark one done, when they ask.
kiva connect curl google "/tasks/v1/lists/$listId/tasks" -X POST -d "$(jq -nc --arg t "Send the Q3 numbers" --arg d "2026-12-05T00:00:00.000Z" '{title: $t, due: $d}')" --json | jq -r '.data.data.id'
kiva connect curl google "/tasks/v1/lists/$listId/tasks/$taskId" -X PATCH -d '{"status":"completed"}' --json
```

Google keeps only the date of `due`: send midnight UTC of that day.

## Contacts and the directory

```bash
# Their own contacts
kiva connect curl google https://people.googleapis.com/v1/people:searchContacts -d '{"query":"ayse","readMask":"names,emailAddresses,phoneNumbers"}' --json \
  | jq -r '.data.data.results[]?.person | "\(.names[0].displayName // "")  \(.emailAddresses[0].value // "")"'

# Colleagues in their Google Workspace organization
kiva connect curl google https://people.googleapis.com/v1/people:searchDirectoryPeople -d '{"query":"ayse","readMask":"names,emailAddresses","sources":"DIRECTORY_SOURCE_TYPE_DOMAIN_PROFILE"}' --json \
  | jq -r '.data.data.people[]? | "\(.names[0].displayName // "")  \(.emailAddresses[0].value // "")"'
```

`searchContacts` can come back empty on its first call while Google prepares the index. Send it once more before you conclude there is no match. When neither finds the person, take the address from a recent message with them.
