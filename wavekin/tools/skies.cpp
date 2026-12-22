// Renders WAVEKIN's sky panoramas offline: ray-marched volumetric clouds, stars, aurora.
// Doing it here means a phone gets volumetric clouds for the price of one texture read.
//
//   g++ -O3 -march=native -ffast-math -pthread tools/skies.cpp -o /tmp/skies && /tmp/skies out_dir [width]
//
// Each image covers azimuth -90..+90 degrees (centre = straight ahead) and elevation 0..90 with
// v = sqrt(elevation / 90); azimuth = 90 * (.35 q + .65 q^3) for q in -1..1. Both spend the pixels where
// players look: near the horizon and straight ahead.
// Pixels hold (linear / RANGE) ^ (1 / 2.2). RANGE must match SKY_RANGE in src/render/glsl.ts.
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <string>
#include <thread>
#include <vector>
using namespace std;
static const float RANGE = 2.5f, PI = 3.14159265f;
struct V { float x, y, z; };
static V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V norm(V a) { return a * (1.f / sqrtf(dot(a, a))); }
static V mix(V a, V b, float t) { return a + (b - a) * t; }
static float mixf(float a, float b, float t) { return a + (b - a) * t; }
static float sat(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static float ss(float a, float b, float x) { x = sat((x - a) / (b - a)); return x * x * (3 - 2 * x); }
static V hex(uint32_t h) { auto f = [](float c) { return powf(c / 255.f, 2.2f); };
  return {f((h >> 16) & 255), f((h >> 8) & 255), f(h & 255)}; }
static inline uint32_t hsh(int x, int y, int z) {
  uint32_t h = x * 374761393u + y * 668265263u + z * 2147483647u * 3u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }
static inline float r01(uint32_t h) { return (h & 0xffffff) / 16777215.f; }
static float vnoise(V p) {
  int x = floorf(p.x), y = floorf(p.y), z = floorf(p.z); float fx = p.x - x, fy = p.y - y, fz = p.z - z;
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10); fz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  auto n = [&](int a, int b, int c) { return r01(hsh(x + a, y + b, z + c)); };
  return mixf(mixf(mixf(n(0,0,0), n(1,0,0), fx), mixf(n(0,1,0), n(1,1,0), fx), fy),
              mixf(mixf(n(0,0,1), n(1,0,1), fx), mixf(n(0,1,1), n(1,1,1), fx), fy), fz); }
static float fbm(V p, int o) { float a = .5f, s = 0, t = 0; for (int i = 0; i < o; i++) { s += a * vnoise(p); t += a; a *= .5f; p = p * 2.03f + V{17.1f, 3.7f, 9.2f}; } return s / t; }
static float worley(V p) { // inverted distance to nearest feature point: round, cauliflower billows
  int x = floorf(p.x), y = floorf(p.y), z = floorf(p.z); float d = 9;
  for (int c = -1; c <= 1; c++) for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
    uint32_t h = hsh(x + a, y + b, z + c); V q{x + a + r01(h), y + b + r01(h * 48271u >> 3), z + c + r01(h * 69621u >> 5)};
    q = q - p; d = min(d, dot(q, q)); }
  return 1 - min(1.f, sqrtf(d)); }

struct Sky { const char* name; V zen, mid, hor; float midAt; float sunAz, sunEl; V sunCol; float glow; V amb, ambLow;
  float cover, tall, dens, scale; float hazeKm; V haze; int night; float cirrus; V cirrusCol; float seed; };
