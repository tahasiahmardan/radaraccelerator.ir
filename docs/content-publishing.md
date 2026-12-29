# Radar content publishing API v1

Send one JSON object per request to `/api/v1/content/articles` on the **web** origin
(internal API: `/v1/content/articles`). Uses the same CMS, publication clock, tags, featured
flag, image validation/scanning and public URLs as the editor. No restart per publication.

## Authentication

- The batch client uses the signed-in editor session and the normal Origin check. A publisher
  must have active admin.content access and content.manage. Import does not issue or persist keys.
- Unattended clients use HTTPS, no cookies, and `Authorization: Bearer <secret>`.
  Disabled by default. Generate 32 random bytes with a secure generator, encode as unpadded
  base64url and keep that value in the automation platform's secret store. On the **API** only,
  set `CONTENT_PUBLISHER_KEY_SHA256` to the 64-character hex SHA-256 of that exact encoded
  string (no newline) and `CONTENT_PUBLISHER_USER_ID` to an active, least-privileged content
  editor UUID. Redeploy the API to activate, rotate the digest or remove both settings.
  Suspending the account or removing content.manage stops access on the next request.
  Never commit secrets, send them in URLs or use them in browser code.
- A bearer credential is not an admin session. It cannot change other resources or take
  ownership of posts created manually. For unattended publishing, give each installation
  a dedicated actor. Only one integration key is configured at a time.

## Create and edit

POST (201) example, one request per slug:

```json
{
  "article": {
    "type": "blog", "slug": "example-export", "title": "بازار صادراتی",
    "excerpt": "نمونه خلاصه برای فهرست", "body": "متن مطلب",
    "tags": ["صادرات"], "featured": false, "status": "draft", "publishedAt": null
  }
}
```

- Title, excerpt, body and slug use the existing article schema. Type is blog or news.
  To publish, set status to published and provide publishedAt with a UTC offset or Z. A future
  time schedules visibility. Draft and archived items are not public. The optional sibling
  `cover` is an object containing `name` and `base64` (standard padded Base64, no data prefix).
  Use a real JPEG, PNG or WebP up to 512 KiB. No remote URLs or existing coverFileId values.
  Send application/json (850 KiB per request including encoding). No compressed requests.
- Save the returned id, slug and updatedAt. PUT (200) takes
  `{ "input": <complete POST object>, "expectedUpdatedAt": "<last returned updatedAt>" }`.
  Match by slug, omit cover to preserve the image. Automation can update only its own creations.
  A stale revision or duplicate POST returns 409. Never automatically turn a conflict into an
  overwrite. After a lost response check the item in the CMS before retrying.
- 400 invalid input, 401 missing/invalid credential, 403 insufficient access, 413 payload too
  large. Record per-item errors and use bounded backoff on transient failures. Article changes
  and their audit records are committed together; the audit does not contain tokens or body text.
- The news page accepts a JSON array of 1–25 POST objects (12 MiB total). Preview, confirm,
  then one authenticated POST per item. No automatic PUT. Check per-item results; a partial
  failure never requires resubmitting successful items. Editors can use the regular CMS after
  an import. Public pages are under /news/{slug}.
