# Architecture Explorer

This repository-local copy uses the bundled offline scanner and resolves the project's local TypeScript compiler, including TSX/JSX parsing.

Run from the repository root:

```powershell
python tools/architecture-explorer/explorer.py scan .
python tools/architecture-explorer/explorer.py validate .
Start-Process .\.architecture-explorer\index.html
```

Outputs:

- `.architecture-explorer/index.html` — standalone offline viewer
- `.architecture-explorer/graph.json` — evidence-bearing scan graph

The scan is read-only and excludes dependency/build folders and common secret files. It performs static analysis only; unresolved calls and runtime behavior remain explicitly marked in the graph.