static const float DEG = PI / 180;
static Sky skies[] = {
 {"lagoon", hex(0x0648d6), hex(0x1f97ff), hex(0x9fefff), .30f, 16, 34, V{1.0f,.95f,.84f}*3.4f, .35f, hex(0xa8d0ff)*1.75f, hex(0xb4c8ff)*1.35f, .285f, .95f, 1.0f, 1.0f, 44, hex(0xc4f3ff), 0, .30f, hex(0xffffff)*1.05f, 64.9f},
 {"ember",  hex(0x3a1f9c), hex(0xf0407e), hex(0xffb347), .24f, 9, 9, V{1.0f,.50f,.20f}*4.2f, .9f, hex(0xb04be0)*.62f, hex(0xff4f86)*.85f, .39f, 1.1f, 1.1f, 1.0f, 46, hex(0xff9a55), 0, .75f, hex(0xff7a70)*1.2f, 47.9f},
 {"glow",   hex(0x07073a), hex(0x1a1f8c), hex(0x18a7c9), .28f, 13, 27, V{.62f,.78f,1.0f}*1.25f, .30f, hex(0x4b3fe0)*.55f, hex(0x6a2fc0)*.50f, .31f, .75f, 1.0f, 1.0f, 40, hex(0x1b7fae), 1, .0f, hex(0x5a6cff)*.5f, 83.2f},
 {"frost",  hex(0x4a5cf0), hex(0xb79cff), hex(0xffd3ea), .30f, 12, 17, V{1.0f,.78f,.74f}*3.0f, .6f, hex(0xb4b0ff)*1.15f, hex(0xffaee0)*.98f, .37f, .85f, .9f, 1.15f, 42, hex(0xffd9ee), 0, .85f, hex(0xffe1f3)*1.1f, 121.7f},
 {"gold",   hex(0x2468d0), hex(0x86c2ee), hex(0xffdf98), .30f, 14, 16, V{1.0f,.80f,.48f}*3.6f, .9f, hex(0xc4ccff)*1.35f, hex(0xffc890)*1.15f, .34f, 1.0f, 1.0f, 1.0f, 44, hex(0xffe8bc), 0, .55f, hex(0xfff0d0)*1.1f, 23.4f},
 {"dusk",   hex(0x150f5c), hex(0x7a35b4), hex(0xff7a9c), .27f, -11, 6, V{1.0f,.42f,.44f}*3.0f, .8f, hex(0x6a4fd8)*.75f, hex(0xff5fa8)*.70f, .37f, 1.15f, 1.1f, .95f, 44, hex(0xff86a8), 0, .70f, hex(0xff8fc0)*.9f, 151.2f},
 {"fog",    hex(0x8fbcc4), hex(0xbcd8d2), hex(0xf4efd6), .34f, 9, 22, V{1.0f,.94f,.80f}*1.9f, .7f, hex(0xc8dcd8)*1.05f, hex(0xa8c4c0)*1.0f, .46f, .55f, .8f, .8f, 15, hex(0xe8ecd8), 0, .40f, hex(0xffffff)*.9f, 38.8f},
 {"storm",  hex(0x0a1626), hex(0x1f3a52), hex(0x6a9c98), .22f, -8, 24, V{.62f,.80f,.90f}*1.5f, .35f, hex(0x4a6c8c)*.80f, hex(0x243a54)*.80f, .60f, 1.25f, 1.25f, .85f, 30, hex(0x5c8c8c), 0, .0f, hex(0x5a6cff)*.5f, 207.3f},
 {"ash",    hex(0x12050c), hex(0x5c1410), hex(0xff5c1c), .26f, 5, 11, V{1.0f,.36f,.12f}*3.4f, .9f, hex(0x54283c)*.60f, hex(0xff441a)*.70f, .50f, 1.3f, 1.2f, .95f, 30, hex(0xe04a1c), 0, .60f, hex(0xff5030)*.8f, 96.6f},
 {"aurora", hex(0x03102a), hex(0x0b3660), hex(0x66d8c4), .26f, -12, 19, V{.60f,.95f,1.0f}*1.3f, .30f, hex(0x3f8fb0)*.55f, hex(0x2f7fa0)*.50f, .20f, .60f, 1.0f, 1.0f, 40, hex(0x4fb4a8), 1, .0f, hex(0x5a6cff)*.5f, 311.9f},
};
static const float LO = .8f, HI = 6.4f; // cloud layer, km
static float density(const Sky& s, V p, bool fine) {
  float h = (p.y - LO) / (HI - LO); if (h < 0 || h > 1) return 0;
  V q = V{p.x + s.seed, p.y, p.z - s.seed} * (.22f * s.scale);
  float cov = fbm({q.x, 1.7f, q.z}, 3);
  cov -= .16f * exp(-(p.x * p.x + p.z * p.z) / 60.f);             // open sky overhead, towers in the distance
  float top = .13f + s.tall * .95f * ss(.44f, .70f, cov);         // denser columns grow taller
  float prof = ss(0, .07f, h) * (1 - ss(top * .45f, top, h));
  if (prof <= 0) return 0;
  float w = worley(V{p.x + s.seed, p.y * 1.05f, p.z} * (.95f * s.scale)) * .62f + worley(V{p.x, p.y * 1.1f, p.z + s.seed} * (2.1f * s.scale)) * .38f;
  float d = cov * .62f + w * .50f - (1 - s.cover * prof) * .78f - .03f;
  if (d <= 0) return 0;
  if (fine) { float e = worley(p * 4.7f) * .6f + worley(p * 10.1f) * .4f; d -= (1 - e) * .135f * (1 - sat(d * 2.2f)); }
  return d <= 0 ? 0 : min(d * 7.5f, 1.f) * s.dens; }
