#ifndef AXIOMA_INT256_H
#define AXIOMA_INT256_H

#include <stdint.h>

typedef struct {
  uint64_t w0; // bits 0..63 (LSB)
  uint64_t w1; // bits 64..127
  uint64_t w2; // bits 128..191
  uint64_t w3; // bits 192..255 (MSB, sign bit at bit 63)
} i256_t;

static inline void i256_set_zero(i256_t* dst) {
  dst->w0 = 0;
  dst->w1 = 0;
  dst->w2 = 0;
  dst->w3 = 0;
}

static inline void i256_set_min(i256_t* dst) {
  dst->w0 = 0;
  dst->w1 = 0;
  dst->w2 = 0;
  dst->w3 = 0x8000000000000000ULL;
}

static inline void i256_set_max(i256_t* dst) {
  dst->w0 = 0xFFFFFFFFFFFFFFFFULL;
  dst->w1 = 0xFFFFFFFFFFFFFFFFULL;
  dst->w2 = 0xFFFFFFFFFFFFFFFFULL;
  dst->w3 = 0x7FFFFFFFFFFFFFFFULL;
}

static inline int32_t i256_is_neg(const i256_t* a) {
  return (a->w3 >> 63) != 0;
}

static inline int32_t i256_is_zero(const i256_t* a) {
  return (a->w0 | a->w1 | a->w2 | a->w3) == 0;
}

static inline void i256_from_i128(i256_t* dst, __int128 v) {
  uint64_t lo = (uint64_t)v;
  uint64_t hi = (uint64_t)((unsigned __int128)v >> 64);
  uint64_t ext = (0 > v) ? 0xFFFFFFFFFFFFFFFFULL : 0ULL;
  dst->w0 = lo;
  dst->w1 = hi;
  dst->w2 = ext;
  dst->w3 = ext;
}

static inline __int128 i256_clamp_to_i128(const i256_t* a) {
  unsigned __int128 umax = (((unsigned __int128)1) << 127) - 1;
  __int128 s128_max = (__int128)umax;
  __int128 s128_min = -s128_max - 1;

  if (!i256_is_neg(a)) {
    if (a->w3 != 0 || a->w2 != 0 || (a->w1 >> 63) != 0) return s128_max;
    unsigned __int128 u = ((unsigned __int128)a->w1 << 64) | (unsigned __int128)a->w0;
    return (__int128)u;
  } else {
    if (a->w3 != 0xFFFFFFFFFFFFFFFFULL || a->w2 != 0xFFFFFFFFFFFFFFFFULL || (a->w1 >> 63) == 0) {
      return s128_min;
    }
    unsigned __int128 u = ((unsigned __int128)a->w1 << 64) | (unsigned __int128)a->w0;
    return (__int128)u;
  }
}

static inline void i256_raw_add(i256_t* dst, const i256_t* a, const i256_t* b) {
  unsigned __int128 s0 = (unsigned __int128)a->w0 + b->w0;
  unsigned __int128 s1 = (unsigned __int128)a->w1 + b->w1 + (uint64_t)(s0 >> 64);
  unsigned __int128 s2 = (unsigned __int128)a->w2 + b->w2 + (uint64_t)(s1 >> 64);
  uint64_t s3 = a->w3 + b->w3 + (uint64_t)(s2 >> 64);
  dst->w0 = (uint64_t)s0;
  dst->w1 = (uint64_t)s1;
  dst->w2 = (uint64_t)s2;
  dst->w3 = s3;
}

static inline void i256_neg_inplace(i256_t* a) {
  i256_t inv = { ~a->w0, ~a->w1, ~a->w2, ~a->w3 };
  i256_t one = { 1, 0, 0, 0 };
  i256_raw_add(a, &inv, &one);
}

static inline void i256_add_assign(i256_t* a, const i256_t* b) {
  int32_t sa = i256_is_neg(a);
  int32_t sb = i256_is_neg(b);
  i256_raw_add(a, a, b);
  int32_t sr = i256_is_neg(a);
  if (sa == sb && sr != sa) {
    if (sa) i256_set_min(a);
    else i256_set_max(a);
  }
}

