# Prompt tạo video hướng dẫn bài tập

Bộ prompt này dùng cho 21 bài trong `lib/exerciseLibrary.ts`. Dán phần **Prompt chung** cùng prompt của từng bài vào công cụ tạo video. Prompt để bằng tiếng Anh vì đa số công cụ video hiểu mô tả chuyển động ổn định hơn.

## Prompt chung

```text
Create a premium near-photorealistic 3D CGI fitness instruction video, landscape 16:9, 8–12 seconds, one continuous fixed-camera shot in a clean, uncluttered modern gym. Use the same recurring adult fitness trainer as the supplied character reference image in every clip. The digital human should look convincingly lifelike: realistic adult anatomy and proportions, natural skin texture, detailed but understated facial features, realistic hair and fabric, accurate hands and joints, subtle natural expression, and fluid human motion. Dress the trainer in tasteful, fitted charcoal and deep-emerald athletic clothing with no logos; keep the look professional and non-sexual. Use polished cinematic gym lighting with soft key and fill light, realistic materials, balanced contrast, and a clean premium color grade.

Show a light controllable load and demonstrate exactly one slow, technically correct repetition of the named exercise: briefly show the start position, perform the movement smoothly, then return to the start position. Keep the full body and relevant equipment visible; use a clear front-side 45-degree view unless the exercise prompt specifies otherwise. Camera stays steady so the technique is easy to inspect. No logos, watermark, captions, on-screen text, cuts, or extra people crossing the frame. Do not invent equipment or combine exercises. Avoid uncanny faces, distorted limbs, extra fingers, changing equipment, bouncing, jerking, excessive range of motion, or unsafe spinal positions.
```

## Prompt thiết kế nhân vật tham chiếu

Tạo ảnh tham chiếu này trước nếu công cụ video hỗ trợ đưa ảnh nhân vật vào. Dùng cùng ảnh đó cho cả 21 video để giữ nhân vật nhất quán.

```text
Create a premium near-photorealistic 3D CGI character reference sheet for an original adult fitness trainer, not based on any real person or celebrity. Show the exact same person in three full-body views side by side: front, 45-degree, and side profile, standing neutrally with arms slightly away from the torso. Athletic but believable adult proportions, natural face and skin texture, realistic hands, subtle expression, short neat dark hair. Outfit: fitted charcoal training shirt, deep-emerald athletic shorts, plain dark training shoes, no logos or accessories. Soft studio lighting, neutral light-gray seamless background, realistic fabric and skin shaders, polished cinematic character design, anatomically correct, consistent face and body in all three views. Landscape 16:9 composition, no text, no labels, no watermark, no extra limbs, no exaggerated muscles.
```

Nếu công cụ chỉ hỗ trợ một ảnh tham chiếu, hãy dùng ảnh toàn thân góc 45 độ và chọn cùng ảnh đó cho mọi clip. Không yêu cầu AI tự chèn chữ chỉ dẫn vào video; thêm tiêu đề/phụ đề sau bằng trình biên tập để chữ không bị méo.

## Prompt theo bài tập

### 1. Bench press (tạ đòn) — `bench-press`

```text
Show a barbell bench press on a flat bench with safety arms and a spotter standing clear. The athlete lies with feet planted, shoulder blades gently retracted, and wrists stacked over elbows. Lower the bar under control to the mid/lower chest with elbows angled roughly 45–75 degrees from the torso, then press slightly back toward the shoulders. The bar only touches lightly; do not bounce it or lower it toward the neck.
```

### 2. Incline dumbbell press — `incline-db-press`

```text
Show an incline dumbbell press on a bench set to about 30 degrees. Begin with dumbbells above the upper chest, wrists straight and elbows below the wrists. Lower until the chest is comfortably stretched while the shoulders remain comfortable, then press up smoothly without clanking the dumbbells together. Keep the back supported and do not over-arch.
```

### 3. Cable fly — `cable-fly`

```text
Show a standing cable chest fly using two pulleys set around chest height. The athlete takes a stable split stance, leans slightly forward, and keeps a small fixed bend in the elbows. Bring the hands together in a wide hugging arc, then open the arms slowly until the chest is comfortably stretched. Keep the elbows softly bent and do not turn it into a press.
```

### 4. Lat pulldown — `lat-pulldown`

```text
Show a seated lat pulldown with thighs secured under the pad and a shoulder-width or slightly wider grip. Start with arms extended overhead; pull the bar toward the upper chest by driving elbows down, with only a slight backward lean. Return the bar overhead slowly. Never pull the bar behind the neck and do not swing the torso.
```

### 5. Seated cable row — `seated-cable-row`

```text
Show a seated cable row from a stable footplate position. Keep knees softly bent, torso upright, and spine neutral. Pull the handle toward the lower ribs by moving the elbows back close to the body and gently bringing the shoulder blades together; extend the arms forward slowly without rounding the lower back or rocking the torso.
```

### 6. One-arm dumbbell row — `one-arm-db-row`

```text
Show a one-arm dumbbell row with one hand and one knee supported on a flat bench. Keep the back neutral and torso nearly parallel to the floor. Row the dumbbell toward the hip by driving the elbow back; lower it under control until the arm is long. Keep the shoulders and hips square to the floor without twisting the torso.
```

### 7. Overhead press — `overhead-press`

```text
Show a standing barbell overhead press starting with the bar at shoulder height. Brace the abdomen and glutes, keep ribs stacked over the pelvis, and press the bar close in front of the face to directly overhead. Move the head slightly back to let the bar pass, then bring it back under the bar. Do not lean back or over-arch the lower back.
```

