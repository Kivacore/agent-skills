# Microsoft 365 through Microsoft Graph

Every request here is `kiva connect curl microsoft <endpoint> ... --json`. A relative endpoint resolves against `https://graph.microsoft.com/v1.0`, and the provider's response is at `.data.data`. Check the connection and the granted scopes first (SKILL.md, step 1), and get approval before any change (step 4).

The recipes set `zone` and the `day` and `midnight` helpers from SKILL.md, step 3. Each bash call is a new shell, so put those lines in the same call as the request.

## Graph's query rules

- **Always send `$select`.** Without it Graph returns every property, which for mail includes full bodies.
- **Use `$top`** to limit a page: 25 for mail, 100 for a day of events.
- **Paging:** a response with more results has `@odata.nextLink`, an absolute `https://graph.microsoft.com/...` URL. Send it as the endpoint, with no `-d` and the same `--headers`. Stop as soon as you have enough.
- **Strings in `$filter`** use single quotes. Write an apostrophe inside one twice: `'O''Brien'`.
- **Mail `$filter` with `$orderby`:** the `$orderby` property must also appear in `$filter`, and first, or Graph answers `InefficientFilter`. For example: `"$filter": "receivedDateTime ge 2026-11-26T00:00:00Z and isRead eq false", "$orderby": "receivedDateTime desc"`. Without `$orderby`, messages come newest first.
- **Mail `$search`** cannot be combined with `$filter` or `$orderby`. Its value is wrapped in double quotes: `"$search": "\"from:ayse@example.com budget\""`.
- **Times:** events carry `{ "dateTime": "2026-12-03T10:00:00.0000000", "timeZone": "..." }`. Send `Prefer: outlook.timezone="<zone>"` so the times come back in the person's zone. An IANA name such as `Europe/Istanbul` works. A `startDateTime` or `endDateTime` without an offset is read as UTC, whatever the header says.
- **Several preferences** go in one `Prefer` header, separated by a comma: `outlook.timezone="Europe/Istanbul", outlook.body-content-type="text"`. Build the header with `jq -nc --arg z "$zone"`, as the recipes do, so the quotes stay right.

## Who they are

```bash
kiva connect curl microsoft /me -d '{"$select":"displayName,mail,userPrincipalName,jobTitle,officeLocation"}' --json | jq '.data.data'
```

## Calendar

Use `calendarView` for "what is on". It expands recurring meetings into their occurrences in the range. `/me/events` lists series masters, which is not what is on the calendar.

### Events in a range: today

```bash
zone=Europe/Istanbul
day() { local t=$(( $(date +%s) + ${1:-0} * 86400 )); TZ=$zone date -d "@$t" +%Y-%m-%d 2>/dev/null || TZ=$zone date -r "$t" +%Y-%m-%d; }
midnight() { local z; z=$(TZ=$zone date -d "$1" +%z 2>/dev/null || TZ=$zone date -j -f "%Y-%m-%d %H:%M:%S" "$1 00:00:00" +%z); echo "$1T00:00:00${z:0:3}:${z:3:2}"; }
kiva connect curl microsoft /me/calendarView \
  -d "$(jq -nc --arg s "$(midnight "$(day)")" --arg e "$(midnight "$(day 1)")" '{startDateTime: $s, endDateTime: $e, "$select": "id,subject,start,end,isAllDay,isCancelled,location,organizer,showAs,isOnlineMeeting,onlineMeeting,responseStatus", "$orderby": "start/dateTime", "$top": 100}')" \
  --headers "$(jq -nc --arg z "$zone" '{Prefer: "outlook.timezone=\"\($z)\""}')" --json \
  | jq -r '.data.data.value[] | select(.isCancelled | not) | (if .isAllDay then "all day    " else "\(.start.dateTime[11:16])–\(.end.dateTime[11:16])" end) + "  \(.subject)  \(.location.displayName // "")  [\(.showAs), \(.responseStatus.response)]"'
```

- For a week, use `midnight` of the first day and of the day after the last.
- `showAs` is `free`, `tentative`, `busy`, `oof` or `workingElsewhere`. `responseStatus.response` is the person's own answer: `organizer`, `accepted`, `tentativelyAccepted`, `declined` or `notResponded`.
- The Teams link is `onlineMeeting.joinUrl`.
- A busy day can have a `@odata.nextLink`: follow it.

### Other calendars

