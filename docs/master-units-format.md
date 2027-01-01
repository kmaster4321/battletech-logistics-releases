# Master unit import and export format

Battletech Logistics 1.2.0 imports and exports Master Unit List records as UTF-8 JSON. This file is the contract for producing a data file outside the app. Do not commit private unit data to this public repository.

## File shape

```json
{
  "format": "battletech-logistics-master-units",
  "version": 1,
  "units": []
}
```

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `format` | string | yes | Must be exactly `battletech-logistics-master-units`. |
| `version` | number | yes | Must be `1`. |
| `units` | array | yes | Each entry is one master unit object. |

The app rejects the file if `format` or `version` is wrong, or if `units` is not an array. Individual unit errors are reported per row and do not delete existing master units.

## Import rules

- `id` is optional. If present it is ignored and a new id is generated.
- `pdfAttachments` is optional. If omitted, the imported unit gets an empty list. Attached PDF bytes are not part of this format.
- A unit is skipped when its name exactly matches an existing master unit name. The match is case-sensitive and ignores only leading and trailing whitespace. `Atlas` and `atlas` are different names. There is no replace option.
- A unit is also skipped when an earlier valid entry in the same import file already has that exact trimmed name. The first entry is kept.
- Import never deletes or overwrites existing master units, and never changes campaign copies.
- The preview reports counts by type, invalid rows, and skipped names before anything is written. The result summary uses the form `Added 212, skipped 8 with existing names`, with the skipped names available in a list.

## Common fields

Every unit object uses these fields. Names and types match `MasterUnit` in `src/shared/types.ts`.

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | string | no | Ignored on import. Present on export. |
| `type` | string | yes | One of `mech`, `fighter`, `tank`, `infantry`, `battleArmor`, `smallShip`, `dropship`, `spaceShip`. |
| `name` | string | yes | Non-empty. |
| `tonnage` | number | yes | Finite number. |
| `cost` | number | yes | Finite number. |
| `armorTonnage` | number | yes | Finite number. |
| `armorPointsTotal` | number | yes | Finite number. |
| `ammoTonnage` | number | yes | Finite number. |
| `ammoBreakdown` | object | yes | Map of ammo type name to tonnage number. Use `{}` when empty. |
| `weaponry` | string | yes | May be empty. |
| `numberOfUnits` | number | yes | Finite number. Use `1` unless the record represents a grouped count. |
| `bv` | number | yes | Finite number. |
| `sourceBook` | string | yes | May be empty. |
| `introduced` | string | yes | May be empty. Year text is fine, for example `"3025"`. |
| `pdfAttachments` | array | no | On export, each item is `{ "id": string, "filename": string, "storedName": string }`. Import ignores attachment contents and stores `[]` unless you are only round-tripping inside the app. External files should omit this field or use `[]`. |

Numbers must be JSON numbers, not numeric strings.

## Exclusive fields by type

### `mech`

| Field | Type |
| --- | --- |
| `walkMp` | number |
| `runMp` | number |
| `jumpMp` | number |
| `engine` | string |

### `fighter`

| Field | Type |
| --- | --- |
| `safeThrust` | number |
| `maxThrust` | number |
| `fighterType` | string |
| `engine` | string |

### `tank`

| Field | Type |
| --- | --- |
| `crewCount` | number |
| `cruiseMp` | number |
| `flankMp` | number |
| `motiveType` | string |

### `infantry`

| Field | Type |
| --- | --- |
| `walkMp` | number |
| `runMp` | number |
| `motiveType` | string |
| `squadSize` | number |
| `totalTroopers` | number |

### `battleArmor`

| Field | Type |
| --- | --- |
| `walkMp` | number |
| `runMp` | number |
| `motiveType` | string |
| `squadSize` | number |
| `totalTroopers` | number |

### `smallShip`

| Field | Type |
| --- | --- |
| `safeThrust` | number |
| `maxThrust` | number |
| `shape` | string |
| `engine` | string |

### `dropship`

| Field | Type |
| --- | --- |
| `mechCapacity` | number |
| `fighterCapacity` | number |
| `superHeavyVehicleCapacity` | number |
| `heavyVehicleCapacity` | number |
| `lightVehicleCapacity` | number |
| `battleArmorCapacity` | number |
| `infantryCapacity` | number |
| `smallCraftCapacity` | number |
| `cargoCapacity` | number |
| `dropcollarUsage` | number |

### `spaceShip`

| Field | Type |
| --- | --- |
| `dockingCollars` | number |
| `cargoCapacity` | number |
| `smallCraftCapacity` | number |
| `fighterCapacity` | number |

## Example

```json
{
  "format": "battletech-logistics-master-units",
  "version": 1,
  "units": [
    {
      "type": "mech",
      "name": "Example Wasp WSP-1A",
      "tonnage": 20,
      "cost": 1641600,
      "armorTonnage": 3,
      "armorPointsTotal": 48,
      "ammoTonnage": 1,
      "ammoBreakdown": { "SRM-2": 1 },
      "weaponry": "1 Medium Laser, 1 SRM-2",
      "numberOfUnits": 1,
      "bv": 384,
      "sourceBook": "TRO 3039",
      "introduced": "2464",
      "walkMp": 6,
      "runMp": 9,
      "jumpMp": 6,
      "engine": "120 Fusion"
    }
  ]
}
```

Export writes the same wrapper and includes each unit's current `id` and `pdfAttachments`. A later import still regenerates ids.
