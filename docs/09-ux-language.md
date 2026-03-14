# JackWriter — UX Language

## 1. Design Tokens

Design tokens are the single source of truth for all visual properties. They are defined in JSON and compiled to:
- **CSS custom properties** for the web app
- **Rust constants** for the TUI

### 1.1 Token Source (`packages/shared-tokens/tokens.json`)

```json
{
  "color": {
    "bg": {
      "primary":   { "light": "#FFFFFF", "dark": "#1E1E1E" },
      "secondary": { "light": "#F5F5F5", "dark": "#252526" },
      "elevated":  { "light": "#FFFFFF", "dark": "#2D2D30" },
      "accent":    { "light": "#0078D4", "dark": "#0078D4" }
    },
    "fg": {
      "primary":   { "light": "#1E1E1E", "dark": "#D4D4D4" },
      "secondary": { "light": "#6E6E6E", "dark": "#858585" },
      "muted":     { "light": "#A0A0A0", "dark": "#5A5A5A" },
      "accent":    { "light": "#0078D4", "dark": "#4FC1FF" },
      "error":     { "light": "#D13438", "dark": "#F48771" },
      "success":   { "light": "#107C10", "dark": "#89D185" },
      "warning":   { "light": "#CA5010", "dark": "#CCA700" }
    },
    "border": {
      "default":   { "light": "#E0E0E0", "dark": "#3E3E42" },
      "focused":   { "light": "#0078D4", "dark": "#0078D4" }
    },
    "syntax": {
      "heading":   { "light": "#0078D4", "dark": "#4FC1FF" },
      "bold":      { "light": "#1E1E1E", "dark": "#D4D4D4" },
      "italic":    { "light": "#6E6E6E", "dark": "#858585" },
      "code":      { "light": "#A31515", "dark": "#CE9178" },
      "link":      { "light": "#0078D4", "dark": "#4FC1FF" },
      "blockquote":{ "light": "#6E6E6E", "dark": "#858585" }
    }
  },
  "spacing": {
    "xs":  4,
    "sm":  8,
    "md":  16,
    "lg":  24,
    "xl":  32,
    "xxl": 48
  },
  "typography": {
    "fontFamily": {
      "editor": "'JetBrains Mono', 'Cascadia Code', 'Fira Code', monospace",
      "ui":     "'Inter', 'Segoe UI', system-ui, sans-serif",
      "tui":    "terminal_default"
    },
    "fontSize": {
      "xs":    11,
      "sm":    12,
      "base":  14,
      "md":    16,
      "lg":    20,
      "xl":    24,
      "xxl":   32
    },
    "lineHeight": {
      "tight":   1.3,
      "normal":  1.6,
      "relaxed": 1.8
    }
  },
  "layout": {
    "statusBarHeight": 24,
    "toolbarHeight":   40,
    "sidebarWidth": {
      "collapsed": 0,
      "default":   240,
      "max":       400
    },
    "editorMinWidth":  "60%",
    "panelMinWidth":   200,
    "borderRadius": {
      "none":  0,
      "sm":    2,
      "md":    4,
      "lg":    8
    }
  },
  "animation": {
    "tooltipDelay":    300,
    "transitionFast":  100,
    "transitionNormal": 200,
    "transitionSlow":  400
  },
  "interaction": {
    "focusRingWidth":  2,
    "focusRingColor":  "color.border.focused",
    "focusRingOffset": 1,
    "scrollbarWidth":  8
  }
}
```

### 1.2 Generated CSS (`packages/shared-tokens/dist/tokens.css`)

