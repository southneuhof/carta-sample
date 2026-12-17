---
title: Files
description: Upload a product photo, select a stored file, or import a local file.
---
A product photo has to survive a reload. A CSV import may only need the file until the form submits. Decide how long to keep the file before choosing the input.

```text
Use $carta-design to add one optional photo to Products.
Accept JPEG and PNG files up to 5 MB. Let an editor upload
a photo or choose one they can already access.
Define how replacement, removal, and cancellation affect
a file that another product uses. Stop for review.
```

After approval, ask `$carta-build-module` to implement the change with `$carta-forms`. Check storage before uploading.

```sh
pnpm module:preflight -- --needs api,web,test,storage
```

## Photo uploads

Use the default asset mode to keep the photo with the product.

```ts
const photoInput = {
	renderer: 'image',
	props: {
		accept: ['image/jpeg', 'image/png'],
		maxSize: 5,
	},
} as const
```

`maxSize` sets the limit in megabytes. Enforce the same limit on the server. A single field holds `null` or an `AssetValue` with `kind: 'file'`, `id`, `name`, and `url`. Use `multi: true` for several files and `file` for other document types.

The starter handles uploads in `apps/web/src/framework/adapters/storage.ts`.

1. The browser sends the file name, content type, and size to `POST /files/presigned-url`.
2. The browser sends the bytes to the returned upload URL with the specified method and headers.
3. The asset adapter returns the stored value to the input. The [form](/docs/loom/forms/) saves the reference with the product.

An upload can finish before the user saves the product. Decide how to clean up canceled drafts. Check whether other products use a file before deleting it.

## File picker

In `apps/web/src/framework/authenticated.ts`, install `FrameworkPlugin` first for uploads and previews, then `FileManagerPlugin` for the picker.

`apps/web/src/framework/adapters/fileManager.ts` sets the root folder and available actions. The starter lists files under `uploads/`. The adapter converts the selected file to a stored value. Users cannot select a folder as a file. The picker hides actions the provider omits.

## Local imports

For a one-time import, use `renderer: 'file'` with `props: { mode: 'file' }`. The draft holds a browser `File` and needs no asset adapter. Read the bytes in `submit` and send the format the API expects. Check the file size and the imported data separately.

## Shared files

Upload a photo and reopen the product. Check the preview. Select the same photo for a second product, then remove it from the first. Check both products against the cleanup rule.

If an upload fails, inspect the API response and storage request separately. Keep signed URLs out of reports.
