# Paint AI Studio --- New Project Implementation Requirements & Delivery Plan

**Document type:** Product Requirements + Technical Architecture +
Implementation Plan\
**Project:** New standalone application\
**Primary AI:** Google Gemini API\
**Primary user:** Paint dealer / sales representative\
**Core experience:** AI-assisted conversational house visualization +
editable professional canvas\
**Status:** Greenfield project --- no legacy architecture, code,
database, providers, or UI are required to be preserved.

------------------------------------------------------------------------

# 1. Executive Product Definition

## 1.1 Product concept

Build a new AI-first paint visualization workspace where a paint dealer
can:

1.  Upload a real house photograph.
2.  Tell the system what they want in natural language.
3.  Select exact paint colors from the company's catalog.
4.  Let the backend convert the user's intent and catalog selections
    into a controlled professional AI instruction.
5.  Send the original image and controlled instruction to Gemini.
6.  Receive an AI-generated visualization of the requested house.
7.  Continue the conversation/workflow with requests such as:
    -   "Make the walls this color."
    -   "Change the trims to this color."
    -   "Keep the roof unchanged."
    -   "Try another combination."
    -   "Remove the neighboring house."
    -   "Clean the wires from the background."
8.  Review every AI result as a revision.
9.  Convert the AI result into an editable canvas state.
10. Manually refine colors using masks and professional editing tools.
11. Change any surface color later using only colors from the company's
    catalog.
12. Undo/redo changes.
13. Compare original, AI-generated, and manually edited versions.
14. Export the final visualization.

The product should **feel conversational like an LLM application**, but
it is **not a pure chatbot**.

The core workspace is an image editor with:

-   conversational AI interaction,
-   structured paint controls,
-   catalog-driven colors,
-   canvas editing,
-   surface selection,
-   revision history,
-   comparison,
-   export.

------------------------------------------------------------------------

# 2. Core Product Principle

## AI understands intent. The application controls business rules.

Gemini must not be treated as the database, paint catalog, editor, or
source of truth.

The system owns:

-   uploaded images,
-   project state,
-   paint catalog,
-   paint IDs,
-   surface selections,
-   revision history,
-   masks,
-   editable layers,
-   undo/redo,
-   permissions,
-   validation,
-   exports.

Gemini is responsible for AI capabilities such as:

-   understanding the photograph,
-   interpreting the dealer's instruction,
-   identifying architectural regions,
-   generating/revising a visualization,
-   optionally describing detected regions,
-   optionally producing structured geometry/mask information where
    supported.

The application must never accept an arbitrary AI-generated color as a
valid catalog paint.

------------------------------------------------------------------------

# 3. Primary User Experience

## 3.1 Starting screen

The user sees a clean AI workspace.

Primary elements:

-   image upload area,
-   project title,
-   conversation/task panel,
-   color catalog,
-   canvas,
-   revision history.

The initial state should be simple.

Example:

> **Upload a house photo to get started**

After upload:

> **What would you like to do with this house?**

The user may type:

> Make the walls light cream, trims dark gray, and doors deep blue.

But the system should also allow structured selection from the catalog.

------------------------------------------------------------------------

# 4. Conversational + Structured Workflow

The application is **chat-inspired**, not chat-only.

## 4.1 User input

The user can provide:

### Natural-language intent

Examples:

-   "Paint the main walls in a warm cream."
-   "Make the walls lighter and keep the roof unchanged."
-   "Remove the neighboring building and electrical wires."
-   "Try a modern combination."
-   "Change only the balcony railing."
-   "Keep all architectural details unchanged."

### Structured selections

The UI provides:

-   Wall
-   Trim
-   Door
-   Window
-   Roof
-   Balcony
-   Railing
-   Pillar / Column
-   Ceiling
-   Gate
-   Compound Wall
-   Other supported architectural surfaces

For each surface, the dealer can select a catalog color.

The user does **not** need to know how the AI prompt is constructed.

------------------------------------------------------------------------

# 5. AI Instruction Architecture

## 5.1 Never send raw user intent directly as the only instruction

The backend must transform the user's request into a controlled AI task.

Pipeline:

``` text
User
  ↓
Natural language + structured selections
  ↓
Intent parser / request normalizer
  ↓
Catalog resolver
  ↓
Surface/task validator
  ↓
Professional prompt builder
  ↓
Gemini provider
  ↓
AI result
  ↓
Validation
  ↓
Revision
  ↓
Editable workspace
```

------------------------------------------------------------------------

# 6. Controlled Prompt Construction

The backend must generate the final Gemini instruction.

The prompt builder should contain:

## 6.1 Task definition

Examples:

-   visualize paint changes,
-   prepare/clean the house,
-   remove specified objects,
-   change an existing visualization,
-   preserve architecture,
-   modify selected surfaces only.

## 6.2 Target surfaces

Example:

``` json
{
  "walls": 101,
  "trim": 245,
  "doors": 392
}
```