```bash
kiva connect curl microsoft /me/calendars -d '{"$select":"id,name,isDefaultCalendar,canEdit,owner","$top":50}' --json | jq -r '.data.data.value[] | "\(.id)  \(.name)  default=\(.isDefaultCalendar)"'
```

Read one with `/me/calendars/{calendarId}/calendarView`, with the same parameters as above.

### One event in full

```bash
kiva connect curl microsoft "/me/events/$eventId" \
  -d '{"$select":"subject,body,start,end,location,attendees,organizer,onlineMeeting,webLink,recurrence,seriesMasterId,type"}' \
  --headers "$(jq -nc --arg z "$zone" '{Prefer: "outlook.timezone=\"\($z)\", outlook.body-content-type=\"text\""}')" --json \
  | jq '.data.data | {subject, start: .start.dateTime, end: .end.dateTime, organizer: .organizer.emailAddress.address, attendees: [(.attendees // [])[] | "\(.emailAddress.address) (\(.status.response))"], join: .onlineMeeting.joinUrl, body: .body.content}'
```

### Create an event (after approval)

Attendees get an invitation as soon as it is created. Times are wall-clock times in the zone you name.

```bash
zone=Europe/Istanbul
kiva connect curl microsoft /me/events -X POST -d "$(jq -nc --arg z "$zone" '{
  subject: "Q3 budget review",
  body: {contentType: "Text", content: "Agenda: numbers, open questions."},
  start: {dateTime: "2026-12-04T10:00:00", timeZone: $z},
  end: {dateTime: "2026-12-04T10:30:00", timeZone: $z},
  location: {displayName: "Room 4"},
  attendees: [{emailAddress: {address: "ayse@example.com", name: "Ayşe"}, type: "required"}],
  isOnlineMeeting: true, onlineMeetingProvider: "teamsForBusiness"
}')" --json | jq '.data.data | {id, subject, start, end, webLink, join: .onlineMeeting.joinUrl}'
```

Leave out `attendees` for a personal block, and `isOnlineMeeting` and `onlineMeetingProvider` when it needs no Teams link. An all-day event has `isAllDay: true`, with `start` and `end` at midnight and `end` on the next day.

### Change, cancel, respond (after approval)

```bash
# Move it: send only what changes. Attendees get an update.
kiva connect curl microsoft "/me/events/$eventId" -X PATCH -d "$(jq -nc --arg z "$zone" '{start: {dateTime: "2026-12-04T11:00:00", timeZone: $z}, end: {dateTime: "2026-12-04T11:30:00", timeZone: $z}}')" --json

# Cancel a meeting they organize: attendees get the cancellation and the comment.
kiva connect curl microsoft "/me/events/$eventId/cancel" -X POST -d '{"comment":"Moving this to next week."}' --json

# Remove an event with no attendees, or one they do not organize, from their own calendar.
kiva connect curl microsoft "/me/events/$eventId" -X DELETE --json

# Answer an invitation: accept, tentativelyAccept or decline. sendResponse emails the organizer.
kiva connect curl microsoft "/me/events/$eventId/accept" -X POST -d '{"comment":"See you there.","sendResponse":true}' --json
```

Only the organizer can change the time or the attendees. For a recurring meeting, `$eventId` from `calendarView` is one occurrence; the series is `seriesMasterId`. Ask which one they mean before changing a series.

### Free and busy

For the person and colleagues in the same organization:

```bash
kiva connect curl microsoft /me/calendar/getSchedule -X POST -d "$(jq -nc --arg z "$zone" '{
  schedules: ["me@example.com", "ayse@example.com"],
  startTime: {dateTime: "2026-12-04T09:00:00", timeZone: $z},
  endTime: {dateTime: "2026-12-04T18:00:00", timeZone: $z},
  availabilityViewInterval: 30
}')" --json | jq -r '.data.data.value[] | "\(.scheduleId)  \(.availabilityView)"'
```

`availabilityView` has one digit for each interval from `startTime`: `0` free, `1` tentative, `2` busy, `3` out of office, `4` working elsewhere. Their own address comes from `/me` (`mail`). `scheduleItems` lists the busy blocks.

## Mail

### Unread and recent

```bash
# How many are unread.
kiva connect curl microsoft /me/mailFolders/inbox -d '{"$select":"unreadItemCount,totalItemCount"}' --json | jq '.data.data'

# Unread in the inbox, newest first.
kiva connect curl microsoft /me/mailFolders/inbox/messages \
  -d '{"$filter":"isRead eq false","$select":"id,subject,from,receivedDateTime,bodyPreview,hasAttachments,importance","$top":25}' --json \
  | jq -r '.data.data.value[] | "\(.receivedDateTime[0:16])  \(.from.emailAddress.name) <\(.from.emailAddress.address)>  \(.subject)\n    \(.bodyPreview[0:160])"'
```

