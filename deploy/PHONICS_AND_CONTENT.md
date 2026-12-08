# Phonics & content guide

## Teaching order (systematic synthetic phonics, UK)
Introduce graphemes in this order; episodes only use graphemes already taught plus at most one new one.

1. s a t p i n
2. m d g o c k
3. ck e u r
4. h b f ff l ll ss
5. j v w x y z zz qu
6. ch sh th ng
7. ai ee igh oa oo ar or ur ow oi ear air ure er

Tricky words (taught as sight words via the sprite game): I, the, to, no, go, into, he, she, we, me, be, was, my, you, they, her, all, are.

Words used so far (first episode + I spy): sun, bug, dog, in, lit, bat, hat, egg, bun, hug, not, sad, cap, cup, bed, pen. Distractors: bus, cup, pig, hen, cat, mug.

## Recording the sounds
One clip per grapheme, ~1 second, WAV/MP3/WebM, normalised volume, trimmed silence.
- Stretchy sounds held: s "sssss", m "mmmm", n "nnnn", f "ffff", l "llll", r "rrrr", v, z, sh, th.
- Bouncy sounds clipped and almost whispered, **no "uh"**: p, t, k/c, b, d, g, j.
- Short vowels: a (apple), e (egg), i (ink), o (on), u (up).
- Also record each target word whole, and (ideally) all narration lines, in the same voice. The grown-up's own voice is ideal.

## Writing an episode
- 8–12 scenes, ~5–8 minutes. A journey with a clear goal, a companion, a gentle surprise, a kind character, and a cliffhanger into the next place.
- Each scene: one action, with a story reason. Mix blend / spell / seek / go.
- Every target word appears at least 3 times across the episode (narration, task, storybook).
- Narration sentences short; `[word]` only for decodable words she can read now.
- Picture choices for blending must be unambiguous emoji/illustrations.
- Seek questions: wearing / holding / next to / on / in. Answer must be one obvious, decodable word.
- Funny beats every 2–3 scenes (the hat lands on the dog; the bat says "boo").

## Episode JSON schema (informal)
```jsonc
{
  "id": "bears-cave-01", "place": "bears-cave", "title": "…", "keyWord": "hunt",
  "scenes": [{
    "background": "#A8DA85", "winBackground": "#F4C766",
    "items":    [{ "emoji": "🐻", "x": 66, "y": 56, "size": 96, "name": "bear" }],
    "winItems": [ … ],                    // optional: replaces items on success
    "narration": "The bear is [not] [sad].",
    "task": { "t": "blend", "w": "bug", "o": ["bug","pig","hen"] }
         // | { "t": "spell", "w": "dog", "tl": "dogpat" }          tl = tile pool
         // | { "t": "seek", "find": "bear", "q": "What is he wearing?", "w": "hat", "tl": "hatsip" }
         // | { "t": "go", "label": "Peek!" }
    "after": "A little bug! Hello, bug!"
  }],
  "storybook": "Robin met a [bug] and a [dog]. …",
  "cliffhanger": "…"
}
```
"Robin" in content should become `{childName}` at runtime.