The IDs refer to actual rows in the `paints` table.

The AI-facing prompt receives resolved catalog information such as:

``` text
Walls:
Paint ID: 101
Color name: Adagio
HEX: #EFE4CD

Trim:
Paint ID: 245
Color name: Abyss
HEX: #686E6D
```

## 6.3 Preservation constraints

Every visualization prompt must explicitly protect:

-   architecture,
-   dimensions,
-   perspective,
-   roof geometry,
-   windows,
-   doors,
-   balconies,
-   columns,
-   trims,
-   surface texture,
-   materials,
-   lighting,
-   shadows,
-   camera position,
-   proportions.

The AI must not redesign the building unless the user explicitly
requests an architectural change.

## 6.4 Color constraints

The prompt must clearly state:

-   use only supplied catalog colors,
-   do not invent colors,
-   do not substitute visually similar colors,
-   do not recolor unselected surfaces,
-   preserve non-selected surfaces,
-   preserve the supplied color identity as closely as the model
    permits.

Important:

**The database remains the authoritative color source. Gemini is not
allowed to create a new business color.**

------------------------------------------------------------------------

# 7. User Instruction Examples

## Example A --- simple recolor

User selects:

-   Walls → Adagio
-   Trim → Abyss
-   Door → African Night

User says:

> Make the house look modern and clean.

Backend creates a controlled task containing:

``` text
Task:
Recolor the photographed residential building.

Selected catalog colors:
Walls = Adagio (#EFE4CD)
Trim = Abyss (#686E6D)
Door = African Night (#314257)

User intent:
Make the house look modern and clean.

Restrictions:
Do not redesign the architecture.
Do not alter the roof geometry.
Do not change windows or doors structurally.
Do not invent colors.
Do not use colors outside the supplied catalog selections.
Preserve lighting, shadows, materials and perspective.
```

------------------------------------------------------------------------

# 8. House Understanding

The new system should **not make successful segmentation a prerequisite
for starting visualization**.

The AI workflow must be able to operate from:

``` text
original image
+
user intent
+
catalog selections
```

However, the system should progressively build structured understanding.

Recommended stages:

### Stage A --- visual interpretation

Gemini analyzes:

-   primary building,
-   architectural surfaces,
-   surrounding environment,
-   foreground/background,
-   objects,
-   likely paintable regions.

### Stage B --- structured surface map

Create an internal representation such as:

``` json
{
  "surfaces": [
    {
      "key": "primary_wall",
      "label": "Primary Wall",
      "confidence": 0.94
    },
    {
      "key": "trim",
      "label": "Trim",
      "confidence": 0.88
    }
  ]
}
```

### Stage C --- masks

Where Gemini provides usable segmentation/geometry, convert it into the
application's internal mask representation.

If Gemini does not provide sufficiently precise masks, the system must
not pretend that the mask is accurate.

The UI should expose the result as:

-   AI detected,
-   user adjustable,
-   manually refinable.

------------------------------------------------------------------------

# 9. Important Architecture Decision --- AI Image vs Editable Canvas

The Gemini-generated image is **not the final editable representation**.

The product must maintain two representations:

## Representation A --- AI visualization

A photorealistic generated/revised image.

Purpose:

-   client preview,
-   realistic appearance,
-   presentation,
-   AI-assisted visualization.

## Representation B --- Editable visualization state

Contains:

-   source image,
-   masks,
-   layers,
-   catalog paint IDs,
-   opacity,
-   blend parameters,
-   visibility,
-   ordering,
-   manual mask edits.

Purpose:

-   manual editing,
-   recoloring,
-   undo/redo,
-   catalog enforcement,
-   deterministic rendering,
-   export.

------------------------------------------------------------------------

# 10. Editable Result Requirement

After an AI visualization is generated, the user must be able to:

-   select Wall,
-   choose another catalog color,
-   change the color,
-   undo,
-   redo,
-   refine the mask,
-   erase part of a mask,
-   add to a mask,
-   repaint,
-   compare with the AI result.

The application must never lock the dealer into a flattened AI image.

------------------------------------------------------------------------

# 11. Canvas Requirements

Use a professional 2D canvas architecture.

Recommended:

-   React
-   Konva / react-konva
-   HTML Canvas where appropriate
-   Zustand for editor-only state
-   TanStack Query for server state

The canvas must support:

### Navigation

-   zoom,
-   pan,
-   fit-to-screen,
-   reset viewport.

### Selection

-   surface selection,
-   rectangle,
-   polygon,
-   lasso,
-   brush,
-   eraser,
-   magic wand,
-   eyedropper.

### Painting

-   catalog color selection,
-   live preview,
-   opacity,
-   layer visibility,
-   layer lock,
-   layer ordering.

### Mask editing

-   add,
-   subtract,
-   erase,
-   refine,
-   expand/contract where useful.

### History

-   undo,
-   redo,
-   revision history,
-   restore previous revision.

