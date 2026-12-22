# Contributing

Ideas, bug reports and new tweaks are welcome.

## Where things are

| Path | What |
| --- | --- |
| `app/tweaks.js` | Every tweak and profile |
| `app/engine.js` | Reads, changes, backs up and restores values |
| `app/checks.js` | Turns PC data into tips |
| `app/ps/` | Small PowerShell scripts for things the registry cannot do |
| `app/ui/` | The interface, plain JavaScript without a framework |
| `test/` | Tests, run with `npm test` |

## Rules for a new tweak

1. It has a real, explainable effect. Link a source in your pull request.
2. It is a registry or `powercfg` value. Prefer `HKCU`. Values in `HKLM` or `Policies` are marked "Admin" automatically.
3. It can be undone.
4. It does not weaken security (Defender, firewall, updates, memory integrity, UAC, parental controls). A test checks this.
5. Name and text exist in German and English, and say honestly how much it helps.

## Before you open a pull request

Run `npm test`. It uses a simulated Windows, so your own settings stay untouched. GitHub Actions then repeats it on a real Windows machine: every option on, everything undone, compared value by value.