### 8. Dumbbell lateral raise — `lateral-raise`

```text
Show a dumbbell lateral raise with light dumbbells at the sides and a soft bend in the elbows. Raise both arms out slightly forward of the torso until the hands reach about shoulder height, then lower slowly over two to three seconds. Keep the neck relaxed; do not shrug, swing the body, or lift above a comfortable range.
```

### 9. Face pull — `face-pull`

```text
Show a rope face pull with the cable set around eye height and a light load. Pull the rope toward the forehead while the elbows travel outward at about shoulder height; finish by gently rotating the hands apart. Pause briefly, then extend the arms under control. Keep the torso still and avoid arching the back.
```

### 10. Incline dumbbell curl — `incline-db-curl`

```text
Show an incline dumbbell curl on a bench set to about 45 degrees. Let the arms hang naturally beside the torso with palms facing forward or turning upward during the curl. Bend the elbows to curl the dumbbells without moving the upper arms or rolling the shoulders forward; lower slowly to the starting position without forcing the elbows behind the body.
```

### 11. Hammer curl — `hammer-curl`

```text
Show a standing dumbbell hammer curl with palms facing each other throughout. Keep elbows close to the torso and shoulders relaxed. Curl both dumbbells smoothly toward the shoulders, then lower them slowly without swinging the body or moving the elbows forward.
```

### 12. Cable triceps pushdown — `cable-pushdown`

```text
Show a cable triceps pushdown using a rope attachment on a high pulley. Keep elbows close to the sides and upper arms still. Extend the elbows to press the rope down, gently separate the rope ends at the bottom, then return upward slowly while keeping control. Do not lean bodyweight onto the rope.
```

### 13. Overhead triceps extension — `overhead-triceps-extension`

```text
Show a standing overhead cable triceps extension using a rope attachment. Face away from a low pulley, hold the rope behind the head, and keep upper arms pointing upward with elbows comfortably close. Extend the elbows to bring the hands overhead, then bend them slowly to return the rope behind the head. Keep ribs down and do not arch the lower back.
```

### 14. Back squat — `back-squat`

```text
Show a barbell back squat in a rack with safety arms, using a light training load. Place the bar securely across the upper back, feet around shoulder width, and toes slightly turned out. Brace, bend hips and knees together, and descend only as far as the athlete can keep a neutral spine; knees track in the same direction as the toes. Stand smoothly without knees collapsing inward or bouncing at the bottom.
```

### 15. Leg press — `leg-press`

```text
Show a leg press machine from a clear side-front angle. Place feet around shoulder width on the platform and keep the lower back and pelvis supported by the seat. Lower the platform under control until the knees are comfortably bent to roughly 90 degrees, then press it away without locking the knees. Do not let the lower back round or lift from the seat.
```

### 16. Leg extension — `leg-extension`

```text
Show a seated leg extension machine. Align the machine pivot with the knee joint and place the padded roller just above the ankles. Extend the knees smoothly until the legs are nearly straight, pause briefly while tightening the thighs, then lower the weight slowly. Do not kick or let the weight stack crash.
```

### 17. Romanian deadlift — `romanian-deadlift`

```text
Show a Romanian deadlift with a light barbell held close to the thighs. Keep a small bend in the knees, brace the abdomen, and push the hips backward while the bar slides close along the thighs and shins. Stop when the hamstrings are comfortably stretched and the spine remains neutral, then drive the hips forward to stand. Do not squat down or round the back.
```

### 18. Lying leg curl — `lying-leg-curl`

```text
Show a lying leg curl machine from the side. Keep the hips gently pressed into the pad and align the machine pivot with the knees. Curl the heels toward the glutes smoothly, pause briefly, then lower over two to three seconds. Keep the pelvis down and avoid lifting the hips or using momentum.
```

### 19. Hip thrust — `hip-thrust`

```text
Show a hip thrust with the upper back supported on a stable bench and a light padded barbell across the hips. Start with hips lowered, feet flat, and shins close to vertical at the top. Drive through the feet to raise the hips until the torso and thighs align, gently squeeze the glutes, and keep ribs down and chin slightly tucked. Lower under control; do not finish by over-arching the lower back.
```

### 20. Standing calf raise — `standing-calf-raise`

```text
Show a standing calf raise on a calf machine or stable raised platform with the balls of the feet supported and heels free. Lower the heels into a comfortable calf stretch, pause briefly, then rise as high as possible onto the toes and pause for one to two seconds. Use a smooth full range without bouncing; keep knees softly unlocked.
```

### 21. Seated calf raise — `seated-calf-raise`

```text
Show a seated calf raise with knees bent and the machine pad resting comfortably above the knees. Place the balls of the feet on the platform with heels free. Lower the heels slowly into a comfortable stretch, then raise them as high as possible and pause briefly. Keep the movement smooth without bouncing or lifting the knees from the pad.
```

## Kiểm tra trước khi đăng lên web

- Xem lại từng clip vì video do AI tạo có thể sai khớp, đường đi của tạ hoặc dụng cụ.
- Nhờ huấn luyện viên kiểm tra tư thế trước khi dùng làm hướng dẫn tập thật.
- Giữ cùng tỷ lệ 16:9 để khớp khung video trên web; nếu công cụ chỉ xuất clip ngắn, rút thời lượng nhưng giữ đúng một lần lặp chậm.
- Chỉ dùng video do bạn tạo hoặc có quyền sử dụng. Khi có URL YouTube/Vimeo/MP4, thêm URL theo `id` tương ứng trong `lib/exerciseMedia.ts`.
