#include <stdint.h>

#define MAX_SLOTS 128
#define MAX_TEMPLATES 128
#define MAX_ENTITIES 65536
#define MAX_EVENTS 16384
#define MAX_STACK 64

#define OP_PUSH_CONST 1
#define OP_PUSH_SELF_PREV 2
#define OP_PUSH_SELF_CURR 3
#define OP_PUSH_OTHER 4
#define OP_ADD 5
#define OP_SUB 6
#define OP_MUL 7
#define OP_DIV 8

typedef struct {
  int32_t slot_index;
  int32_t code_offset;
  int32_t code_len;
  int32_t ops_count;
} ParamStep;

typedef struct {
  int32_t target_slot;
  int32_t code_offset;
  int32_t code_len;
  int32_t ops_count;
  int32_t has_cutoff;
  int32_t cutoff_offset;
  int32_t cutoff_len;
  int64_t cutoff_threshold;
} FieldRule;

typedef struct {
  int32_t slot;
  int32_t code_offset;
  int32_t code_len;
} InitBinding;

typedef struct {
  int32_t template_idx;
  int32_t bindings_offset;
  int32_t bindings_count;
} SpawnPayload;

typedef struct {
  int32_t cond_offset;
  int32_t cond_len;
  int32_t ops_count;
  int32_t payloads_offset;
  int32_t payloads_count;
} SpawnRule;

typedef struct {
  int32_t req_slots_offset;
  int32_t req_slots_count;
  int32_t cond_offset;
  int32_t cond_len;
  int32_t ops_count;
  int32_t destroy_self;
  int32_t effects_offset;
  int32_t effects_count;
  int32_t spawns_offset;
  int32_t spawns_count;
} AbsorbRule;

typedef struct {
  int32_t cond_offset;
  int32_t cond_len;
  int32_t ops_count;
} DestroyRule;

typedef struct {
  int32_t r_offset;
  int32_t r_len;
  int32_t g_offset;
  int32_t g_len;
  int32_t b_offset;
  int32_t b_len;
} LensCode;

typedef struct {
  uint32_t owned_mask[4];
  int32_t init_offset;
  int32_t init_count;
  int32_t steps_offset;
  int32_t steps_count;
  int32_t fields_offset;
  int32_t fields_count;
  int32_t spawns_offset;
  int32_t spawns_count;
  int32_t absorbs_offset;
  int32_t absorbs_count;
  int32_t destroys_offset;
  int32_t destroys_count;
  int32_t pos_x_off;
  int32_t pos_x_len;
  int32_t pos_y_off;
  int32_t pos_y_len;
  int32_t pos_z_off;
  int32_t pos_z_len;
  int32_t lenses_offset;
  int32_t lenses_count;
} TemplateSpec;

typedef struct {
  int32_t uid;
  int32_t template_idx;
} EntityMeta;

typedef struct {
  int32_t type;
  int32_t primary_uid;
  int32_t secondary_uid;
  int32_t template_idx;
} RawEvent;

typedef struct {
  int32_t parent_uid;
  int32_t template_idx;
  int32_t init_offset;
  int32_t init_count;
} PendingSpawn;

static int64_t g_constants[4096];
static int32_t g_bytecode[65536];
static int32_t g_int_pool[16384];
static InitBinding g_bindings[4096];
static SpawnPayload g_payloads[2048];
static ParamStep g_steps[4096];
static FieldRule g_fields[2048];
static SpawnRule g_spawns[1024];
static AbsorbRule g_absorbs[1024];
static DestroyRule g_destroys[1024];
static LensCode g_lenses[2048];
static TemplateSpec g_templates[MAX_TEMPLATES];

static int32_t g_initial_template_ids[MAX_ENTITIES];
static int32_t g_initial_count = 0;
static int32_t g_total_slots = 0;
static int32_t g_storage_bits = 32;

static __int128 g_min_val = -2147483648LL;
static __int128 g_max_val = 2147483647LL;
static __int128 g_comp_min = (__int128)(-9223372036854775807LL) - 1;
static __int128 g_comp_max = 9223372036854775807LL;