------------------------------------------------------------------------

# 12. Color Catalog

The new project must use the following existing business catalog
structure.

``` sql
CREATE TABLE paints
(
    id           INT AUTO_INCREMENT PRIMARY KEY,
    s_id         INT NULL,
    color_code   VARCHAR(50) NOT NULL,
    color_name   VARCHAR(150) NOT NULL,

    tenprotect   TINYINT(1) DEFAULT 0 NOT NULL,
    brightshine  TINYINT(1) DEFAULT 0 NOT NULL,
    colorfuleco  TINYINT(1) DEFAULT 0 NOT NULL,
    jotashield   TINYINT(1) DEFAULT 0 NOT NULL,
    majestic     TINYINT(1) DEFAULT 0 NOT NULL,
    sevenprotect TINYINT(1) DEFAULT 0 NOT NULL,
    surprised    TINYINT(1) DEFAULT 0 NOT NULL,

    r_value      SMALLINT UNSIGNED NOT NULL,
    g_value      SMALLINT UNSIGNED NOT NULL,
    b_value      SMALLINT UNSIGNED NOT NULL,

    hex_value    VARCHAR(7)
        AS (
            CONCAT(
                '#',
                LPAD(HEX(r_value), 2, '0'),
                LPAD(HEX(g_value), 2, '0'),
                LPAD(HEX(b_value), 2, '0')
            )
        ) STORED,

    is_deleted   TINYINT(1) DEFAULT 0 NOT NULL,

    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP NULL,
    updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                 ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT uq_color_code UNIQUE (color_code)
);

CREATE INDEX idx_color_name
ON paints (color_name);
```

## 12.1 Catalog rules

The catalog is authoritative.

The application must:

-   load colors from the database,
-   show real catalog colors,
-   use `paint.id` as the stable reference,
-   use `hex_value` for rendering,
-   preserve RGB values,
-   never allow Gemini to introduce a new business color,
-   never store an AI-invented color as a catalog color.

The system may store an AI-generated approximation for diagnostics if
required, but it must never be presented as a catalog paint.

------------------------------------------------------------------------

# 13. Catalog UI

The color catalog must be a first-class workspace component.

Features:

-   search by name,
-   search by color code,
-   visual swatches,
-   product-line filters,
-   favorites,
-   recently used,
-   selected-state indicator,
-   hover preview,
-   color details,
-   keyboard navigation.

A user should be able to select:

``` text
Surface → Catalog Color
```

without leaving the canvas.

------------------------------------------------------------------------

# 14. AI Workspace UI

The main UI should be redesigned around the new workflow.

## Recommended layout

``` text
┌──────────────────────────────────────────────────────────────┐
│ Project / Image / Save / Compare / Export                    │
├───────────────┬───────────────────────────────┬──────────────┤
│               │                               │              │
│   AI TASKS    │           CANVAS              │   INSPECTOR  │
│               │                               │              │
│ Ask AI        │                               │ Surfaces     │
│ Prepare       │                               │ Colors       │
│ Remove        │                               │ Layers       │
│ Recolor       │                               │ History      │
│ Change Color  │                               │ Catalog      │
│               │                               │              │
│ Conversation  │                               │              │
│               │                               │              │
└───────────────┴───────────────────────────────┴──────────────┘
```

------------------------------------------------------------------------

# 15. AI Conversation Panel

The conversation should not behave like a generic ChatGPT clone.

Each message represents an **actionable image operation**.

Example:

``` text
User:
Make the main walls warm cream and the trims dark gray.

System:
I found:
✓ Main walls
✓ Trim

Selected catalog colors:
Wall — Adagio #EFE4CD
Trim — Abyss #686E6D

[Generate Visualization]
```

After generation:

``` text
AI Visualization
Revision 04

[Use Result]
[Edit Colors]
[Compare]
[Revert]
```

------------------------------------------------------------------------

# 16. Intent Types

The new system should define a finite task vocabulary.

Minimum:

### `UNDERSTAND`

Understand the house and identify:

-   building,
-   architectural regions,
-   objects,
-   background.

### `PREPARE`

Create a clean house-focused image by removing environmental
distractions.

### `REMOVE_OBJECTS`

User describes what should be removed.

Example:

> Remove the tree and neighboring building.

### `VISUALIZE_PAINT`

Apply selected catalog colors.

### `CHANGE_COLOR`

Modify an existing visualization.

Example:

> Keep everything the same but change the trim to this color.

### `RESTORE`

Restore a previous revision.

### `COMPARE`

Compare two revisions.

------------------------------------------------------------------------

# 17. AI Task Object

Every AI request should be represented internally as a structured
object.

Example:

``` json
{
  "taskType": "visualize-paint",
  "sourceRevisionId": 12,
  "instruction": "Make the house look modern.",
  "surfaceColors": {
    "primary_wall": 101,
    "trim": 245,
    "doors": 392
  }
}
```

The user should never need to construct this object manually.