static inline void i256_sub_assign(i256_t* a, const i256_t* b) {
  if (b->w0 == 0 && b->w1 == 0 && b->w2 == 0 && b->w3 == 0x8000000000000000ULL) {
    if (!i256_is_neg(a)) {
      i256_set_max(a);
      return;
    }
    i256_raw_add(a, a, b);
    return;
  }
  i256_t neg_b = *b;
  i256_neg_inplace(&neg_b);
  i256_add_assign(a, &neg_b);
}

static inline int32_t u256_cmp(const i256_t* a, const i256_t* b) {
  if (a->w3 != b->w3) return (a->w3 > b->w3) ? 1 : -1;
  if (a->w2 != b->w2) return (a->w2 > b->w2) ? 1 : -1;
  if (a->w1 != b->w1) return (a->w1 > b->w1) ? 1 : -1;
  if (a->w0 != b->w0) return (a->w0 > b->w0) ? 1 : -1;
  return 0;
}

static inline void u256_shl1_inplace(i256_t* a) {
  a->w3 = (a->w3 << 1) | (a->w2 >> 63);
  a->w2 = (a->w2 << 1) | (a->w1 >> 63);
  a->w1 = (a->w1 << 1) | (a->w0 >> 63);
  a->w0 = a->w0 << 1;
}

static inline void u256_sub_assign(i256_t* a, const i256_t* b) {
  i256_t inv = { ~b->w0, ~b->w1, ~b->w2, ~b->w3 };
  i256_t one = { 1, 0, 0, 0 };
  i256_raw_add(a, a, &inv);
  i256_raw_add(a, a, &one);
}

static inline int32_t u256_msb(const i256_t* a) {
  if (a->w3 != 0) return 255 - __builtin_clzll(a->w3);
  if (a->w2 != 0) return 191 - __builtin_clzll(a->w2);
  if (a->w1 != 0) return 127 - __builtin_clzll(a->w1);
  if (a->w0 != 0) return 63 - __builtin_clzll(a->w0);
  return -1;
}

static inline void i256_mul_assign(i256_t* a, const i256_t* b) {
  if (i256_is_zero(a) || i256_is_zero(b)) {
    i256_set_zero(a);
    return;
  }

  int32_t neg = i256_is_neg(a) ^ i256_is_neg(b);
  i256_t ua = *a;
  i256_t ub = *b;
  if (i256_is_neg(&ua)) i256_neg_inplace(&ua);
  if (i256_is_neg(&ub)) i256_neg_inplace(&ub);

  // Fast-path: both magnitudes fit in 128 bits -> product guaranteed <= 256 bits
  if ((ua.w2 | ua.w3 | ub.w2 | ub.w3) == 0) {
    uint64_t x0 = ua.w0, x1 = ua.w1;
    uint64_t y0 = ub.w0, y1 = ub.w1;

    unsigned __int128 p00 = (unsigned __int128)x0 * y0;
    unsigned __int128 p01 = (unsigned __int128)x0 * y1;
    unsigned __int128 p10 = (unsigned __int128)x1 * y0;
    unsigned __int128 p11 = (unsigned __int128)x1 * y1;

    unsigned __int128 mid = (p00 >> 64) + (uint64_t)p01 + (uint64_t)p10;
    unsigned __int128 hi = p11 + (p01 >> 64) + (p10 >> 64) + (mid >> 64);

    uint64_t r0 = (uint64_t)p00;
    uint64_t r1 = (uint64_t)mid;
    uint64_t r2 = (uint64_t)hi;
    uint64_t r3 = (uint64_t)(hi >> 64);

    if (!neg && (r3 >> 63) != 0) {
      i256_set_max(a);
      return;
    }
    if (neg && (r3 > 0x8000000000000000ULL || (r3 == 0x8000000000000000ULL && (r0 | r1 | r2) != 0))) {
      i256_set_min(a);
      return;
    }
    a->w0 = r0;
    a->w1 = r1;
    a->w2 = r2;
    a->w3 = r3;
    if (neg) i256_neg_inplace(a);
    return;
  }

  uint64_t x[4] = { ua.w0, ua.w1, ua.w2, ua.w3 };
  uint64_t y[4] = { ub.w0, ub.w1, ub.w2, ub.w3 };
  uint64_t p[8] = { 0, 0, 0, 0, 0, 0, 0, 0 };

  for (int32_t i = 0; i != 4; i++) {
    if (x[i] == 0) continue;
    uint64_t carry = 0;
    for (int32_t j = 0; j != 4; j++) {
      unsigned __int128 prod = (unsigned __int128)x[i] * y[j] + p[i + j] + carry;
      p[i + j] = (uint64_t)prod;
      carry = (uint64_t)(prod >> 64);
    }
    p[i + 4] = carry;
  }

  if ((p[4] | p[5] | p[6] | p[7]) != 0) {
    if (neg) i256_set_min(a);
    else i256_set_max(a);
    return;
  }
  if (!neg && (p[3] >> 63) != 0) {
    i256_set_max(a);
    return;
  }
  if (neg && (p[3] > 0x8000000000000000ULL || (p[3] == 0x8000000000000000ULL && (p[0] | p[1] | p[2]) != 0))) {
    i256_set_min(a);
    return;
  }

  a->w0 = p[0];
  a->w1 = p[1];
  a->w2 = p[2];
  a->w3 = p[3];
  if (neg) i256_neg_inplace(a);
}