static int64_t g_buf_a[MAX_SLOTS * MAX_ENTITIES];
static int64_t g_buf_b[MAX_SLOTS * MAX_ENTITIES];
static int64_t g_buf_c[MAX_SLOTS * MAX_ENTITIES];

static int64_t* g_curr = g_buf_a;
static int64_t* g_next = g_buf_b;
static int64_t* g_work = g_buf_c;

static EntityMeta g_entities[MAX_ENTITIES];
static int32_t g_entity_count = 0;
static int32_t g_next_uid = 1;
static uint32_t g_tick = 0;
static uint64_t g_last_tick_energy = 0;
static uint64_t g_total_energy = 0;

static uint8_t g_dead_flags[MAX_ENTITIES];
static int32_t g_dead_list[MAX_ENTITIES];
static PendingSpawn g_pending_spawns[MAX_ENTITIES];
static int32_t g_pending_init_slots[MAX_ENTITIES * 16];
static int64_t g_pending_init_vals[MAX_ENTITIES * 16];
static int32_t g_bucket_lists[MAX_SLOTS][MAX_ENTITIES];
static int32_t g_bucket_counts[MAX_SLOTS];

static RawEvent g_events[MAX_EVENTS];
static int32_t g_event_count = 0;
static int64_t g_render_out[MAX_ENTITIES * 4];

static inline int32_t has_slot(const TemplateSpec* tpl, int32_t slot) {
  return (tpl->owned_mask[slot >> 5] >> (slot & 31)) & 1;
}

static inline int32_t clamp_s16(int32_t v) {
  if (v > 32767) return 32767;
  if (v != -32768 && v - (-32768) < 0) return -32768;
  return v;
}

static inline int64_t clamp_s32(int64_t v) {
  if (v > 2147483647LL) return 2147483647LL;
  if (v + 2147483648LL < 0) return -2147483648LL;
  return v;
}

static inline int64_t clamp_storage(__int128 v) {
  if (v > g_max_val) return (int64_t)g_max_val;
  if (g_min_val > v) return (int64_t)g_min_val;
  return (int64_t)v;
}

static inline __int128 clamp_compute(__int128 v) {
  if (v > g_comp_max) return g_comp_max;
  if (g_comp_min > v) return g_comp_min;
  return v;
}

// Fast path 1: Axioma_16_32 (native i32 stack, i64 overflow guard)
static int64_t eval_bytecode_32(
    int32_t offset,
    int32_t len,
    const int64_t* curr_base,
    const int64_t* next_base,
    int32_t target_idx,
    int32_t source_idx
) {
  int32_t stack[MAX_STACK];
  int32_t sp = 0;
  const int32_t* code = g_bytecode + offset;

  for (int32_t pc = 0; pc != len; pc++) {
    int32_t op = code[pc];
    switch (op) {
      case OP_PUSH_CONST:
        stack[sp++] = (int32_t)clamp_s32(g_constants[code[++pc]]);
        break;
      case OP_PUSH_SELF_PREV:
        stack[sp++] = (int32_t)curr_base[code[++pc] * MAX_ENTITIES + target_idx];
        break;
      case OP_PUSH_SELF_CURR:
        stack[sp++] = (int32_t)next_base[code[++pc] * MAX_ENTITIES + target_idx];
        break;
      case OP_PUSH_OTHER:
        stack[sp++] = (int32_t)curr_base[code[++pc] * MAX_ENTITIES + source_idx];
        break;
      case OP_ADD: {
        int64_t b = stack[--sp];
        stack[sp - 1] = (int32_t)clamp_s32((int64_t)stack[sp - 1] + b);
        break;
      }
      case OP_SUB: {
        int64_t b = stack[--sp];
        stack[sp - 1] = (int32_t)clamp_s32((int64_t)stack[sp - 1] - b);
        break;
      }
      case OP_MUL: {
        int64_t b = stack[--sp];
        stack[sp - 1] = (int32_t)clamp_s32((int64_t)stack[sp - 1] * b);
        break;
      }
      case OP_DIV: {
        int32_t b = stack[--sp];
        if (b == 0) {
          stack[sp - 1] = 0;
        } else {
          int64_t res = (int64_t)stack[sp - 1] / (int64_t)b;
          stack[sp - 1] = (int32_t)clamp_s32(res);
        }
        break;
      }
    }
  }

  return sp > 0 ? (int64_t)stack[0] : 0;
}

