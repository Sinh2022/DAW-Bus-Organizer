# Contributing to Porgan

Thank you for helping improve **Porgan**!

## Development Setup
1. Review [Building from Source](docs/BUILDING.md) to set up Python, Node.js, and Rust.
2. Always run the full automated test suite before submitting a Pull Request:
   ```powershell
   python tests/test_all.py
   ```
   All 18 test groups must pass (`ALL 18 TESTS PASSED!`).

## Common Ways to Contribute

### 1. Extending Track Classification Keywords
- Edit `engine/core/classifier.py` (13 built-in instrument bus regex tables).
- Keep regexes word-boundary safe (`_compile_keywords`) so short tokens like `ag` or `oh` do not match unrelated words.

### 2. Adding or Improving a DAW Handler
- Create or update `engine/daws/<name>.py` following the standard return dictionary (`daw`, `output_path`, `note`, `groups`, `silence_stats`).
- Respect `bus_override_scope` automatically by calling `classify_track(name, group_vocals=group_vocals)`.
- Register the extension in `engine/core/dispatcher.py` and `engine/core/inspector.py`.
- Add integration tests (including silence splitting and idempotency) in `tests/test_all.py`.

### 3. Adding or Updating Documentation Translations
- Translation files live in `docs/i18n/` (`README.vi.md`, `README.ja.md`, `README.ko.md`, `README.zh-CN.md`).
- Keep the top language switcher bar synchronized across `README.md` and all files in `docs/i18n/`.