```css
/* Auto-generated from tokens.json — do not edit manually */
:root {
  --jw-color-bg-primary: #FFFFFF;
  --jw-color-bg-secondary: #F5F5F5;
  --jw-color-bg-elevated: #FFFFFF;
  --jw-color-bg-accent: #0078D4;
  --jw-color-fg-primary: #1E1E1E;
  --jw-color-fg-secondary: #6E6E6E;
  /* ... */
  --jw-spacing-xs: 4px;
  --jw-spacing-sm: 8px;
  --jw-spacing-md: 16px;
  /* ... */
  --jw-font-editor: 'JetBrains Mono', 'Cascadia Code', 'Fira Code', monospace;
  --jw-font-ui: 'Inter', 'Segoe UI', system-ui, sans-serif;
  /* ... */
}

[data-theme="dark"] {
  --jw-color-bg-primary: #1E1E1E;
  --jw-color-bg-secondary: #252526;
  /* ... */
}
```

### 1.3 Generated Rust Constants (`packages/shared-tokens/dist/tokens.rs`)

```rust
// Auto-generated from tokens.json — do not edit manually
pub mod color {
    pub mod bg {
        pub const PRIMARY_LIGHT: &str = "#FFFFFF";
        pub const PRIMARY_DARK: &str = "#1E1E1E";
        // ...
    }
    pub mod syntax {
        pub const HEADING_LIGHT: &str = "#0078D4";
        pub const HEADING_DARK: &str = "#4FC1FF";
        // ...
    }
}

pub mod spacing {
    pub const XS: u16 = 4;
    pub const SM: u16 = 8;
    pub const MD: u16 = 16;
    pub const LG: u16 = 24;
    pub const XL: u16 = 32;
    pub const XXL: u16 = 48;
}

pub mod typography {
    pub const FONT_SIZE_BASE: u16 = 14;
    // ...
}
```

---

## 2. Interaction Patterns

### 2.1 Shared Patterns (TUI + Web)

| Pattern | TUI Implementation | Web Implementation |
|---|---|---|
| **Command Palette** | Centered overlay, fuzzy search, Ctrl+/ | Modal overlay, fuzzy search, Ctrl+Shift+P |
| **Panel Toggle** | Split-pane resize animation | Sidebar slide animation |
| **Save Indicator** | Status bar: "Saved" / "Modified *" | Tab title prefix `*`; status bar indicator |
| **Sync Status** | Status bar icon: `●` synced, `◌` syncing, `○` disconnected | Status bar badge with same labels |
| **Error Display** | Red status bar flash + message | Toast notification + status bar |
| **Confirmation** | Centered yes/no dialog | Modal dialog with buttons |
| **Progress** | Status bar progress: `[████░░]` | Progress bar component |
| **Notification** | Status bar message (3s auto-dismiss) | Toast notification (3s auto-dismiss) |

### 2.2 Keyboard Shortcuts (Shared)

| Action | Shortcut | Category |
|---|---|---|
| Save | Ctrl+S | File |
| Quit / Close | Ctrl+Q (TUI) / Ctrl+W (Web) | File |
| Undo | Ctrl+Z | Edit |
| Redo | Ctrl+Y / Ctrl+Shift+Z | Edit |
| Find | Ctrl+F | Edit |
| Find & Replace | Ctrl+H | Edit |
| Command Palette | Ctrl+/ (TUI) / Ctrl+Shift+P (Web) | View |
| Toggle File Tree | Ctrl+E | View |
| Toggle Preview | Ctrl+P | View |
| Toggle Chat | Ctrl+J | View |
| Toggle Word Count | Ctrl+Shift+W | Plugins |
| Go to Line | Ctrl+G | Navigate |
| Toggle Bold | Ctrl+B | Format |
| Toggle Italic | Ctrl+I | Format |
| Insert Code Block | Ctrl+Shift+K | Format |
| Insert Link | Ctrl+K | Format |

**Note on differences:** TUI uses Ctrl+/ for command palette because Ctrl+Shift+P may not be reliably captured in all terminals. The command names are identical; only the trigger shortcut differs.

---

## 3. Tooltip / Screentip Rules

### 3.1 Format

```
[Command Name] ([Shortcut])
[One-line description]
```

**Examples:**