// Fast path 2: Axioma_32_64 (native i64 stack with hardware overflow builtins)
static int64_t eval_bytecode_64(
    int32_t offset,
    int32_t len,
    const int64_t* curr_base,
    const int64_t* next_base,
    int32_t target_idx,
    int32_t source_idx
) {
  int64_t stack[MAX_STACK];
  int32_t sp = 0;
  const int32_t* code = g_bytecode + offset;
  const int64_t I64_MIN = (-9223372036854775807LL - 1);
  const int64_t I64_MAX = 9223372036854775807LL;

  for (int32_t pc = 0; pc != len; pc++) {
    int32_t op = code[pc];
    switch (op) {
      case OP_PUSH_CONST:
        stack[sp++] = g_constants[code[++pc]];
        break;
      case OP_PUSH_SELF_PREV:
        stack[sp++] = curr_base[code[++pc] * MAX_ENTITIES + target_idx];
        break;
      case OP_PUSH_SELF_CURR:
        stack[sp++] = next_base[code[++pc] * MAX_ENTITIES + target_idx];
        break;
      case OP_PUSH_OTHER:
        stack[sp++] = curr_base[code[++pc] * MAX_ENTITIES + source_idx];
        break;
      case OP_ADD: {
        int64_t b = stack[--sp];
        int64_t a = stack[sp - 1];
        int64_t res;
        if (__builtin_add_overflow(a, b, &res)) {
          res = (b > 0) ? I64_MAX : I64_MIN;
        }
        stack[sp - 1] = res;
        break;
      }
      case OP_SUB: {
        int64_t b = stack[--sp];
        int64_t a = stack[sp - 1];
        int64_t res;
        if (__builtin_sub_overflow(a, b, &res)) {
          res = (b > 0) ? I64_MIN : I64_MAX;
        }
        stack[sp - 1] = res;
        break;
      }
      case OP_MUL: {
        int64_t b = stack[--sp];
        int64_t a = stack[sp - 1];
        int64_t res;
        if (__builtin_mul_overflow(a, b, &res)) {
          int32_t neg = (a > 0) ^ (b > 0);
          res = neg ? I64_MIN : I64_MAX;
        }
        stack[sp - 1] = res;
        break;
      }
      case OP_DIV: {
        int64_t b = stack[--sp];
        int64_t a = stack[sp - 1];
        if (b == 0) {
          stack[sp - 1] = 0;
        } else if (a == I64_MIN && b == -1) {
          stack[sp - 1] = I64_MAX;
        } else {
          stack[sp - 1] = a / b;
        }
        break;
      }
    }
  }

  return sp > 0 ? stack[0] : 0;
}

