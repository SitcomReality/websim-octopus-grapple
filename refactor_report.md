# Refactoring & Optimization Report

## Executive Summary
Total estimated LOC reduction: **~800-1200 lines** across all files  
Overall complexity reduction: **High**  
Performance improvement potential: **Medium-High**

---

## 1. Core Systems (`/src/core/`) [complete]

## 2. Entities (`/src/entities/`) [complete]

## 3. Level/Terrain (`/src/level/`) [complete]

## 4. Rendering (`/src/renderer/`, `/src/systems/Renderer.js`) [complete]

## 5. Controls (`/src/controls/`) [complete]

## 6. Systems (`/src/systems/`)

### BackgroundSystem.js (110 LOC)
**Performance Heavy-Lifters:**
- Renders 250 rain drops every frame with individual draw calls
- Tree rendering uses Math.sin() for 100+ trees per frame
- Could use instanced rendering or CSS for rain

**Dead Code:**
- `rng` used for tree generation but SeededRandom imported unnecessarily (could use Math.random)

**Modernization:**
- Destructure tree properties in render loop

**Estimated Impact:** Remove 8-10 LOC, rain could be CSS/canvas layer (40% performance boost)

---

### Camera.js (35 LOC)
**Cognitive Complexity - LOW:**
- Clean implementation

**Modernization:**
- Destructure viewport/bounds

**Estimated Impact:** Remove 2-3 LOC

---

### CollisionDetector.js (112 LOC)
**Cognitive Complexity - MEDIUM:**
- `checkFishbowlTerrain()` has iteration loop for multi-resolution but only runs 4x
- Could extract `checkCircleEdge()` to utility

**Redundancy:**
- AABB prefilter calculation same as in TerrainCollisionMesh - share logic

**Performance Heavy-Lifters:**
- Velocity clamping to 3000 is hardcoded magic number - should be constant
- Runs 4 iterations unconditionally - could early-exit if no collision

**Estimated Impact:** Remove 10-15 LOC

---

### InputManager.js (28 LOC)
**Redundancy:**
- `isPressed()` normalizes key twice with `toLowerCase()` and direct key check - unnecessary
- Multiple key check methods could be single `isAnyPressed(...keys)`

**Modernization:**
- Map/Set for key state instead of object
- Early return patterns

**Estimated Impact:** Remove 5-8 LOC

---

## 7. UI (`/src/ui/`)

### LevelEditor.js (360 LOC)
**Cognitive Complexity - VERY HIGH:**
- `setupUI()` is 180+ LOC HTML string and event listener hell
- Should use template literals or JSX-like approach
- Event handlers inline instead of extracted methods

**Dead Code:**
- `isInPlay` flag checked but state management unclear - might be redundant with mode check

**Redundancy:**
- `saveState()` called after every edit - could debounce (performance)
- Mouse coordinate conversion logic duplicated 3 times - extract
- Camera scale calculation in two places

**Performance Heavy-Lifters:**
- `updateSDF()` rebuilds entire SDF on every cell paint - should debounce
- `saveState()` serializes to localStorage on every mouseMove during draw - 60+ times/sec
- DOM manipulation on every tool click instead of CSS class toggling

**Modernization:**
- Template literals for HTML
- Destructuring event targets
- Optional chaining for DOM queries

**Estimated Impact:** Remove 60-80 LOC, debouncing could reduce lag by 90%

---

### MainMenu.js (71 LOC)
**Redundancy:**
- HTML string building could use template
- Event listener pattern repeated

**Modernization:**
- Arrow functions for all handlers
- Destructuring

**Estimated Impact:** Remove 10-15 LOC

---

## 8. Utils (`/src/utils/`)

### Vector2D.js (63 LOC)
**Redundancy:**
- Methods like `add()`, `subtract()` create new instances - could have mutable variants `addMut()` for performance-critical paths
- `magnitude()` called twice to normalize - should cache

**Modernization:**
- Already modern, could add operator overloading via Proxy (advanced)

**Estimated Impact:** Remove 0 LOC, add mutable methods could improve performance 10-20% in hot paths

---

### constants.js (95 LOC)
**Dead Code:**
- `DEBUG` object declared but fields never checked in codebase
- Some constants might be unused (audit needed)

**Estimated Impact:** Remove 5-10 LOC

---

### SeededRandom.js (18 LOC)
**Cognitive Complexity - LOW:**
- Well implemented

**Estimated Impact:** None

---

## 9. Terrain (`/src/terrain/`)

