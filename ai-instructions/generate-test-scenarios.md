# Generate test scenarios

This file only edits `test-cases/test-scenarios.json`.

Do not write `test.spec.js` in this pass. When the user also wants a script, finish the row, then follow [write-playwright-script.md](write-playwright-script.md).

If `test-cases/test-scenarios.json` is missing, copy `test-cases/test-scenarios.example.json` to that path and replace the sample row.

## First test case

The first test case for each role is login to the system. Place that row first among the role's scenarios.

The login case shows that the role can sign in and enter the application. Later cases for that role may start from an account that is already signed in. Do not put a feature case ahead of the login case.

If the ledger already has rows for that role and none of them is the login case, add the login case and put it first for that role.

## Where detail comes from

- **This folder only:** write `description`, `steps`, and `expected_result` from the user and from the document they attached. `proof_notes` stays a short hint. Do not invent source-file names.
- **An application repo is open beside this kit:** you may name the owning screen in `proof_notes`. The row text itself stays in user language.

## Ledger row

Append or update one object per test case. Keep every key from the example. Status for a new row is `not_run`. Leave `actual_result`, `remarks`, and `screenshots` empty until a run fills them.

| Field | Rule |
|--------|------|
| `source` | `"BRD"` when the case traces to the supplied BRD; `"APP"` when the behavior is not in that BRD |
| `description`, `steps`, `expected_result` | User-facing language only. No Playwright locators. |
| `steps` | Each item is `{ "prerequisite": "", "text": "" }`. `prerequisite` is optional. Leave it empty unless that step needs a condition the earlier steps do not create, such as the signed-in role, a scope, or a record that must already exist. Do not restate the previous step. `text` is the step. A plain string is still accepted as the step text. |
| `proof_notes` | Hint for whoever writes the script. Leave it off the scenario editor and off the QA report. |
| `tester_notes` | Leave empty when generating. Do not write suggestions or observations. The tester adds these on the report. |
| `remarks` | Leave empty on a new row. The runner writes a failure or blocked reason here. |
| `brd_reference` | Required on every `"source": "BRD"` row. Omit it on `"source": "APP"` rows. |
| `role` | One of the names in the ledger `roles` list. Leave `role_code` empty; a save fills it from the role name. |

### BRD must come from the user

Do not assume a document, control number, or requirement-id prefix.

- The user must provide the BRD: attach it, paste a path, or link to where it lives.
- If no BRD is attached and no path is given, stop and ask which document to use.
- Use the same requirement id strings the BRD uses.

`brd_reference` object:

```json
"brd_reference": {
  "document_id": "<control or id from the BRD cover>",
  "document_label": "<short name for reports>",
  "document_title": "<full title from the BRD>",
  "document_control_number": "<optional secondary id>",
  "document_version": "<optional>",
  "document_date": "<optional ISO date>",
  "architecture_module": "<optional, only if the project defines one>",
  "module_label": "<optional short module name>",
  "requirement_ids": ["<FR-id-1>", "<FR-id-2>"],
  "requirements": [
    { "id": "<FR-id-1>", "statement": "<text from the BRD row>" },
    { "id": "<FR-id-2>", "statement": "..." }
  ],
  "source_file": "<optional path for automation. Do not show this on the QA report.>"
}
```

On the HTML report, show `document_id · document_label`. Copy each `statement` from the BRD row. List every requirement id the scenario is meant to prove under `requirement_ids`.

If the user did not attach a BRD, do not invent `brd_reference`. Use `"source": "APP"` or ask.