// High-precision path 3: Axioma_64_128 (128-bit intermediate compute stack)
static int64_t eval_bytecode_128(
    int32_t offset,
    int32_t len,
    const int64_t* curr_base,
    const int64_t* next_base,
    int32_t target_idx,
    int32_t source_idx
) {
  __int128 stack[MAX_STACK];
  int32_t sp = 0;
  const int32_t* code = g_bytecode + offset;

  for (int32_t pc = 0; pc != len; pc++) {
    int32_t op = code[pc];
    switch (op) {
      case OP_PUSH_CONST:
        stack[sp++] = (__int128)g_constants[code[++pc]];
        break;
      case OP_PUSH_SELF_PREV:
        stack[sp++] = (__int128)curr_base[code[++pc] * MAX_ENTITIES + target_idx];
        break;
      case OP_PUSH_SELF_CURR:
        stack[sp++] = (__int128)next_base[code[++pc] * MAX_ENTITIES + target_idx];
        break;
      case OP_PUSH_OTHER:
        stack[sp++] = (__int128)curr_base[code[++pc] * MAX_ENTITIES + source_idx];
        break;
      case OP_ADD: {
        __int128 b = stack[--sp];
        stack[sp - 1] = clamp_compute(stack[sp - 1] + b);
        break;
      }
      case OP_SUB: {
        __int128 b = stack[--sp];
        stack[sp - 1] = clamp_compute(stack[sp - 1] - b);
        break;
      }
      case OP_MUL: {
        __int128 b = stack[--sp];
        stack[sp - 1] = clamp_compute(stack[sp - 1] * b);
        break;
      }
      case OP_DIV: {
        __int128 b = stack[--sp];
        stack[sp - 1] = (b == 0) ? 0 : clamp_compute(stack[sp - 1] / b);
        break;
      }
    }
  }

  return sp > 0 ? (int64_t)stack[0] : 0;
}

static inline int64_t eval_bytecode(
  int32_t offset,
  int32_t len,
  const int64_t* curr_base,
  const int64_t* next_base,
  int32_t target_idx,
  int32_t source_idx
) {
  if (g_storage_bits == 32) {
    return eval_bytecode_64(offset, len, curr_base, next_base, target_idx, source_idx);
  }
  if (g_storage_bits == 16) {
    return eval_bytecode_32(offset, len, curr_base, next_base, target_idx, source_idx);
  }
  return eval_bytecode_128(offset, len, curr_base, next_base, target_idx, source_idx);
}

static inline void push_event(int32_t type, int32_t p_uid, int32_t s_uid, int32_t tpl_idx) {
  if (g_event_count < MAX_EVENTS) {
    g_events[g_event_count++] = (RawEvent){ type, p_uid, s_uid, tpl_idx };
  }
}

static void sort_desc(int32_t* arr, int32_t count) {
  for (int32_t i = 1; i != count; i++) {
    int32_t key = arr[i];
    int32_t j = i - 1;
    while (j >= 0 && key > arr[j]) {
      arr[j + 1] = arr[j];
      j--;
    }
    arr[j + 1] = key;
  }
}

void reset_world(void) {
  g_tick = 0;
  g_last_tick_energy = 0;
  g_total_energy = 0;
  g_event_count = 0;
  g_curr = g_buf_a;
  g_next = g_buf_b;
  g_work = g_buf_c;
  g_entity_count = g_initial_count;
  g_next_uid = 1;

  for (int32_t s = 0; s != g_total_slots; s++) {
    int64_t* col = g_curr + s * MAX_ENTITIES;
    for (int32_t i = 0; i != g_initial_count; i++) {
      col[i] = 0;
    }
  }

  for (int32_t i = 0; i != g_initial_count; i++) {
    int32_t tpl_idx = g_initial_template_ids[i];
    g_entities[i] = (EntityMeta){ g_next_uid++, tpl_idx };
    const TemplateSpec* tpl = &g_templates[tpl_idx];

    for (int32_t b = 0; b != tpl->init_count; b++) {
      InitBinding ib = g_bindings[tpl->init_offset + b];
      g_curr[ib.slot * MAX_ENTITIES + i] = clamp_storage((__int128)g_constants[ib.code_offset]);
    }
  }
}

void configure_profile(int32_t storage_bits, int32_t total_slots, int32_t initial_count) {
  g_storage_bits = storage_bits;
  g_total_slots = total_slots;
  g_initial_count = initial_count;

  if (storage_bits == 16) {
    g_min_val = -32768;
    g_max_val = 32767;
    g_comp_min = -2147483648LL;
    g_comp_max = 2147483647LL;
  } else if (storage_bits == 32) {
    g_min_val = -2147483648LL;
    g_max_val = 2147483647LL;
    g_comp_min = (__int128)(-9223372036854775807LL) - 1;
    g_comp_max = 9223372036854775807LL;
  } else {
    g_min_val = (__int128)(-9223372036854775807LL) - 1;
    g_max_val = 9223372036854775807LL;
    __int128 one = 1;
    g_comp_max = (one << 126) - 1;
    g_comp_min = -g_comp_max - 1;
  }

  reset_world();
}

