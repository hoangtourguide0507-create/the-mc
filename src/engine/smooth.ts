/** Làm mượt không phụ thuộc tốc độ khung hình: a += (b-a)(1-e^{-k·dt}). Không dùng lerp(a,b,dt*k). */
export function damp(a: number, b: number, k: number, dt: number): number {
  return a + (b - a) * (1 - Math.exp(-k * dt));
}
