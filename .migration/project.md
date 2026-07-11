# project — radix → base-ui + TypeScript + Tailwind v4

2026-07-04 · Whole-project migration. Verdict: complete. Final build + typecheck
green; dev server boots clean.

## What changed (summary)

1. **Tailwind v3 → v4.** Removed `tailwind.config.js`, `postcss.config.js`,
   `tailwindcss-animate`. Added `@tailwindcss/vite` plugin + `tw-animate-css`.
   `index.css` rewritten to v4 `@import "tailwindcss"` + `@theme inline` +
   `@custom-variant dark`. shadcn `init` further merged the `base-nova`
   preset (Geist font, sidebar/chart tokens, oklch palette).
2. **Vite 4 → 8, @vitejs/plugin-react 6.** Required because
   `@tailwindcss/vite@4` needs Vite ≥ 5.
3. **React 18 → 19** (+ `@types/react`/`@types/react-dom` aligned to 19).
   Required because `@base-ui/react` and modern `lucide-react` target React 19.
4. **JavaScript → TypeScript.** `tsc -b` strict, `verbatimModuleSyntax`,
   `noUnusedLocals`/`noUnusedParameters`. UI primitives + lib + component
   props are properly typed; backend payload shapes are pragmatic interfaces
   (`[key: string]: unknown`) per the "UI+lib strict" scope. tsconfig uses
   `ignoreDeprecations: "6.0"` (baseUrl) and a composite `tsconfig.node.json`
   for the Vite config.
5. **shadcn init on Base UI** (`base-nova` style, `components.json` created).
   `npx shadcn@latest add button dialog input textarea label` regenerated the
   4 hand-rolled primitives as real `@base-ui/react` variants + added `label`.
6. **Radix removed.** `@radix-ui/react-dialog` and `@radix-ui/react-slot`
   uninstalled; 0 radix references remain in `src/`.
7. **All source renamed `.jsx`/`.js` → `.tsx`/`.ts`**, `index.html` script
   src updated to `/src/main.tsx`.

## Dependency swap

| removed | added |
| --- | --- |
| `@radix-ui/react-dialog` | `@base-ui/react` (^1.6.0) |
| `@radix-ui/react-slot` | `@tailwindcss/vite` |
| `tailwindcss-animate` | `tw-animate-css` |
| `postcss`, `autoprefixer` (via v4 swap) | `typescript`, `@types/{react,react-dom,node}` |
| `vite@4`, `@vitejs/plugin-react@4` | `vite@8`, `@vitejs/plugin-react@6` |
| `react@18` / `react-dom@18` | `react@19` / `react-dom@19` |
| `lucide-react@0.344` | `lucide-react@latest` |
| `tailwindcss@3` | `tailwindcss@4` |

## App-code sweep (Phase 4)

- Dialog consumers (`PersonaEditor.tsx`, `BookingModal.tsx`): `onOpenChange`
  signature widened to `(open, eventDetails)`; existing single-arg setters
  pass through unchanged. No `asChild` anywhere. See `dialog.md`.
- Button consumers (`PersonaEditor.tsx`): no `asChild` → `render` rewrites
  needed. See `button.md`.
- `react-day-picker` (`BookingCalendar.tsx`) and the bespoke amber form
  inputs in `BookingForm/BookingModal` were intentionally NOT restyled to
  shadcn primitives (out of scope).

## Final build result

`npm run build` (`tsc -b && vite build`) → ✓ 2922 modules transformed, built
in ~420ms. `npx tsc -b` → 0 errors. `npm run dev` → Vite ready on :3002
(port 3001 was busy). Baseline build (pre-migration) was also green.

## What's left on Radix

Derived from disk: scan `src/` for `radix-ui` / `@radix-ui` → **0 wrappers
remain on Radix**.