```
File: Save (Ctrl+S)
Save the current document

View: Toggle Preview (Ctrl+P)
Show or hide the Markdown preview pane

Word Count: Toggle (Ctrl+Shift+W)
Show or hide word count in the status bar
```

### 3.2 Rules

1. **Every actionable control MUST have a tooltip.** No exceptions.
2. **Tooltip appears after 300ms hover** (web) or on focus (TUI help line).
3. **Tooltip shows command name + shortcut.** If no shortcut, show command name only.
4. **Tooltip copy is imperative mood** — "Save the current document" not "Saves the current document."
5. **Tooltip max length: 80 characters.** Truncate with "..." if needed.
6. **Plugin tooltips follow the same format.** Plugin SDK enforces this.
7. **Tooltips are never empty strings.** Build system rejects empty tooltips.

### 3.3 TUI Tooltip Rendering

Since terminals don't have "hover," TUI uses a **help line** at the bottom:

```
┌──────────────────────────────────────────────────────────────┐
│                                                              │
│  # My Document                                              │
│                                                              │
│  Some markdown content here.                                │
│                                                              │
│                                                              │
├──────────────────────────────────────────────────────────────┤
│ myfile.md  Ln 3, Col 1  W:5  ●Synced            Modified * │  ← Status bar
│ Ctrl+S Save | Ctrl+/ Commands | Ctrl+E Files | Ctrl+J Chat │  ← Help line
└──────────────────────────────────────────────────────────────┘
```

The help line rotates context-sensitive hints based on the active panel/mode.

### 3.4 Web Tooltip Rendering

```html
<!-- Tooltip component -->
<div class="jw-tooltip" role="tooltip">
  <span class="jw-tooltip-name">File: Save</span>
  <kbd class="jw-tooltip-shortcut">Ctrl+S</kbd>
  <p class="jw-tooltip-desc">Save the current document</p>
</div>
```

Positioned above or below the target element; never obscures the editor content.

---

## 4. Copy Guidelines

### 4.1 Command Naming Convention

**Pattern:** `Category: Verb Noun`

| Category | Examples |
|---|---|
| File | File: Save, File: Open, File: New, File: Close |
| Edit | Edit: Undo, Edit: Redo, Edit: Find, Edit: Replace |
| View | View: Toggle Preview, View: Toggle File Tree, View: Toggle Chat |
| Format | Format: Toggle Bold, Format: Toggle Italic, Format: Insert Link |
| Navigate | Navigate: Go to Line, Navigate: Next Heading, Navigate: Previous Heading |
| Plugins | Plugins: Install, Plugins: Disable Word Count, Plugins: Open Settings |
| Chat | Chat: Open, Chat: Send, Chat: Clear History |

### 4.2 Error Message Convention

```
[What happened] — [What to do about it]
```

**Examples:**

```
Document could not be saved — disk is full. Free space and try again.
Daemon connection lost — reconnecting...
Plugin 'word-count' crashed — it has been disabled. Re-enable via command palette.
Config error at line 12 — using default settings. Fix config.toml and restart.
```

### 4.3 Confirmation Dialog Convention

```
[What will happen]

[Specific consequence]

[Primary Action]  [Cancel]
```

**Example:**

```
Delete "chapter-3.md"?

The file will be moved to your system trash. Version history will be preserved.

[Delete]  [Cancel]
```

### 4.4 Terminology (Consistent Everywhere)

| Term | Use | Never Use |
|---|---|---|
| Workspace | A directory managed by JackWriter | Project, Folder, Repository |
| Document | A Markdown file | File (when referring to content), Note, Page |
| File Tree | The navigation panel | Explorer, Navigator, Sidebar |
| Preview | Rendered Markdown view | Viewer, Output, Render |
| Command Palette | Searchable command list | Command Bar, Action Menu |
| Status Bar | Bottom information strip | Footer, Info Bar |
| Chat | Feature request panel | AI, Assistant, Copilot |
| Plugin | Extension module | Extension, Add-on, Module |
| Workspace Key | Encryption passphrase | Password, Master Key |
| Pairing Code | Auth code for web connection | PIN, OTP, Access Code |