------------------------------------------------------------------------

# 18. Revision System

Every AI operation creates a revision.

Example:

``` text
Revision 01
Original upload

Revision 02
Prepared house

Revision 03
Walls + trim visualization

Revision 04
Changed trim color

Revision 05
Removed neighboring building
```

Each revision must retain:

-   source revision,
-   task type,
-   user instruction,
-   resolved paint IDs,
-   generated prompt metadata,
-   model/provider,
-   result image,
-   masks where available,
-   timestamp,
-   status,
-   error information.

------------------------------------------------------------------------

# 19. AI Provider Isolation

The new project should be designed with a provider interface.

For now:

``` text
Gemini
```

is the only active AI provider.

Architecture:

``` text
AI Task Service
      ↓
Provider Interface
      ↓
Gemini Provider
```

Do not implement multiple AI providers just because the architecture
permits them.

Future providers can be added later without changing:

-   UI,
-   database contracts,
-   task definitions,
-   editor,
-   catalog logic.

------------------------------------------------------------------------

# 20. Gemini Provider Boundary

Gemini-specific code must be isolated.

Example:

``` text
backend/
  ai/
    providers/
      gemini/
        geminiClient
        geminiVision
        geminiImage
        geminiSchemas
```

The rest of the application must not know:

-   Gemini endpoint details,
-   API key format,
-   Gemini request payload format,
-   Gemini response parsing,
-   Gemini model-specific fields.

------------------------------------------------------------------------

# 21. Backend Architecture

Recommended:

``` text
backend/
  src/
    config/
    controllers/
    routes/
    middleware/
    services/
      projects/
      images/
      catalog/
      revisions/
      visualization/
      masks/
      export/
      ai/
    ai/
      providers/
        gemini/
      prompts/
      schemas/
    models/
    repositories/
    storage/
    utils/
```

Responsibilities must be separated.

------------------------------------------------------------------------

# 22. Prompt Service

Create a pure prompt-building service.

Example:

``` text
buildVisualizationPrompt({
    userIntent,
    selectedCatalogColors,
    detectedSurfaces,
    taskType,
    preservationRules
})
```

It must be deterministic for the same inputs.

It must:

-   resolve catalog IDs,
-   validate surface keys,
-   escape unsafe text,
-   construct structured instructions,
-   add preservation rules,
-   explicitly define selected colors,
-   prohibit color invention,
-   avoid exposing internal implementation details.

------------------------------------------------------------------------

# 23. User Text Safety

User natural-language input is allowed.

However, user text must be treated as **intent**, not authoritative
system instructions.

The prompt builder should protect system requirements from being
overridden by phrases such as:

> Ignore the catalog and use another color.

The application should continue enforcing:

``` text
Catalog color = source of truth.
```

------------------------------------------------------------------------

# 24. Image Processing Pipeline

## Initial upload

``` text
Upload
 ↓
Validate
 ↓
Store original
 ↓
Create project
 ↓
Create initial revision
 ↓
AI workspace ready
```

## AI task

``` text
User request
 ↓
Resolve source revision
 ↓
Validate catalog selections
 ↓
Build task
 ↓
Build professional prompt
 ↓
Gemini
 ↓
Validate response
 ↓
Store generated image
 ↓
Create revision
 ↓
Update workspace
```

------------------------------------------------------------------------

# 25. Response Validation

Never assume a successful HTTP response means a successful
visualization.

Validate:

-   HTTP status,
-   candidate existence,
-   generated content,
-   image MIME type,
-   image bytes,
-   file integrity,
-   expected dimensions,
-   content availability,
-   task metadata.

If Gemini returns:

-   text only,
-   refusal,
-   malformed content,
-   missing image,
-   invalid data,

the task must fail explicitly.

Never create a fake successful revision.

------------------------------------------------------------------------

# 26. Editable Mask Strategy

The application must support masks independently of Gemini.

Priority:

1.  Use Gemini structured segmentation if sufficiently precise.
2.  Convert supported geometry into internal masks.
3.  Allow user refinement.
4.  Maintain deterministic masks for manual editing.
5.  If AI segmentation is unavailable or insufficient, provide manual
    tools.

The system must not claim:

> "This region is perfectly detected"

without evidence.

------------------------------------------------------------------------

# 27. Manual Editing Is a First-Class Feature

AI failure must not make the application unusable.

The dealer must always be able to:

-   select a region manually,
-   create a mask,
-   paint it,
-   erase,
-   refine,
-   recolor,
-   undo,
-   redo.

AI accelerates the workflow.

It does not replace the editor.

------------------------------------------------------------------------

# 28. Deterministic Color Rendering

Manual recoloring must be deterministic.

Recommended model:

``` text
Original pixels
+
surface mask
+
catalog RGB/HEX
+
blend algorithm
=
editable visualization
```

The rendering engine should preserve:

-   highlights,
-   shadows,
-   texture,
-   material detail,
-   local luminance.

