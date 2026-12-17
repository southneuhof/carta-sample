# File Manager plugin

Install `FileManagerPlugin` from `@southneuhof/loom/file-manager` once after
`FrameworkPlugin` from `@southneuhof/loom`.

```ts
app.use(FrameworkPlugin, frameworkOptions)
app.use(FileManagerPlugin, fileManagerOptions)
```

`FileManagerPluginOptions` supplies an opaque `root`, `operations`, and
`values`. The provider owns selection. The app owns routes, permissions,
backend paths, and URLs.

| Member | Contract |
|---|---|
| `operations.list` | `({ parentId, signal })` loads file and folder entries. |
| `operations.upload` | `(file, { parentId, signal, onProgress })` uploads into a folder. |
| `values.fromModel` | Resolves canonical `AssetValue` to a `ManagedAsset`. |
| `values.toModel` | Maps a file entry to a canonical `AssetValue` with a URL. Reject folders. |

Missing upload, create-folder, or remove operations hide the corresponding
actions. Mutations invalidate affected parent lists. Subtree removal also
evicts known child lists.

Import `ManagedAsset` from `@southneuhof/loom/file-manager` and `AssetValue`
from `@southneuhof/loom/assets`. FileManagerInput, FileInput, and ImageInput
use the value adapter for selection. Standalone AssetPicker and the
FileManager footer expose `ManagedAsset` directly. File and Image inputs
offer the picker only when the plugin is installed.

Install `adapters.assets` through `FrameworkPlugin` for direct uploads and
previews. Keep field props free of adapters. Validate backend values with
the schema and untyped assets with `AssetAdapter.read`.