static inline void i256_div_assign(i256_t* a, const i256_t* b) {
  if (i256_is_zero(b)) {
    i256_set_zero(a);
    return;
  }

  int32_t neg = i256_is_neg(a) ^ i256_is_neg(b);
  i256_t ua = *a;
  i256_t ub = *b;
  if (i256_is_neg(&ua)) i256_neg_inplace(&ua);
  if (i256_is_neg(&ub)) i256_neg_inplace(&ub);

  if (u256_cmp(&ub, &ua) > 0) {
    i256_set_zero(a);
    return;
  }

  // Fast-path: both operands fit in 128 bits
  if ((ua.w2 | ua.w3 | ub.w2 | ub.w3) == 0) {
    unsigned __int128 x128 = ((unsigned __int128)ua.w1 << 64) | ua.w0;
    unsigned __int128 y128 = ((unsigned __int128)ub.w1 << 64) | ub.w0;
    unsigned __int128 q128 = x128 / y128;
    a->w0 = (uint64_t)q128;
    a->w1 = (uint64_t)(q128 >> 64);
    a->w2 = 0;
    a->w3 = 0;
    if (neg) i256_neg_inplace(a);
    return;
  }

  i256_t q = { 0, 0, 0, 0 };
  i256_t r = { 0, 0, 0, 0 };
  uint64_t words[4] = { ua.w0, ua.w1, ua.w2, ua.w3 };
  int32_t top_bit = u256_msb(&ua);

  for (int32_t bit = top_bit; bit >= 0; bit--) {
    u256_shl1_inplace(&r);
    uint64_t cur_bit = (words[bit >> 6] >> (bit & 63)) & 1ULL;
    r.w0 |= cur_bit;
    if (u256_cmp(&r, &ub) >= 0) {
      u256_sub_assign(&r, &ub);
      int32_t w_idx = bit >> 6;
      uint64_t mask = 1ULL << (bit & 63);
      if (w_idx == 0) q.w0 |= mask;
      else if (w_idx == 1) q.w1 |= mask;
      else if (w_idx == 2) q.w2 |= mask;
      else q.w3 |= mask;
    }
  }

  if (!neg && (q.w3 >> 63) != 0) {
    i256_set_max(a);
    return;
  }
  *a = q;
  if (neg) i256_neg_inplace(a);
}

#endif