---

## 5. How TUI Approximates Web UX

The TUI cannot render the same pixels as the web, but it maintains the same *information architecture* and *interaction model*:

### 5.1 Layout Mapping

```
WEB LAYOUT                           TUI LAYOUT
┌─────────────────────────────┐      ┌─────────────────────────────┐
│ [Toolbar]                   │      │ (No toolbar — shortcuts      │
│                             │      │  shown in help line)          │
├────────┬────────────┬───────┤      ├────────┬────────────┬───────┤
│        │            │       │      │        │            │       │
│ File   │  Editor    │ Chat  │      │ File   │  Editor    │ Chat  │
│ Tree   │            │ Panel │      │ Tree   │            │ Panel │
│        │            │       │      │        │            │       │
│ 240px  │  flex      │ 320px │      │ 20col  │  flex      │ 30col │
│        │            │       │      │        │            │       │
├────────┴────────────┴───────┤      ├────────┴────────────┴───────┤
│ [Status Bar]                │      │ [Status Bar]                │
│                             │      │ [Help Line]                 │
└─────────────────────────────┘      └─────────────────────────────┘
```

### 5.2 Equivalence Table

| Web Element | TUI Equivalent | Notes |
|---|---|---|
| Toolbar buttons | Help line shortcuts | Same commands, different trigger |
| Hover tooltip | Help line context hints | Shows for focused/selected element |
| Modal dialog | Centered popup widget | ratatui Popup; same content |
| Toast notification | Status bar flash | 3s display then clear |
| Progress bar | `[████░░] 60%` | ASCII progress in status bar |
| Dropdown menu | Popup list widget | Arrow keys + Enter |
| Text input | Inline text field widget | Same validation rules |
| Checkbox | `[x]` / `[ ]` toggle | Space to toggle |
| Scrollbar | Scroll position indicator | `▲ 42/100 ▼` in gutter |

### 5.3 Color Mapping

TUI uses terminal colors (256-color or truecolor when available):

| Token | Web CSS | TUI (256-color) | TUI (truecolor) |
|---|---|---|---|
| `bg.primary` | `#FFFFFF` / `#1E1E1E` | Default BG | `#FFFFFF` / `#1E1E1E` |
| `fg.primary` | `#1E1E1E` / `#D4D4D4` | Default FG | `#1E1E1E` / `#D4D4D4` |
| `fg.accent` | `#0078D4` / `#4FC1FF` | Blue | `#0078D4` / `#4FC1FF` |
| `fg.error` | `#D13438` / `#F48771` | Red | `#D13438` / `#F48771` |
| `fg.success` | `#107C10` / `#89D185` | Green | `#107C10` / `#89D185` |
| `syntax.heading` | `#0078D4` / `#4FC1FF` | Bold + Blue | `#0078D4` / `#4FC1FF` |
| `syntax.bold` | Font weight bold | Bold attr | Bold attr |
| `syntax.italic` | Font style italic | Italic attr | Italic attr |
| `syntax.code` | `#A31515` / `#CE9178` | Yellow | `#A31515` / `#CE9178` |

---

## 6. Office-Inspired Usability Rules

These rules are derived from Microsoft's Fluent Design System and Office add-in UX guidelines. Every feature in JackWriter must comply.

### Rule 1: Content Over Chrome

> The user's content (their Markdown document) is the most important thing on screen. Every UI element must justify its screen real estate.

**Implementation:**
- Editor area is always ≥ 60% of viewport/terminal width.
- All panels (file tree, chat, preview) are collapsible with a single shortcut.
- Toolbar (web) collapses to icons on narrow viewports.
- Status bar is exactly 1 line (TUI) or 24px (web).
- No decorative elements. No gradients. No illustrations.

**Verification:** `test_editor_fills_viewport` (T35), `test_panels_collapsible` (T36).

### Rule 2: Consistent Commands