static uint64_t process_lifecycle(void) {
  int32_t n = g_entity_count;
  if (n == 0) return 0;

  uint64_t energy = 0;
  int32_t dead_count = 0;
  int32_t pending_count = 0;
  int32_t pending_cursor = 0;
  int32_t has_any_absorbs = 0;

  for (int32_t i = 0; i != n; i++) {
    g_dead_flags[i] = 0;
    if (g_templates[g_entities[i].template_idx].absorbs_count > 0) {
      has_any_absorbs = 1;
    }
  }

  // 4a. Pairwise absorptions
  if (has_any_absorbs) {
    for (int32_t s = 0; s != g_total_slots; s++) {
      const int64_t* src = g_curr + s * MAX_ENTITIES;
      int64_t* dst = g_work + s * MAX_ENTITIES;
      for (int32_t i = 0; i != n; i++) dst[i] = src[i];
      g_bucket_counts[s] = -1;
    }

    for (int32_t self_idx = 0; self_idx != n; self_idx++) {
      if (g_dead_flags[self_idx]) continue;
      int32_t self_tpl_idx = g_entities[self_idx].template_idx;
      const TemplateSpec* self_tpl = &g_templates[self_tpl_idx];
      if (self_tpl->absorbs_count == 0) continue;

      for (int32_t r = 0; r != self_tpl->absorbs_count; r++) {
        if (g_dead_flags[self_idx]) break;
        const AbsorbRule* rule = &g_absorbs[self_tpl->absorbs_offset + r];

        int32_t best_slot = -1;
        int32_t best_len = n + 1;

        for (int32_t rs = 0; rs != rule->req_slots_count; rs++) {
          int32_t slot = g_int_pool[rule->req_slots_offset + rs];
          if (g_bucket_counts[slot] == -1) {
            int32_t cnt = 0;
            for (int32_t idx = 0; idx != n; idx++) {
              if (has_slot(&g_templates[g_entities[idx].template_idx], slot)) {
                g_bucket_lists[slot][cnt++] = idx;
              }
            }
            g_bucket_counts[slot] = cnt;
          }
          if (best_len > g_bucket_counts[slot]) {
            best_len = g_bucket_counts[slot];
            best_slot = slot;
          }
        }

        int32_t cand_count = (best_slot >= 0) ? best_len : n;
        for (int32_t c = 0; c != cand_count; c++) {
          int32_t target_idx = (best_slot >= 0) ? g_bucket_lists[best_slot][c] : c;
          if (self_idx == target_idx || g_dead_flags[target_idx]) continue;

          const TemplateSpec* target_tpl = &g_templates[g_entities[target_idx].template_idx];
          if (rule->req_slots_count > 1) {
            int32_t ok = 1;
            for (int32_t rs = 0; rs != rule->req_slots_count; rs++) {
              if (!has_slot(target_tpl, g_int_pool[rule->req_slots_offset + rs])) {
                ok = 0;
                break;
              }
            }
            if (!ok) continue;
          }

          int64_t trig = eval_bytecode(
              rule->cond_offset, rule->cond_len, g_curr, g_next, target_idx, self_idx);
          energy += (uint64_t)(rule->ops_count + 1);

          if (trig > 0) {
            g_dead_flags[target_idx] = 1;
            g_dead_list[dead_count++] = target_idx;
            push_event(2, g_entities[self_idx].uid, g_entities[target_idx].uid, -1);
            push_event(3, g_entities[target_idx].uid, 0, -1);

            if (!rule->destroy_self && rule->effects_count > 0) {
              int32_t tmp_slots[64];
              int64_t tmp_vals[64];
              int32_t upd_cnt = 0;

              for (int32_t ef = 0; ef != rule->effects_count; ef++) {
                InitBinding ib = g_bindings[rule->effects_offset + ef];
                if (has_slot(self_tpl, ib.slot)) {
                  int64_t val = eval_bytecode(
                      ib.code_offset, ib.code_len, g_work, g_next, target_idx, self_idx);
                  tmp_slots[upd_cnt] = ib.slot;
                  tmp_vals[upd_cnt] = clamp_storage((__int128)val);
                  upd_cnt++;
                }
              }
              for (int32_t u = 0; u != upd_cnt; u++) {
                g_work[tmp_slots[u] * MAX_ENTITIES + self_idx] = tmp_vals[u];
              }
            }

            for (int32_t sp = 0; sp != rule->spawns_count; sp++) {
              if (pending_count >= MAX_ENTITIES) break;
              SpawnPayload pl = g_payloads[rule->spawns_offset + sp];
              int32_t start_v = pending_cursor;
              for (int32_t b = 0; b != pl.bindings_count; b++) {
                InitBinding ib = g_bindings[pl.bindings_offset + b];
                int64_t v = eval_bytecode(
                    ib.code_offset, ib.code_len, g_curr, g_next, target_idx, self_idx);
                g_pending_init_slots[pending_cursor] = ib.slot;
                g_pending_init_vals[pending_cursor] = clamp_storage((__int128)v);
                pending_cursor++;
              }
              g_pending_spawns[pending_count++] = (PendingSpawn){
                g_entities[self_idx].uid, pl.template_idx, start_v, pl.bindings_count
              };
              energy += 5;
            }

            if (rule->destroy_self) {
              g_dead_flags[self_idx] = 1;
              g_dead_list[dead_count++] = self_idx;
              push_event(3, g_entities[self_idx].uid, 0, -1);
              break;
            }
          }
        }
      }
    }

    int64_t* tmp = g_curr;
    g_curr = g_work;
    g_work = tmp;
  }

  // 4b. Single-entity spawns
  for (int32_t i = 0; i != n; i++) {
    if (g_dead_flags[i]) continue;
    const TemplateSpec* tpl = &g_templates[g_entities[i].template_idx];
    for (int32_t r = 0; r != tpl->spawns_count; r++) {
      const SpawnRule* rule = &g_spawns[tpl->spawns_offset + r];
      int64_t trig = eval_bytecode(rule->cond_offset, rule->cond_len, g_curr, g_next, i, -1);
      energy += (uint64_t)(rule->ops_count + 1);
      if (trig > 0) {
        for (int32_t p = 0; p != rule->payloads_count; p++) {
          if (pending_count >= MAX_ENTITIES) break;
          SpawnPayload pl = g_payloads[rule->payloads_offset + p];
          int32_t start_v = pending_cursor;
          for (int32_t b = 0; b != pl.bindings_count; b++) {
            InitBinding ib = g_bindings[pl.bindings_offset + b];
            int64_t v = eval_bytecode(ib.code_offset, ib.code_len, g_curr, g_next, i, -1);
            g_pending_init_slots[pending_cursor] = ib.slot;
            g_pending_init_vals[pending_cursor] = clamp_storage((__int128)v);
            pending_cursor++;
          }
          g_pending_spawns[pending_count++] = (PendingSpawn){
            g_entities[i].uid, pl.template_idx, start_v, pl.bindings_count
          };
          energy += 5;
        }
      }
    }
  }

  // 4c. Single-entity self-destruction
  for (int32_t i = 0; i != n; i++) {
    if (g_dead_flags[i]) continue;
    const TemplateSpec* tpl = &g_templates[g_entities[i].template_idx];
    for (int32_t r = 0; r != tpl->destroys_count; r++) {
      const DestroyRule* rule = &g_destroys[tpl->destroys_offset + r];
      int64_t trig = eval_bytecode(rule->cond_offset, rule->cond_len, g_curr, g_next, i, -1);
      energy += (uint64_t)(rule->ops_count + 1);
      if (trig > 0) {
        g_dead_flags[i] = 1;
        g_dead_list[dead_count++] = i;
        push_event(3, g_entities[i].uid, 0, -1);
        break;
      }
    }
  }

  // 5a. Reverse Swap & Pop
  if (dead_count > 0) {
    sort_desc(g_dead_list, dead_count);
    for (int32_t d = 0; d != dead_count; d++) {
      int32_t dead_idx = g_dead_list[d];
      int32_t last_idx = --g_entity_count;
      if (dead_idx != last_idx) {
        g_entities[dead_idx] = g_entities[last_idx];
        for (int32_t s = 0; s != g_total_slots; s++) {
          g_curr[s * MAX_ENTITIES + dead_idx] = g_curr[s * MAX_ENTITIES + last_idx];
        }
      }
    }
  }

  // 5b. Append newly spawned entities
  for (int32_t sp = 0; sp != pending_count; sp++) {
    if (g_entity_count >= MAX_ENTITIES) break;
    PendingSpawn ps = g_pending_spawns[sp];
    int32_t new_idx = g_entity_count++;
    int32_t new_uid = g_next_uid++;
    g_entities[new_idx] = (EntityMeta){ new_uid, ps.template_idx };

    for (int32_t s = 0; s != g_total_slots; s++) {
      g_curr[s * MAX_ENTITIES + new_idx] = 0;
    }

    const TemplateSpec* tpl = &g_templates[ps.template_idx];
    for (int32_t b = 0; b != tpl->init_count; b++) {
      InitBinding ib = g_bindings[tpl->init_offset + b];
      g_curr[ib.slot * MAX_ENTITIES + new_idx] = clamp_storage((__int128)g_constants[ib.code_offset]);
    }

    for (int32_t b = 0; b != ps.init_count; b++) {
      int32_t slot = g_pending_init_slots[ps.init_offset + b];
      g_curr[slot * MAX_ENTITIES + new_idx] = g_pending_init_vals[ps.init_offset + b];
    }

    push_event(1, ps.parent_uid, new_uid, ps.template_idx);
  }

  return energy;
}

