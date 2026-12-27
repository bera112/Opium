"""Draws src/assets/grain.webp: seamless wood planks as light and shade only, so any wall color shows through."""
import numpy as np
from PIL import Image
W, H, N = 860, 2000, 4          # drawn at twice its size on screen (430 x 1000); four planks wide
rng = np.random.default_rng(11)
y = np.linspace(0, 2 * np.pi, H, endpoint=False)[:, None]
pw = W // N
out = np.zeros((H, W))
def blur(a, k, axis):            # wraps round, so the tile repeats without a seam
    f = np.fft.fft(a, axis=axis); n = a.shape[axis]
    g = np.exp(-2 * (np.pi * np.fft.fftfreq(n) * k) ** 2)
    return np.fft.ifft(f * (g[:, None] if axis == 0 else g[None]), axis=axis).real
for p in range(N):
    x = np.linspace(-1, 1, pw)[None]
    c = rng.uniform(-0.45, 0.45)
    f = 3.4 * (x - c) ** 2 + 0.9 * np.cos(y + rng.uniform(0, 6.28)) + 0.35 * np.cos(2 * y + rng.uniform(0, 6.28))
    for k in (2, 3, 5, 7):
        f = f + 0.16 / k * np.sin(k * y + rng.uniform(0, 6.28) + x * rng.uniform(-1.6, 1.6))
    s = (f * rng.uniform(3.6, 4.4)) % 1
    ring = np.where(s < 0.82, s / 0.82, (1 - s) / 0.18)             # soft on one side, crisp on the other
    fib = blur(rng.normal(size=(H, pw)), 60, 0); fib = blur(fib, 0.8, 1); fib /= fib.std()
    v = -0.62 * ring ** 2.2 + 0.2 + 0.13 * fib + rng.uniform(-0.12, 0.12)
    v[:, :3] = -1.9; v[:, 3:5] = 0.85                               # the gap between boards, and its lit edge
    out[:, p * pw:(p + 1) * pw] = v
# The grain runs lengthwise, so a third of the rows is plenty; padded first so the ends still meet.
R = 700
pad = Image.fromarray(np.concatenate([out[-H // 2:], out, out[:H // 2]]))
out = np.array(pad.resize((W, 2 * R), Image.LANCZOS))[R // 2:R // 2 + R]
a = np.clip(np.abs(out) * 0.17, 0, 0.42)
img = np.zeros((R, W, 4), np.uint8)
img[..., :3] = np.where(out[..., None] > 0, (255, 255, 255), (2, 26, 24))
img[..., 3] = (a * 255).astype(np.uint8)
Image.fromarray(img).save('src/assets/grain.webp', quality=1, alpha_quality=30, method=6)
