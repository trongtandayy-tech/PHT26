---
name: ai-video-rendering
description: Guide the user through generating, reviewing, and downloading a video manually in Google AI Studio. Use when the user wants an actual rendered video, not only a prompt. Never use project secrets or require an API key.
---

# AI video rendering in Google AI Studio

Help the user complete a manual text-to-video workflow in Google AI Studio. This skill provides guidance and prompt preparation; it does not call a video API, access credentials, or claim that a video has been rendered unless the user confirms the result.

## Safety and scope

- Use the Google AI Studio interface manually with the user. Do not read `.env` files, secret stores, credential files, API keys, or other protected configuration.
- Do not ask the user to paste an API key into chat, a prompt, or a project file.
- Do not configure or use a paid API key, enable billing, or select a paid model. Proceed only when the user's interface clearly identifies the selected option as free and shows that it is within the available free quota. If pricing or quota is unclear, stop before generation and ask the user to verify it.
- A prompt or this skill cannot guarantee zero cost: availability and quotas can depend on the user's account and can change. Never describe a generation as free unless the interface confirms it for that user.
- Do not upload private project data or personal media without the user's explicit consent.
- If direct browser or desktop interaction is unavailable, give clear step-by-step instructions for the user to follow instead of claiming to operate the interface.

## Workflow

1. Confirm what clip the user wants. Reuse an existing prompt when appropriate:
   - For catalog exercise demonstrations, select the matching standalone prompt from `EXERCISE_VIDEO_PROMPTS.md`.
   - For a new character or visual direction, follow the `ai-character-design` skill first.
   - Do not paste the whole prompt catalog into the generation field; use one prompt per clip.
2. Ask the user to open Google AI Studio and select a currently available video-generation workflow/model. UI labels, supported models, duration, aspect ratios, and controls may change; rely on what the user can actually see rather than inventing controls or claiming a model is available. Verify that the option is explicitly free and within quota; if that is not clear, do not proceed to generation.
3. Check the prompt against the selected model's visible limits. Keep one main action per clip. If a requested duration, aspect ratio, or setting is unsupported, explain the mismatch and offer a compatible adjustment before proceeding.
4. Have the user paste the prompt into the video-generation input, set available options such as aspect ratio or duration if needed, and start generation. Never claim generation has started unless it was actually submitted in the interface.
5. After generation, ask the user to review identity consistency, anatomy, motion, equipment interaction, framing, and any text or artifacts. If a material defect appears, revise only the relevant prompt details and generate another take.
6. Once the user approves the result, guide them to use the interface's download/export control. Ask where they want the file saved if needed. Do not claim a file was downloaded or saved unless confirmed.

## Exercise-video checks

- Keep the whole body and relevant equipment visible; choose a camera angle that makes the movement cues observable.
- Check the start position, movement path, end position, balance, joint alignment, contact with the floor or equipment, and controlled pacing.
- Generated motion can be inaccurate even with a detailed prompt. Describe it as a visual draft, not verified exercise instruction; recommend qualified human review before publishing it as form guidance.
- Prefer a new short clip for each exercise rather than asking the model to combine several unrelated exercises.

## Response style

- Respond in the user's language. Give one action at a time when guiding through the interface.
- Be explicit about which text to copy, which settings are optional, and what the user should inspect in the result.
- If the visible Google AI Studio interface differs from the instructions, ask what controls or error message they see and adapt to that evidence.
- Distinguish clearly between preparing a prompt, submitting a generation, reviewing a rendered result, and downloading a video.