`receivedDateTime` is UTC, whatever the `Prefer` header says. Add the person's offset before you show it, or say that it is UTC.

### Find mail

```bash
# Free-text search (KQL): from:, to:, subject:, hasAttachments:true, received>=2026-11-01
kiva connect curl microsoft /me/messages \
  -d "$(jq -nc --arg q "from:ayse@example.com budget" '{"$search": "\"\($q)\"", "$select": "id,subject,from,receivedDateTime,bodyPreview", "$top": 25}')" --json \
  | jq -r '.data.data.value[] | "\(.id)\n  \(.receivedDateTime[0:10])  \(.from.emailAddress.address)  \(.subject)"'

# An exact filter, such as one sender since a date.
kiva connect curl microsoft /me/messages \
  -d "$(jq -nc --arg f "receivedDateTime ge 2026-11-01T00:00:00Z and from/emailAddress/address eq 'ayse@example.com'" '{"$filter": $f, "$orderby": "receivedDateTime desc", "$select": "id,subject,receivedDateTime,bodyPreview", "$top": 25}')" --json
```

### Read a message

```bash
kiva connect curl microsoft "/me/messages/$messageId" \
  -d '{"$select":"subject,from,toRecipients,ccRecipients,receivedDateTime,body,hasAttachments,conversationId,webLink"}' \
  --headers '{"Prefer":"outlook.body-content-type=\"text\""}' --json \
  | jq -r '.data.data | "From: \(.from.emailAddress.address)\nTo: \([.toRecipients[].emailAddress.address] | join(", "))\nDate: \(.receivedDateTime)\nSubject: \(.subject)\n\n\(.body.content)"'
```

The whole conversation: `"$filter": "conversationId eq '<conversationId>'"` on `/me/messages`, then sort by `receivedDateTime` with jq.

### Attachments

```bash
kiva connect curl microsoft "/me/messages/$messageId/attachments" -d '{"$select":"id,name,contentType,size"}' --json | jq -r '.data.data.value[] | "\(.id)  \(.name)  \(.contentType)  \(.size)"'

# Save one into the workspace (keep it under a few MB), for example to show it on the canvas.
kiva connect curl microsoft "/me/messages/$messageId/attachments/$attachmentId" --json | jq -r '.data.data.contentBytes' | base64 -d > /workspace/uploads/report.pdf
```

### Send, reply, forward (after approval)

These return 202 with no body. Check the result in Sent Items afterwards.

```bash
kiva connect curl microsoft /me/sendMail -X POST -d "$(jq -nc --arg to "ayse@example.com" --arg subject "Q3 budget" --arg body $'Hi Ayşe,\n\nThe numbers are attached in the shared folder.\n\nBest' '{
  message: {
    subject: $subject,
    body: {contentType: "Text", content: $body},
    toRecipients: [$to | split(",")[] | {emailAddress: {address: .}}]
  },
  saveToSentItems: true
}')" --json

# Reply, or reply all, to a message. The comment goes above the quoted original.
kiva connect curl microsoft "/me/messages/$messageId/reply" -X POST -d "$(jq -nc --arg c "Thanks, that works for me." '{comment: $c}')" --json
kiva connect curl microsoft "/me/messages/$messageId/replyAll" -X POST -d "$(jq -nc --arg c "Thanks all." '{comment: $c}')" --json

# Forward
kiva connect curl microsoft "/me/messages/$messageId/forward" -X POST -d "$(jq -nc --arg c "FYI" --arg to "ali@example.com" '{comment: $c, toRecipients: [{emailAddress: {address: $to}}]}')" --json

# Check: the newest sent message.
kiva connect curl microsoft /me/mailFolders/sentitems/messages -d '{"$select":"subject,toRecipients,sentDateTime","$top":1}' --json | jq '.data.data.value[0]'
```

Add `ccRecipients` and `bccRecipients` the same way as `toRecipients`. For HTML, use `contentType: "HTML"`.

### Save a draft instead

When they want to look before it goes, or are unsure, save a draft. It appears in Outlook's Drafts, and `webLink` opens it.