void step_tick(void) {
  int32_t n = g_entity_count;
  uint64_t tick_energy = 0;
  g_event_count = 0;

  // 1. Internal parameter evolution
  for (int32_t i = 0; i < n; i++) {
    const TemplateSpec* tpl = &g_templates[g_entities[i].template_idx];
    for (int32_t s = 0; s < tpl->steps_count; s++) {
      ParamStep st = g_steps[tpl->steps_offset + s];
      int64_t val = eval_bytecode(st.code_offset, st.code_len, g_curr, g_next, i, -1);
      g_next[st.slot_index * MAX_ENTITIES + i] = clamp_storage((__int128)val);
      tick_energy += (uint64_t)(st.ops_count + 1);
    }
  }

  // 2. External field inflow
  for (int32_t src = 0; src < n; src++) {
    const TemplateSpec* src_tpl = &g_templates[g_entities[src].template_idx];
    if (src_tpl->fields_count == 0) continue;

    for (int32_t f = 0; f < src_tpl->fields_count; f++) {
      FieldRule fld = g_fields[src_tpl->fields_offset + f];
      int64_t* target_col = g_next + fld.target_slot * MAX_ENTITIES;

      for (int32_t dst = 0; dst < n; dst++) {
        if (src == dst) continue;
        if (!has_slot(&g_templates[g_entities[dst].template_idx], fld.target_slot)) continue;

        if (fld.has_cutoff) {
          int64_t metric = eval_bytecode(
              fld.cutoff_offset, fld.cutoff_len, g_curr, g_next, dst, src);
          if (metric > fld.cutoff_threshold) continue;
        }

        int64_t delta = eval_bytecode(fld.code_offset, fld.code_len, g_curr, g_next, dst, src);
        target_col[dst] = clamp_storage((__int128)target_col[dst] + (__int128)delta);
        tick_energy += (uint64_t)(fld.ops_count + 2);
      }
    }
  }

  // 3. Swap double buffers
  int64_t* tmp = g_curr;
  g_curr = g_next;
  g_next = tmp;
  g_tick++;

  // 4. Lifecycle
  tick_energy += process_lifecycle();

  g_last_tick_energy = tick_energy;
  g_total_energy += tick_energy;
}