static float hg(float c, float g) { float g2 = g * g; return (1 - g2) / (4 * PI * powf(1 + g2 - 2 * g * c, 1.5f)); }
static V render(const Sky& s, V d, float jitter) {
  float el = asinf(sat(d.y)) / (PI / 2), az = atan2f(d.x, d.z);
  V sun{sinf(s.sunAz * DEG) * cosf(s.sunEl * DEG), sinf(s.sunEl * DEG), cosf(s.sunAz * DEG) * cosf(s.sunEl * DEG)};
  float t = powf(el, .72f); float mu = dot(d, sun);
  V c = t < s.midAt ? mix(s.hor, s.mid, ss(0, 1, t / s.midAt)) : mix(s.mid, s.zen, ss(0, 1, (t - s.midAt) / (1 - s.midAt) * 1.25f));
  c = c + s.sunCol * (.055f * s.glow * powf(sat(mu * .5f + .5f), 14) + .16f * s.glow * powf(sat(mu), 90));
  if (s.night) {
    V g{d.x * 210, d.y * 210, d.z * 210}; int x = floorf(g.x), y = floorf(g.y), z = floorf(g.z); uint32_t h = hsh(x, y, z);
    float band = expf(-powf((d.x * .75f + d.y * .55f - .42f) * 3.1f, 2)); float mw = band * fbm(d * 7.f, 5);
    if (r01(h) > .9955f - band * .011f) { V o = V{x + .3f + .4f * r01(h * 7u), y + .3f + .4f * r01(h * 13u), z + .3f + .4f * r01(h * 29u)} - g; float q = dot(o, o);
      float m = powf(r01(h * 31u), 5); c = c + mix(hex(0xbfd4ff), hex(0xffd9b8), r01(h * 37u)) * (expf(-q * 26) * (.55f + 5.f * m)) * ss(0, .1f, el); }
    c = c + mix(hex(0x7a4bff), hex(0x36c8ff), fbm(d * 3.f, 3)) * (mw * mw * 1.25f);
    for (int k = 0; k < 3; k++) { // aurora: folded curtains, bright at the hem, long vertical rays
      float f = az * (2.1f + k * .6f) + k * 2.3f; float hem = .15f + .085f * k + .055f * sinf(f * 1.7f + k) + .035f * sinf(f * 4.3f + 1.3f * k);
      float up = (el - hem) / (.30f + .06f * k); float fold = powf(fbm({f * 3.2f + sinf(f * 5) * .3f, k * 5.f, 0}, 3), 1.6f) * 2.0f;
      float ray = .55f + .75f * vnoise({az * 95 + k * 40, el * 2.4f, k * 3.f}) * vnoise({az * 31, 2, 8.f * k});
      float a = up < 0 ? expf(up * 46) : expf(-up * 3.2f); a *= fold * ray * ss(1.55f, .7f, fabsf(az));
      c = c + mix(hex(0x19ffb0), hex(0xc43bff), ss(.05f, .75f, up + k * .12f)) * (a * (.80f - .17f * k)); }
    float ma = acosf(min(1.f, mu)) / DEG; // the moon: cratered disc with a soft halo
    if (ma < 7.5f) { V rgt = norm(V{sun.z, 0, -sun.x}); V up{-sun.y * sun.x, 1 - sun.y * sun.y, -sun.y * sun.z}; up = norm(up);
      float u = dot(d, rgt) / sinf(7.5f * DEG), v = dot(d, up) / sinf(7.5f * DEG); float n = fbm({u * 2.2f + 9, v * 2.2f, 3}, 5), cr = worley({u * 3.4f, v * 3.4f, 1});
      float sh = sqrtf(sat(1 - u * u - v * v)); V m = mix(hex(0x9db8ff), hex(0xfff6e8), ss(.32f, .62f, n)) * (.95f + .75f * sh) * (.84f + .3f * cr);
      c = mix(c, m * 1.12f, ss(7.5f, 7.36f, ma)); }
    c = c + hex(0x9fc4ff) * (.34f * expf(-max(0.f, ma - 7.5f) * .28f));
  }
  if (s.cirrus > 0) { float k = 9 / (d.y + .05f); V p{d.x * k * .10f + s.seed, 0, d.z * k * .16f}; float w = fbm(p * 1.3f, 4); p.x += w * 1.9f;
    float a = ss(.48f, .86f, fbm({p.x * 1.2f, 3, p.z * 4.4f}, 6)) * s.cirrus * ss(.02f, .22f, el);
    c = mix(c, s.cirrusCol * (.8f + 1.2f * powf(sat(mu), 6)), a * .8f); }
  if (d.y > .004f) {
    float t0 = LO / d.y, t1 = min(HI / d.y, t0 + 34.f); const int N = 170; float dt = (t1 - t0) / N, T = 1; V L{0, 0, 0}; float dist = 0, wsum = 0;
    float ph = mixf(hg(mu, .72f), hg(mu, -.18f), .42f), ph2 = mixf(hg(mu, .35f), .0796f, .5f);
    if (t0 < 60) for (int i = 0; i < N && T > .012f; i++) {
      float tt = t0 + (i + jitter) * dt; V p = d * tt; float de = density(s, p, true); if (de <= 0) continue;
      float od = 0, st = .10f; V q = p; for (int j = 0; j < 7; j++) { q = q + sun * st; od += density(s, q, j < 3) * st; st *= 1.55f; }
      float h = (p.y - LO) / (HI - LO), sig = 5.0f;
      float powder = 1 - .62f * expf(-de * 3.2f);
      float li = expf(-od * sig) * ph * 7.2f + expf(-od * sig * .28f) * ph2 * 7.5f + expf(-od * sig * .07f) * .085f;
      V e = s.sunCol * (li * powder * .56f) + mix(s.ambLow, s.amb, ss(0, .5f, h)) * (.52f + .55f * h);
      float a = 1 - expf(-de * sig * dt); L = L + e * (T * a); dist += tt * T * a; wsum += T * a; T *= 1 - a; }
    if (wsum > 0) { dist /= wsum; float hz = 1 - expf(-powf(dist / s.hazeKm, 1.5f)); L = mix(L * (1 / wsum), mix(s.haze, c, .55f), hz); c = c * T + L * (1 - T); }
  }
  return mix(c, s.haze, .55f * expf(-el * 90 / 1.1f)); }