```bash
kiva connect curl microsoft /me/messages -X POST -d "$(jq -nc '{subject: "Q3 budget", body: {contentType: "Text", content: "Draft text"}, toRecipients: [{emailAddress: {address: "ayse@example.com"}}]}')" --json | jq '.data.data | {id, webLink}'
kiva connect curl microsoft "/me/messages/$draftId/send" -X POST --json   # when they say send
```

### Organize

```bash
kiva connect curl microsoft "/me/messages/$messageId" -X PATCH -d '{"isRead":true}' --json
kiva connect curl microsoft "/me/messages/$messageId" -X PATCH -d '{"flag":{"flagStatus":"flagged"}}' --json
# Move: inbox, archive, deleteditems, junkemail, or a folder id from /me/mailFolders.
kiva connect curl microsoft "/me/messages/$messageId/move" -X POST -d '{"destinationId":"archive"}' --json
kiva connect curl microsoft /me/mailFolders -d '{"$select":"id,displayName,unreadItemCount,totalItemCount","$top":50}' --json | jq -r '.data.data.value[] | "\(.id)  \(.displayName)  unread=\(.unreadItemCount)"'
```

Moving to `deleteditems` is how to delete: the person can still restore it.

## OneDrive and SharePoint

```bash
# Recently used
kiva connect curl microsoft /me/drive/recent -d '{"$top":20}' --json | jq -r '.data.data.value[] | "\(.lastModifiedDateTime[0:10])  \(.name)  \(.webUrl)"'

# Search their OneDrive. The query is in the path: write a space as %20 and an apostrophe as two.
kiva connect curl microsoft "/me/drive/root/search(q='q3%20budget')" -d '{"$select":"id,name,webUrl,lastModifiedDateTime,size,parentReference","$top":25}' --json \
  | jq -r '.data.data.value[] | "\(.id)  \(.name)  \(.webUrl)"'

# A folder: the root, or an item id.
kiva connect curl microsoft /me/drive/root/children -d '{"$select":"id,name,folder,size,lastModifiedDateTime,webUrl","$top":100}' --json
kiva connect curl microsoft "/me/drive/items/$itemId/children" -d '{"$select":"id,name,folder,size,webUrl","$top":100}' --json

# Shared with them
kiva connect curl microsoft /me/drive/sharedWithMe --json | jq -r '.data.data.value[] | "\(.name)  \(.webUrl)"'

# SharePoint sites they follow, and a search across sites.
kiva connect curl microsoft /me/followedSites -d '{"$select":"id,displayName,webUrl"}' --json
kiva connect curl microsoft /sites -d '{"search":"marketing","$select":"id,displayName,webUrl"}' --json
```

Give the person the `webUrl` to open a file. Reading a file's contents through this route is not reliable: Graph answers `/content` with the file itself, and non-JSON content can come back altered.

## Teams chats

```bash
# Recent chats
kiva connect curl microsoft /me/chats -d '{"$expand":"lastMessagePreview","$orderby":"lastMessagePreview/createdDateTime desc","$top":20}' --json \
  | jq -r '.data.data.value[] | "\(.id)  \(.topic // .chatType)  \(.lastMessagePreview.createdDateTime[0:16] // "")  \(.lastMessagePreview.body.content // "" | gsub("<[^>]*>"; "") | .[0:100])"'

# Messages in one chat, newest first. The body is HTML: strip the tags.
kiva connect curl microsoft "/chats/$chatId/messages" -d '{"$top":20,"$orderby":"createdDateTime desc"}' --json \
  | jq -r '.data.data.value[] | select(.messageType == "message") | "\(.createdDateTime[0:16])  \(.from.user.displayName // "?"): \(.body.content | gsub("<[^>]*>"; ""))"'

# Post a message (after approval)
kiva connect curl microsoft "/chats/$chatId/messages" -X POST -d "$(jq -nc --arg t "On my way." '{body: {content: $t}}')" --json
```

Channel messages need permissions an administrator grants. Expect a 403 there.

## Colleagues

```bash
# By name or address, in their organization.
kiva connect curl microsoft /users -d "$(jq -nc --arg f "startswith(displayName,'Ayşe') or startswith(mail,'ayse')" '{"$filter": $f, "$select": "displayName,mail,jobTitle,department", "$top": 10}')" --json \
  | jq -r '.data.data.value[] | "\(.displayName)  <\(.mail)>  \(.jobTitle // "")"'
```

When a lookup is not allowed, take the address from a recent message with that person instead.
