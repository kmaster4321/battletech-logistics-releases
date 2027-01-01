# Private clan emblems

Official clan emblem images are not part of this public repository and are not bundled in the installer. The app uses a built-in original placeholder emblem unless a private PNG is present in the app-data folder.

## Where the app looks

```
%APPDATA%\BattletechLogistics\emblems\
```

Use these exact filenames:

| Color scheme | Filename |
| --- | --- |
| Diamond Shark | `diamond-shark.png` |
| Ghost Bear | `ghost-bear.png` |
| Jade Falcon | `jade-falcon.png` |
| Nova Cat | `nova-cat.png` |
| Seafox | `seafox.png` |
| Widowmaker | `widowmaker.png` |
| Wolf | `wolf.png` |

If a file is missing or is not a valid PNG, that scheme falls back to the built-in placeholder.

## Import

In Settings, **Import emblem pack…** accepts:

- a `.zip` that contains the PNG files
- a folder of PNG files
- one or more individual PNG files

Only the filenames above are imported. Other files are ignored or reported. Each PNG must be a real PNG and no larger than 5 MB.

## Size guidance

Transparent PNGs around 256×256 to 512×512 pixels work well in the sidebar. Larger images are scaled down. Keep each file under 5 MB.

## Remove

**Remove custom emblems** deletes the emblems folder. The app then uses the built-in placeholders again.