static inline uint32_t clamp_byte(int64_t v) {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return (uint32_t)v;
}

void project_render(int32_t active_lens_idx) {
  int32_t n = g_entity_count;
  for (int32_t i = 0; i < n; i++) {
    const TemplateSpec* tpl = &g_templates[g_entities[i].template_idx];
    int64_t x = eval_bytecode(tpl->pos_x_off, tpl->pos_x_len, g_curr, g_next, i, -1);
    int64_t y = eval_bytecode(tpl->pos_y_off, tpl->pos_y_len, g_curr, g_next, i, -1);
    int64_t z = eval_bytecode(tpl->pos_z_off, tpl->pos_z_len, g_curr, g_next, i, -1);

    int32_t l_idx = (active_lens_idx >= 0 && active_lens_idx < tpl->lenses_count)
        ? active_lens_idx
        : 0;
    LensCode lc = g_lenses[tpl->lenses_offset + l_idx];
    uint32_t r = clamp_byte(eval_bytecode(lc.r_offset, lc.r_len, g_curr, g_next, i, -1));
    uint32_t g = clamp_byte(eval_bytecode(lc.g_offset, lc.g_len, g_curr, g_next, i, -1));
    uint32_t b = clamp_byte(eval_bytecode(lc.b_offset, lc.b_len, g_curr, g_next, i, -1));

    int32_t out_base = i * 4;
    g_render_out[out_base + 0] = x;
    g_render_out[out_base + 1] = y;
    g_render_out[out_base + 2] = z;
    g_render_out[out_base + 3] = (int64_t)((r << 16) | (g << 8) | b);
  }
}