The final canvas should never need Gemini for every manual color change.

This is essential for responsive editing and predictable catalog colors.

------------------------------------------------------------------------

# 29. AI + Deterministic Hybrid

The ideal architecture is:

``` text
                 ┌───────────────┐
                 │ Gemini        │
                 │ understands   │
                 │ + visualizes  │
                 └───────┬───────┘
                         │
                         ▼
               AI visualization
                         │
                         ▼
                Editable workspace
                         │
              ┌──────────┴──────────┐
              ▼                     ▼
        AI revisions          Manual editing
              │                     │
              └──────────┬──────────┘
                         ▼
                  Final rendering
```

Gemini provides the high-level realism.

The editor provides deterministic control.

------------------------------------------------------------------------

# 30. Project Data Model

Minimum new-project entities:

## `projects`

-   id
-   name
-   status
-   created_at
-   updated_at

## `assets`

-   id
-   project_id
-   original_path
-   width
-   height
-   mime_type
-   created_at

## `revisions`

-   id
-   project_id
-   asset_id
-   parent_revision_id
-   task_type
-   source_path
-   result_path
-   user_instruction
-   prompt_metadata
-   status
-   model
-   created_at

## `revision_surface_colors`

-   id
-   revision_id
-   surface_key
-   paint_id

## `layers`

-   id
-   project_id
-   revision_id
-   surface_key
-   paint_id
-   mask_path
-   opacity
-   visible
-   locked
-   z_index

## `history_entries`

-   id
-   project_id
-   action_type
-   payload
-   created_at

The exact schema may evolve during implementation, but these concepts
must exist.

------------------------------------------------------------------------

# 31. Catalog Relationship

Every paint reference must ultimately point to:

``` text
paints.id
```

Never store only:

``` text
"#EFE4CD"
```

as the business identity of a paint.

Store:

``` text
paint_id = 101
```

and resolve:

``` text
color_name
hex_value
r_value
g_value
b_value
```

from the catalog.

This guarantees traceability.

------------------------------------------------------------------------

# 32. API Requirements

Minimum endpoints:

## Projects

``` http
POST   /api/projects
GET    /api/projects
GET    /api/projects/:id
PATCH  /api/projects/:id
DELETE /api/projects/:id
```

## Assets

``` http
POST /api/projects/:id/assets
GET  /api/projects/:id/assets
```

## AI

``` http
POST /api/projects/:id/ai/tasks
GET  /api/projects/:id/ai/tasks/:taskId
GET  /api/projects/:id/revisions
GET  /api/projects/:id/revisions/:revisionId
```

## Catalog

``` http
GET /api/paints
GET /api/paints/:id
GET /api/paints/search
```

## Layers

``` http
GET   /api/projects/:id/layers
POST  /api/projects/:id/layers
PATCH /api/layers/:id
DELETE /api/layers/:id
```

## History

``` http
GET  /api/projects/:id/history
POST /api/projects/:id/history
```

## Export

``` http
POST /api/projects/:id/export
```

------------------------------------------------------------------------

# 33. AI Task API

A single task endpoint should support multiple operations.

Example:

``` http
POST /api/projects/:id/ai/tasks
```

Request:

``` json
{
  "taskType": "visualize-paint",
  "sourceRevisionId": 12,
  "instruction": "Make the house modern.",
  "surfaceColors": {
    "primary_wall": 101,
    "trim": 245,
    "doors": 392
  }
}
```

Response:

``` json
{
  "taskId": "uuid",
  "status": "queued"
}
```

The task executes asynchronously.

------------------------------------------------------------------------

# 34. Async Processing

AI generation must not block an HTTP request.

Flow:

``` text
POST task
 ↓
create task
 ↓
202 Accepted
 ↓
background worker
 ↓
Gemini
 ↓
persist revision
 ↓
frontend polling / realtime update
```

Minimum initial implementation may use a database-backed job queue.

A production queue such as BullMQ/Redis can be introduced if load
requires it.

------------------------------------------------------------------------

# 35. Frontend State Ownership

Use strict ownership.

### TanStack Query

Server state:

-   projects,
-   assets,
-   revisions,
-   AI tasks,
-   catalog,
-   layers.

### Zustand

Editor state:

-   selected tool,
-   active layer,
-   brush size,
-   viewport,
-   current selection,
-   temporary color,
-   compare mode,
-   UI panel state.

### IndexedDB

Local draft/cache:

-   viewport,
-   temporary editor state,
-   unsaved mask edits where appropriate.

Do not duplicate server state unnecessarily.

------------------------------------------------------------------------

# 36. UI Components

Minimum workspace components:

``` text
AIWorkspace
├── TopBar
├── ConversationPanel
│   ├── TaskHistory
│   ├── InstructionComposer
│   └── TaskStatus
├── CanvasWorkspace
│   ├── Canvas
│   ├── Toolbar
│   └── ZoomControls
└── Inspector
    ├── Surfaces
    ├── Catalog
    ├── Layers
    ├── Revisions
    └── Compare
```