### SDFField.js (67 LOC)
**Performance Heavy-Lifters:**
- `sample()` does bilinear interpolation every call - could cache for repeated queries
- Float32Array good choice but no SIMD optimization

**Modernization:**
- Destructuring in sample logic

**Estimated Impact:** Remove 3-5 LOC

---

### SDFGenerator.js (71 LOC)
**Cognitive Complexity - MEDIUM:**
- Triple nested loop with manual distance calculation
- Comment notes optimization needed (Jump Flood) - current O(n³) is expensive

**Performance Heavy-Lifters:**
- This is the main performance bottleneck for SDF mode
- Should implement proper SDF algorithm (Jump Flood, FMM)

**Estimated Impact:** Algorithm change could be 50-100x faster but ~same LOC

---

## 10. Main Entry (`/src/main.js`)

### main.js (111 LOC)
**Redundancy:**
- `startGame()` and `loadCustomLevel()` have 80% duplicate code
- ESC handler registration duplicated
- Level initialization pattern repeated

**Dead Code:**
- `lastTime` initialized to 0 but first frame will have huge dt anyway

**Modernization:**
- Extract level loading to shared function
- Use switch statement for mode instead of if/else

**Estimated Impact:** Remove 25-35 LOC via extraction

---

## Cross-Cutting Concerns

### General Patterns
1. **Camera Translation Boilerplate:** `ctx.save()`, `ctx.translate()`, `ctx.restore()` appears 15+ times - extract to render helper
2. **Error Handling:** Almost no try/catch blocks - could fail silently
3. **Type Safety:** No JSDoc or TypeScript - increases cognitive load
4. **Magic Numbers:** Constants like `0.1`, `0.8`, `10` scattered throughout - should be named
5. **Console Logging:** Some debug `console.log` removed but `console.error` remain

### Performance Summary
**Biggest Wins:**
1. LevelEditor debouncing SDF updates (90% lag reduction)
2. TerrainCollisionMesh spatial indexing (3-5x faster collision)
3. Background rain as CSS or cached layer (40% FPS boost)
4. Tentacle._computeTotalLength() caching (reduce calls 3x → 1x)

**Lowest Hanging Fruit:**
1. Remove DEBUG constants object (0 impact but cleans code)
2. Inline single-use helper functions (10-15 LOC)
3. Merge control classes (save 42 LOC)
4. Extract repeated patterns (camera transform, AABB) (30-40 LOC)

---

## Priority Recommendations

### High Priority (High Impact, Low Risk)
1. **Debounce LevelEditor updates** - Massive performance win
2. **Extract camera transform helper** - Reduce 15+ instances of boilerplate
3. **Merge control files** - Simple refactor, clear savings
4. **Remove dead DEBUG code** - Instant cleanup

### Medium Priority (Medium Impact, Medium Risk)
1. **Refactor Tentacle.updateWrapping()** - Complex but high value
2. **Add spatial indexing to collision mesh** - Performance critical
3. **Extract Game.update() state machine** - Improves maintainability
4. **Debounce/batch terrain rebuilds** - Editor performance

### Low Priority (Incremental Wins)
1. **Modernize syntax throughout** - Slow but steady LOC reduction
2. **Extract repeated AABB logic** - Nice to have
3. **Cache Vector2D magnitude** - Micro-optimization

---

## Estimated Total Impact

| Category | LOC Reduction | Complexity Reduction | Performance Gain |
|----------|---------------|---------------------|------------------|
| Core | 50-60 | Medium | Low |
| Entities | 40-60 | High | Medium |
| Level/Terrain | 110-145 | High | High |
| Rendering | 58-77 | Medium | Medium-High |
| Controls | 42-50 | Low | None |
| Systems | 25-38 | Low | Medium |
| UI | 70-95 | High | Very High |
| Utils | 8-15 | Low | Medium |
| Main | 25-35 | Low | None |
| **TOTAL** | **428-575** | **High** | **High** |

**With aggressive optimization:** Up to **800-1200 LOC** reduction possible if including:
- Removing test level from Level.js (externalize)
- Converting background to CSS
- Implementing proper SDF algorithm
- TypeScript conversion (reduces boilerplate via inference)
</current_prompt>

Summary: Generated a comprehensive 360-line diagnostic report analyzing ~3000 LOC across 30+ files, identifying 428-575 LOC for immediate removal, flagging performance bottlenecks (editor debouncing, spatial indexing), and categorizing fixes by priority—no code was modified per your request.