> The same action should always have the same name, the same shortcut, and the same result, regardless of which client you're using.

**Implementation:**
- Command names are defined once in `jackwriter-core` and used by all clients.
- Keyboard shortcuts are defined in a shared map (with per-platform overrides only when necessary).
- The command palette is the canonical command registry; all clients read from it.

**Verification:** `test_all_commands_have_keyboard_shortcut_or_palette` (T31), shared command name tests.

### Rule 3: Undo Everything

> Every action that changes state must be undoable. The user should never fear clicking/pressing something because they can always go back.

**Implementation:**
- Text editing: unlimited undo/redo stack per session.
- Plugin install: `jack undo-last-plugin` or command palette "Plugins: Undo Last Install."
- Config changes: config file is versioned; `jack config restore` available.
- Document versioning: restore any prior version without losing current.

**Verification:** `test_undo_redo_basic` (T32), `test_undo_groups_rapid_typing`, version restore tests.

### Rule 4: Keyboard-First

> Every action must be reachable by keyboard. Mouse/touch is optional and supplementary.

**Implementation:**
- Tab order: Editor → Status Bar → File Tree → Chat Panel → (cycle).
- Every toolbar button has a keyboard shortcut.
- Command palette is the keyboard-first discovery mechanism.
- Focus indicators are always visible (2px ring, accent color).
- Arrow keys navigate lists and trees.

**Verification:** `test_tab_order_tui` (from testing doc), `test_all_commands_keyboard_accessible` (T31).

### Rule 5: Discoverable Actions

> The user should never have to read documentation to find a feature. The UI itself teaches.

**Implementation:**
- Command palette lists all available commands with descriptions.
- Tooltips show on every actionable control (300ms delay).
- Help line in TUI shows context-sensitive shortcut hints.
- First-time tooltips: on first launch, status bar shows "Press Ctrl+/ for all commands."
- Chat panel shows example requests on first open.

**Verification:** `test_tooltips_on_all_buttons` (T33), `test_command_palette_opens` (T34), `test_command_palette_shows_all_registered_commands`.

### Rule 6: Clear Feedback

> Every user action should have immediate, visible feedback. The user should never wonder "did that work?"

**Implementation:**
- Save: "Saved" indicator in status bar + brief flash.
- Sync: "Synced" / "Syncing..." / "Disconnected" always visible.
- Plugin install: progress indicator → success message.
- Errors: red status bar or toast with actionable message.
- Destructive actions: confirmation dialog with consequences explained.

**Verification:** `test_status_bar_shows_sync` (T37), `test_unsaved_changes_warning` (T38).

### Rule 7: Predictable Behavior

> The same input should always produce the same output. No surprise changes, no hidden state, no magic.

**Implementation:**
- No auto-formatting beyond syntax highlighting.
- No auto-completion without explicit opt-in.
- Predictive features (future) only suggest, never auto-apply.
- Self-optimization never changes observable behavior.
- Config is explicit TOML; no "smart" defaults that change based on usage.

**Verification:** No-silent-redesign policy in `05-agentic-feature-builder.md`.

---

## 7. Accessibility

### 7.1 Web Accessibility (WCAG 2.1 AA)

- **Color contrast:** All text meets 4.5:1 contrast ratio (verified by token generation).
- **Focus indicators:** 2px solid ring on all interactive elements.
- **ARIA labels:** All non-text controls have `aria-label`.
- **Keyboard navigation:** Full keyboard access (Rule 4).
- **Screen reader:** Semantic HTML; `role` attributes on custom widgets.
- **Reduced motion:** Respects `prefers-reduced-motion`; disables transitions.

### 7.2 TUI Accessibility

- **High contrast mode:** Auto-detected from terminal settings.
- **Screen reader:** Compatible with terminal screen readers (status updates via bell/flash).
- **Large text:** Respects terminal font size setting.
- **No color-only information:** All status indicators use text + color (e.g., "●Synced" not just a green dot).