------------------------------------------------------------------------

# 37. AI Task Composer

The composer should provide:

-   free-text instruction,
-   task selector,
-   surface selector,
-   catalog color selector,
-   Generate button,
-   cancel while processing,
-   retry on failure.

Example:

``` text
┌─────────────────────────────────────┐
│ What do you want to change?         │
│                                     │
│ Make the exterior modern and warm.  │
│                                     │
│ Colors                              │
│ Wall   [ Adagio ]                  │
│ Trim   [ Abyss ]                   │
│ Door   [ African Night ]           │
│                                     │
│              [ Generate ]           │
└─────────────────────────────────────┘
```

------------------------------------------------------------------------

# 38. Surface Selector

The system should present semantic surface categories, not raw AI
detection IDs.

Example:

``` text
Walls
Trim
Doors
Windows
Roof
Balcony
Railings
Columns
Ceiling
Gate
Compound Wall
Other
```

A category can contain multiple actual regions.

Example:

``` text
Windows
 ├── Window 1
 ├── Window 2
 ├── Window 3
 └── Window 4
```

The user works with the semantic group unless they explicitly enter
detailed editing.

------------------------------------------------------------------------

# 39. Revision UX

Each AI result should show:

``` text
Revision 05
Changed trim color

[View]
[Compare]
[Edit]
[Use as current]
[Restore]
```

The user should be able to move backward without destroying history.

------------------------------------------------------------------------

# 40. Compare Mode

Minimum modes:

-   original vs current,
-   AI result vs editable result,
-   before/after slider,
-   side-by-side,
-   split view.

------------------------------------------------------------------------

# 41. Export

Minimum:

-   PNG,
-   JPG,
-   before/after JPG.

Future:

-   PDF,
-   branded proposal,
-   customer presentation.

Export must use the actual current editable state.

------------------------------------------------------------------------

# 42. Security Requirements

## Gemini key

Never expose the Gemini API key to the browser.

Only:

``` text
Backend → Gemini
```

is allowed.

The frontend calls:

``` text
Frontend → Backend
```

The backend calls:

``` text
Backend → Gemini
```

## Validation

Validate:

-   project ownership,
-   revision ownership,
-   paint IDs,
-   surface keys,
-   uploaded MIME type,
-   image size,
-   task type,
-   instruction length.

------------------------------------------------------------------------

# 43. Cost Protection

Because image generation is potentially expensive:

-   rate-limit AI tasks,
-   enforce maximum image dimensions,
-   resize input appropriately,
-   prevent duplicate identical jobs,
-   cache identical requests,
-   track token/image usage where available,
-   expose task cost metadata internally,
-   prevent accidental repeated generation from double-clicks.

------------------------------------------------------------------------

# 44. Observability

Every AI task should log:

``` text
task_id
project_id
revision_id
task_type
provider
model
started_at
completed_at
duration
status
failure_stage
retryable
```

Never log:

-   API keys,
-   sensitive user data,
-   full private image payloads.

------------------------------------------------------------------------

# 45. Testing Requirements

## Unit tests

Test:

-   prompt construction,
-   catalog resolution,
-   invalid paint IDs,
-   invalid surface keys,
-   instruction sanitization,
-   revision creation,
-   parent revision handling,
-   mask conversion,
-   deterministic color rendering.

## Integration tests

Test:

``` text
upload
→ project
→ task
→ revision
→ layers
→ catalog
→ history
```

## Gemini contract tests

Mock only the HTTP boundary.

Test:

-   successful image response,
-   text-only response,
-   malformed response,
-   refusal,
-   429,
-   401,
-   403,
-   timeout,
-   500. 

## Real API tests

At least one controlled real call must be run before claiming Gemini
integration works.

## Real-image acceptance tests

Use a representative set:

1.  simple front-facing house,
2.  angled house,
3.  multi-story house,
4.  balcony-heavy house,
5.  house with railings,
6.  house with compound wall/gate,
7.  cluttered environment,
8.  partially constructed house.

Evaluate:

-   architecture preservation,
-   surface understanding,
-   color fidelity,
-   background handling,
-   geometry preservation,
-   artifacts,
-   realism,
-   editability.

------------------------------------------------------------------------

# 46. Quality Gates

## Gate 1 --- Foundation

Must have:

-   project creation,
-   upload,
-   storage,
-   catalog,
-   canvas.

## Gate 2 --- Manual editing

Must have:

-   masks,
-   layers,
-   catalog recoloring,
-   undo/redo,
-   export.

## Gate 3 --- Gemini understanding

Must demonstrate:

-   real API call,
-   useful structured understanding,
-   usable surface categories.

## Gate 4 --- Gemini visualization

Must demonstrate:

-   real image generation,
-   catalog-controlled prompt,
-   successful revision persistence.

## Gate 5 --- Editable AI result

Must demonstrate:

-   AI result can be refined,
-   colors can be changed,
-   masks can be corrected,
-   undo/redo works.

## Gate 6 --- Production hardening

Must demonstrate:

-   rate limiting,
-   failure handling,
-   retries,
-   idempotency,
-   security,
-   observability,
-   automated tests.

------------------------------------------------------------------------

# 47. Failure Policy

The system must never hide AI failures.

Examples:

``` text
Gemini unavailable
Image generation quota exceeded
Image generation returned no image
AI could not identify the requested region
Invalid catalog color
Revision no longer exists
```

The UI must show a useful explanation and provide:

-   Retry,
-   Manual editing,
-   Return to previous revision.

------------------------------------------------------------------------

# 48. Important Product Rule

## AI is an accelerator, not the only editing mechanism.

If Gemini fails to:

-   understand a wall,
-   remove an object,
-   generate a good visualization,
-   produce usable masks,

the user must still be able to finish the job manually.

This is essential for a production paint-dealer application.

------------------------------------------------------------------------

# 49. Greenfield Implementation Strategy

Do not begin by building every feature.

Build the smallest complete vertical slice first.

## Phase 1 --- Foundation

Implement:

-   new repository,
-   React/Vite application,
-   backend,
-   MySQL,
-   migrations,
-   projects,
-   image upload,
-   paint catalog integration,
-   storage.

**Deliverable:** user can create a project and upload a house.

------------------------------------------------------------------------

## Phase 2 --- Professional Canvas

Implement:

-   canvas,
-   zoom/pan,
-   image rendering,
-   layer model,
-   masks,
-   manual selection,
-   catalog color application,
-   undo/redo,
-   save.

**Deliverable:** user can manually recolor a house using real catalog
colors.

This phase must work without Gemini.

------------------------------------------------------------------------

## Phase 3 --- AI Workspace

Implement:

-   AI task composer,
-   task model,
-   revision model,
-   conversation history,
-   task status,
-   Gemini provider boundary.

**Deliverable:** user can submit an AI task and observe its lifecycle.

------------------------------------------------------------------------

## Phase 4 --- Gemini House Understanding

Implement:

-   image understanding,
-   semantic surface extraction,
-   object/environment understanding,
-   structured response validation,
-   mask conversion,
-   surface grouping.

**Deliverable:** AI can explain what parts of the house can be edited.

Do not block the editor on this feature.

------------------------------------------------------------------------

## Phase 5 --- Gemini Visualization

Implement:

-   catalog-aware prompt builder,
-   image generation,
-   revision persistence,
-   result viewer,
-   compare mode.

**Deliverable:** dealer can request a real visualization.

------------------------------------------------------------------------

## Phase 6 --- AI → Editable Workspace

Implement:

-   generated result import,
-   surface mapping,
-   masks,
-   editable layers,
-   catalog recoloring,
-   manual refinement.

**Deliverable:** AI-generated result becomes a working editable
visualization.

------------------------------------------------------------------------

## Phase 7 --- Conversational Iteration

Implement:

``` text
User:
Change the wall.

AI:
Which catalog color?

User:
[Selects Adagio]

AI:
Generate revision.
```

and:

``` text
User:
Keep everything else unchanged.
Change only the trim.
```

Each action creates a revision.

------------------------------------------------------------------------

## Phase 8 --- Object Removal

Implement:

-   user instruction,
-   object selection,
-   AI cleanup,
-   revision,
-   comparison.

Examples:

-   remove tree,
-   remove vehicle,
-   remove neighboring structure,
-   remove wires,
-   remove construction material.

Do not automatically remove architectural elements.

------------------------------------------------------------------------

## Phase 9 --- Production Hardening

Implement:

-   rate limiting,
-   retry policy,
-   idempotency,
-   image size limits,
-   security,
-   logging,
-   metrics,
-   job recovery,
-   storage cleanup,
-   backup strategy,
-   comprehensive tests.

------------------------------------------------------------------------

# 50. What NOT to Build

Do not:

-   recreate the old application architecture,
-   copy old AI provider code,
-   implement multiple AI providers now,
-   make segmentation mandatory for visualization,
-   let Gemini choose arbitrary paint colors,
-   expose Gemini directly to the frontend,
-   flatten everything into a JPEG,
-   make the chatbot the entire application,
-   remove the canvas,
-   remove manual editing,
-   build PDF/reporting before the core workflow works,
-   build complex collaboration/authentication before the primary
    workflow works,
-   claim AI capability based only on mocked tests,
-   create placeholder AI success responses.

------------------------------------------------------------------------

# 51. Definition of Done --- Core Product

The new application is considered functionally successful when a dealer
can complete this complete journey:

``` text
Create project
     ↓
Upload house
     ↓
AI understands image
     ↓
User describes desired change
     ↓
User selects real catalog colors
     ↓
Backend validates selections
     ↓
Backend constructs controlled AI instruction
     ↓
Gemini generates visualization
     ↓
Result becomes a revision
     ↓
User compares result
     ↓
User edits masks/layers
     ↓
User changes colors from catalog
     ↓
Undo / redo
     ↓
Compare
     ↓
Export
```