int main(int ac, char** av) {
  string dir = ac > 1 ? av[1] : "."; int W = ac > 2 ? atoi(av[2]) : 2048, H = W / 2, SPP = W >= 1536 ? 2 : 1;
  for (auto& s : skies) { if (ac > 3 && string(av[3]) != s.name) continue;
    vector<uint8_t> px(W * H * 3); atomic<int> row{0}; vector<thread> th;
    for (unsigned k = 0; k < thread::hardware_concurrency(); k++) th.emplace_back([&] { for (int y; (y = row++) < H;) for (int x = 0; x < W; x++) {
      V c{0, 0, 0}; for (int a = 0; a < SPP; a++) { float o = SPP > 1 ? .25f + .5f * a : .5f, u = (x + o) / W, v = 1 - (y + o) / H;
        float q = u * 2 - 1, az = (.35f * q + .65f * q * q * q) * PI / 2, el = v * v * PI / 2; V d{sinf(az) * cosf(el), sinf(el), cosf(az) * cosf(el)}; c = c + render(s, d, r01(hsh(x, y, a + 5))); }
      c = c * (1.f / SPP); float f[3] = {c.x, c.y, c.z}; for (int k = 0; k < 3; k++) px[(y * W + x) * 3 + k] = 255 * powf(sat(f[k] / RANGE), 1 / 2.2f) + r01(hsh(x, y, k + 77)); } });
    for (auto& t : th) t.join(); FILE* f = fopen((dir + "/" + s.name + ".ppm").c_str(), "wb"); fprintf(f, "P6 %d %d 255\n", W, H); fwrite(px.data(), 1, px.size(), f); fclose(f); fprintf(stderr, "%s\n", s.name); } }
