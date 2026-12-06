---
name: ai-character-design
description: Design polished, coherent AI character concepts and ready-to-use image or video prompts. Use when creating, refining, or keeping a character visually consistent, especially for realistic fitness demonstrations.
---

# AI character design

Create intentional, polished character designs and prompts that feel coherent with the user's product, audience, and requested medium. "Premium" means clear art direction and restraint, not simply more detail or more effects.

## Workflow

1. Identify the character's role, audience, setting, intended medium (image, turnaround sheet, or video), and desired realism or art style from the user's request and relevant project context.
2. Reuse an existing brand palette or visual language when one is clearly established. Do not invent brand claims, logos, or product details. If a missing choice would materially change the result, ask a concise question; otherwise state a sensible default and continue.
3. Define a compact character brief before writing the generation prompt:
   - silhouette and proportions;
   - face, hair, age range, and distinctive but believable features;
   - wardrobe, fit, materials, and functional details;
   - a restrained palette with a clear dominant color, supporting colors, and one purposeful accent;
   - personality conveyed through posture, expression, and styling.
4. Translate the brief into one self-contained prompt for the requested model. Use direct, concrete visual language and remove conflicting or redundant style instructions.
5. Add a negative prompt only when the target tool supports one. Focus it on likely defects for this concept rather than appending a generic wall of exclusions.

## Art direction for a polished result

- Establish one visual focal point and a readable silhouette at thumbnail size.
- Use a small, coordinated palette and purposeful contrast. Prefer refined fabric, surface, and construction details over ornamental clutter.
- Match clothing, props, materials, and styling to the character's role and environment. Details should look functional and intentional.
- Specify natural, believable anatomy, facial features, skin, hair, and fabric when realism is requested. Avoid plastic skin, excessive retouching, exaggerated proportions, and artificial-looking muscle definition.
- Describe lighting, background, composition, lens or camera angle, and depth of field in terms that support the character rather than compete with them.
- Avoid defaulting to neon, random glowing trim, excessive chrome, busy armor, unnecessary accessories, arbitrary text, logos, or unrelated futuristic effects. Use these only when the user explicitly wants them and they fit the concept.
- Do not rely on vague praise such as "beautiful," "cool," or "high quality" as a substitute for specific visual direction.

## Image prompts

Specify the character, pose, wardrobe, environment, composition, lighting, and rendering style. For a reusable character reference, request a clean turnaround or consistent front, side, and back views with the same face, proportions, outfit, and colors. Do not combine a turnaround sheet with a dramatic action scene unless the user requests both.

## Video and exercise prompts

- Define the starting pose, visible action phases, ending pose, pace, and number of repetitions when relevant.
- Choose a camera view that makes the important body alignment, limbs, equipment, and points of contact visible. Keep the full body in frame when demonstrating an exercise.
- Keep identity, face, body proportions, clothing, equipment, lighting, and environment consistent across frames.
- Request physically plausible movement, balance, gravity, equipment interaction, and controlled transitions. Do not add actions that were not requested.
- For exercise demonstrations, describe the form cues and equipment explicitly; use a light demonstration load unless the user specifies otherwise. Do not present generated movement as a substitute for expert review.

## Output format

Unless the user asks for another format, respond in the user's language with:

1. A brief character direction summary.
2. One ready-to-copy generation prompt, in English by default when the user wants a model-friendly prompt.
3. An optional short negative prompt, clearly separated and only if supported by the target tool.
4. Any assumptions that affect the design, stated briefly.

When generating several prompts for one character, repeat the character's defining visual traits in each prompt so each remains usable on its own. Vary only the requested pose, action, camera, or setting.