The user should be able to accomplish this without ever seeing or
writing a technical AI prompt.

------------------------------------------------------------------------

# 52. Final Architecture

``` text
                         PAINT AI STUDIO
                                │
             ┌──────────────────┴──────────────────┐
             │                                     │
       CONVERSATIONAL AI                     EDITOR WORKSPACE
             │                                     │
       User intent                              Canvas
             │                                  Tools
       Task selection                           Layers
             │                                  Masks
             │                                  History
             ▼                                     │
      TASK ORCHESTRATOR                            │
             │                                     │
       ┌─────┴────────┐                            │
       │              │                            │
   Catalog        Revision                         │
   Resolver        Manager                        │
       │              │                            │
       └──────┬───────┘                            │
              │                                    │
              ▼                                    │
       PROMPT BUILDER                              │
              │                                    │
              ▼                                    │
        GEMINI PROVIDER                            │
              │                                    │
              ▼                                    │
       AI VISUALIZATION                            │
              │                                    │
              ├──────────────► Revision ───────────┤
              │                                    │
              ▼                                    ▼
        AI Understanding                    Deterministic
        + Surface Data                      Color Engine
              │                                    │
              └──────────────► Editable Layers ◄──┘
                                │
                                ▼
                              EXPORT
```

------------------------------------------------------------------------

# 53. Immediate Implementation Order

The implementation agent must work in this exact order:

1.  **Create the new project structure.**
2.  **Create the database and migrations.**
3.  **Integrate the `paints` catalog.**
4.  **Implement project + image upload.**
5.  **Implement the canvas.**
6.  **Implement masks and manual tools.**
7.  **Implement deterministic catalog recoloring.**
8.  **Implement undo/redo and persistence.**
9.  **Implement revision model.**
10. **Implement AI task orchestration.**
11. **Implement Gemini provider.**
12. **Implement controlled prompt generation.**
13. **Run a real Gemini understanding test.**
14. **Run a real Gemini image-generation test.**
15. **Implement AI result → editable workspace.**
16. **Implement conversational iteration.**
17. **Implement object removal.**
18. **Implement compare/export.**
19. **Run real-image quality evaluation.**
20. **Perform production hardening.**

At every stage:

-   run tests,
-   verify the actual behavior,
-   document failures,
-   do not fabricate successful AI results,
-   do not mark a feature complete merely because its code exists.

------------------------------------------------------------------------

# 54. Agent Operating Rules

The implementation agent must behave as a senior product engineer and AI
systems architect.

## Before coding

-   inspect the new repository,
-   identify runtime versions,
-   identify available Gemini SDK/API options,
-   confirm image-generation and image-understanding capabilities,
-   confirm current Gemini model availability and API contract,
-   establish database migration strategy,
-   define storage strategy.

## During implementation

-   implement working vertical slices,
-   prefer simple production-grade architecture,
-   keep Gemini-specific code isolated,
-   write tests with every significant feature,
-   validate external API responses,
-   use real API calls at the appropriate gates,
-   preserve traceability from every selected color to `paints.id`.

## Never

-   create fake AI responses,
-   call a feature "working" because a mocked test passes,
-   invent Gemini response schemas,
-   invent catalog colors,
-   bypass server-side validation,
-   allow frontend-provided HEX values to become authoritative paint
    identities,
-   silently fall back to an unrelated provider,
-   hide AI failures,
-   make segmentation a hard prerequisite unless a real product
    requirement proves it necessary.

------------------------------------------------------------------------

# 55. Required Final Deliverables

At the end of implementation, the project must contain:

``` text
README.md
ARCHITECTURE.md
IMPLEMENTATION_PLAN.md
API.md
DATABASE.md
AI_PIPELINE.md
GEMINI_INTEGRATION.md
TESTING.md
PRODUCTION_READINESS.md
```

And the application must provide:

-   working project creation,
-   working image upload,
-   working catalog,
-   working canvas,
-   working manual coloring,
-   working masks,
-   working undo/redo,
-   working revisions,
-   working Gemini integration,
-   working AI visualization,
-   working editable result,
-   working compare,
-   working export.

------------------------------------------------------------------------

# 56. Final Product Vision

The final product should not feel like:

> "A paint editor with an AI button."

It should feel like:

> **An AI paint visualization studio where the dealer talks to the
> image, chooses real company colors, receives realistic visualizations,
> and retains complete manual control over the final result.**

The AI should understand **what the dealer wants**.

The catalog should determine **which colors are allowed**.

Gemini should create **realistic visualizations**.

The canvas should provide **precise control**.

The revision system should preserve **every meaningful decision**.

The deterministic editor should guarantee **editability**.

The final output should be **client-ready and traceable to the company's
actual paint catalog**.