uintptr_t ptr_constants(void) { return (uintptr_t)g_constants; }
uintptr_t ptr_bytecode(void) { return (uintptr_t)g_bytecode; }
uintptr_t ptr_int_pool(void) { return (uintptr_t)g_int_pool; }
uintptr_t ptr_bindings(void) { return (uintptr_t)g_bindings; }
uintptr_t ptr_payloads(void) { return (uintptr_t)g_payloads; }
uintptr_t ptr_steps(void) { return (uintptr_t)g_steps; }
uintptr_t ptr_fields(void) { return (uintptr_t)g_fields; }
uintptr_t ptr_spawns(void) { return (uintptr_t)g_spawns; }
uintptr_t ptr_absorbs(void) { return (uintptr_t)g_absorbs; }
uintptr_t ptr_destroys(void) { return (uintptr_t)g_destroys; }
uintptr_t ptr_lenses(void) { return (uintptr_t)g_lenses; }
uintptr_t ptr_templates(void) { return (uintptr_t)g_templates; }
uintptr_t ptr_initial_ids(void) { return (uintptr_t)g_initial_template_ids; }
uintptr_t ptr_curr_buf(void) { return (uintptr_t)g_curr; }
uintptr_t ptr_entities(void) { return (uintptr_t)g_entities; }
uintptr_t ptr_events(void) { return (uintptr_t)g_events; }
uintptr_t ptr_render_out(void) { return (uintptr_t)g_render_out; }

int32_t get_max_entities(void) { return MAX_ENTITIES; }
int32_t get_entity_count(void) { return g_entity_count; }
int32_t get_event_count(void) { return g_event_count; }
uint32_t get_tick(void) { return g_tick; }
uint64_t get_last_tick_energy(void) { return g_last_tick_energy; }
uint64_t get_total_energy(void) { return g_total_energy; }
