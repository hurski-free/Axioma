// Requires macros before #include:
//   KERNEL_BITS -> 16 | 32 | 64 | 128
//   FN(name)    -> e.g. name##_32
//   STORE_T     -> int16_t | int32_t | int64_t | __int128
//   COMP_T      -> int32_t | int64_t | __int128 | i256_t
//   EVAL_RET_T  -> int32_t | int64_t | __int128
//   TO_COMP(x)  -> cast/convert to COMP_T

static inline STORE_T FN(clamp_store)(COMP_T v) {
#if KERNEL_BITS == 128
  return i256_clamp_to_i128(&v);
#else
  if (v > (COMP_T)STORE_MAX) return (STORE_T)STORE_MAX;
  if ((COMP_T)STORE_MIN > v) return (STORE_T)STORE_MIN;
  return (STORE_T)v;
#endif
}

static inline COMP_T FN(sat_add)(COMP_T a, COMP_T b) {
#if KERNEL_BITS == 128
  i256_add_assign(&a, &b);
  return a;
#elif KERNEL_BITS == 16
  int64_t r = (int64_t)a + (int64_t)b;
  if (r > (int64_t)COMP_MAX) return COMP_MAX;
  if ((int64_t)COMP_MIN > r) return COMP_MIN;
  return (COMP_T)r;
#elif KERNEL_BITS == 32
  int64_t r;
  if (__builtin_add_overflow(a, b, &r)) {
    return (b > 0) ? COMP_MAX : COMP_MIN;
  }
  return r;
#else
  __int128 r;
  if (__builtin_add_overflow(a, b, &r)) {
    return (b > 0) ? COMP_MAX : COMP_MIN;
  }
  return r;
#endif
}

static inline COMP_T FN(sat_sub)(COMP_T a, COMP_T b) {
#if KERNEL_BITS == 128
  i256_sub_assign(&a, &b);
  return a;
#elif KERNEL_BITS == 16
  int64_t r = (int64_t)a - (int64_t)b;
  if (r > (int64_t)COMP_MAX) return COMP_MAX;
  if ((int64_t)COMP_MIN > r) return COMP_MIN;
  return (COMP_T)r;
#elif KERNEL_BITS == 32
  int64_t r;
  if (__builtin_sub_overflow(a, b, &r)) {
    return (b > 0) ? COMP_MIN : COMP_MAX;
  }
  return r;
#else
  __int128 r;
  if (__builtin_sub_overflow(a, b, &r)) {
    return (b > 0) ? COMP_MIN : COMP_MAX;
  }
  return r;
#endif
}

static inline COMP_T FN(sat_mul)(COMP_T a, COMP_T b) {
#if KERNEL_BITS == 128
  i256_mul_assign(&a, &b);
  return a;
#elif KERNEL_BITS == 16
  int64_t r = (int64_t)a * (int64_t)b;
  if (r > (int64_t)COMP_MAX) return COMP_MAX;
  if ((int64_t)COMP_MIN > r) return COMP_MIN;
  return (COMP_T)r;
#elif KERNEL_BITS == 32
  int64_t r;
  if (__builtin_mul_overflow(a, b, &r)) {
    int32_t neg = (a > 0) ^ (b > 0);
    return neg ? COMP_MIN : COMP_MAX;
  }
  return r;
#else
  __int128 r;
  if (__builtin_mul_overflow(a, b, &r)) {
    int32_t neg = (a > 0) ^ (b > 0);
    return neg ? COMP_MIN : COMP_MAX;
  }
  return r;
#endif
}

static inline COMP_T FN(sat_div)(COMP_T a, COMP_T b) {
#if KERNEL_BITS == 128
  i256_div_assign(&a, &b);
  return a;
#else
  if (b == 0) return 0;
  if (a == COMP_MIN && b == -1) return COMP_MAX;
  return a / b;
#endif
}

static EVAL_RET_T FN(eval)(
    int32_t offset,
    int32_t len,
    const STORE_T* curr_base,
    const STORE_T* next_base,
    int32_t target_idx,
    int32_t source_idx
) {
  COMP_T stack[MAX_STACK];
  int32_t sp = 0;
  const int32_t* code = g_bytecode + offset;

  for (int32_t pc = 0; pc != len; pc++) {
    int32_t op = code[pc];
    switch (op) {
      case OP_PUSH_CONST:
#if KERNEL_BITS == 128
        i256_from_i128(&stack[sp++], g_constants[code[++pc]]);
#else
        stack[sp++] = TO_COMP(g_constants[code[++pc]]);
#endif
        break;
      case OP_PUSH_SELF_PREV:
#if KERNEL_BITS == 128
        i256_from_i128(&stack[sp++], curr_base[code[++pc] * MAX_ENTITIES + target_idx]);
#else
        stack[sp++] = TO_COMP(curr_base[code[++pc] * MAX_ENTITIES + target_idx]);
#endif
        break;
      case OP_PUSH_SELF_CURR:
#if KERNEL_BITS == 128
        i256_from_i128(&stack[sp++], next_base[code[++pc] * MAX_ENTITIES + target_idx]);
#else
        stack[sp++] = TO_COMP(next_base[code[++pc] * MAX_ENTITIES + target_idx]);
#endif
        break;
      case OP_PUSH_OTHER:
#if KERNEL_BITS == 128
        i256_from_i128(&stack[sp++], curr_base[code[++pc] * MAX_ENTITIES + source_idx]);
#else
        stack[sp++] = TO_COMP(curr_base[code[++pc] * MAX_ENTITIES + source_idx]);
#endif
        break;
      case OP_ADD: {
        int32_t top = --sp;
#if KERNEL_BITS == 128
        i256_add_assign(&stack[top - 1], &stack[top]);
#else
        stack[top - 1] = FN(sat_add)(stack[top - 1], stack[top]);
#endif
        break;
      }
      case OP_SUB: {
        int32_t top = --sp;
#if KERNEL_BITS == 128
        i256_sub_assign(&stack[top - 1], &stack[top]);
#else
        stack[top - 1] = FN(sat_sub)(stack[top - 1], stack[top]);
#endif
        break;
      }
      case OP_MUL: {
        int32_t top = --sp;
#if KERNEL_BITS == 128
        i256_mul_assign(&stack[top - 1], &stack[top]);
#else
        stack[top - 1] = FN(sat_mul)(stack[top - 1], stack[top]);
#endif
        break;
      }
      case OP_DIV: {
        int32_t top = --sp;
#if KERNEL_BITS == 128
        i256_div_assign(&stack[top - 1], &stack[top]);
#else
        stack[top - 1] = FN(sat_div)(stack[top - 1], stack[top]);
#endif
        break;
      }
    }
  }

#if KERNEL_BITS == 128
  return sp > 0 ? i256_clamp_to_i128(&stack[0]) : 0;
#else
  return sp > 0 ? stack[0] : 0;
#endif
}


static void FN(reset_world)(void) {
  STORE_T* curr = (STORE_T*)g_buf_a;
  STORE_T* next = (STORE_T*)g_buf_b;

  g_tick = 0;
  g_last_tick_energy = 0;
  g_total_energy = 0;
  g_event_count = 0;
  g_curr_raw = (void*)curr;
  g_next_raw = (void*)next;
  g_work_raw = (void*)g_buf_c;
  g_entity_count = g_initial_count;
  g_next_uid = 1;

  for (int32_t s = 0; s != g_total_slots; s++) {
    STORE_T* col = curr + s * MAX_ENTITIES;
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
      curr[ib.slot * MAX_ENTITIES + i] = FN(clamp_store)(TO_COMP(g_constants[ib.code_offset]));
    }
  }
}

static uint64_t FN(process_lifecycle)(void) {
  int32_t n = g_entity_count;
  if (n == 0) return 0;

  STORE_T* curr = (STORE_T*)g_curr_raw;
  STORE_T* next = (STORE_T*)g_next_raw;
  STORE_T* work = (STORE_T*)g_work_raw;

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
      const STORE_T* src = curr + s * MAX_ENTITIES;
      STORE_T* dst = work + s * MAX_ENTITIES;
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

          EVAL_RET_T trig = FN(eval)(
              rule->cond_offset, rule->cond_len, curr, next, target_idx, self_idx);
          energy += (uint64_t)(rule->ops_count + 1);

          if (trig > 0) {
            g_dead_flags[target_idx] = 1;
            g_dead_list[dead_count++] = target_idx;
            push_event(2, g_entities[self_idx].uid, g_entities[target_idx].uid, -1);
            push_event(3, g_entities[target_idx].uid, 0, -1);

            if (!rule->destroy_self && rule->effects_count > 0) {
              int32_t tmp_slots[64];
              STORE_T tmp_vals[64];
              int32_t upd_cnt = 0;

              for (int32_t ef = 0; ef != rule->effects_count; ef++) {
                InitBinding ib = g_bindings[rule->effects_offset + ef];
                if (has_slot(self_tpl, ib.slot)) {
                  EVAL_RET_T val = FN(eval)(
                      ib.code_offset, ib.code_len, work, next, target_idx, self_idx);
                  tmp_slots[upd_cnt] = ib.slot;
                  tmp_vals[upd_cnt] = FN(clamp_store)(TO_COMP(val));
                  upd_cnt++;
                }
              }
              for (int32_t u = 0; u != upd_cnt; u++) {
                work[tmp_slots[u] * MAX_ENTITIES + self_idx] = tmp_vals[u];
              }
            }

            for (int32_t sp = 0; sp != rule->spawns_count; sp++) {
              if (pending_count >= MAX_ENTITIES) break;
              SpawnPayload pl = g_payloads[rule->spawns_offset + sp];
              int32_t start_v = pending_cursor;
              for (int32_t b = 0; b != pl.bindings_count; b++) {
                InitBinding ib = g_bindings[pl.bindings_offset + b];
                EVAL_RET_T v = FN(eval)(
                    ib.code_offset, ib.code_len, curr, next, target_idx, self_idx);
                g_pending_init_slots[pending_cursor] = ib.slot;
                ((STORE_T*)g_pending_init_vals)[pending_cursor] = FN(clamp_store)(TO_COMP(v));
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

    STORE_T* tmp = curr;
    curr = work;
    work = tmp;
    g_curr_raw = (void*)curr;
    g_work_raw = (void*)work;
  }

  // 4b. Single-entity spawns
  for (int32_t i = 0; i != n; i++) {
    if (g_dead_flags[i]) continue;
    const TemplateSpec* tpl = &g_templates[g_entities[i].template_idx];
    for (int32_t r = 0; r != tpl->spawns_count; r++) {
      const SpawnRule* rule = &g_spawns[tpl->spawns_offset + r];
      EVAL_RET_T trig = FN(eval)(rule->cond_offset, rule->cond_len, curr, next, i, -1);
      energy += (uint64_t)(rule->ops_count + 1);
      if (trig > 0) {
        for (int32_t p = 0; p != rule->payloads_count; p++) {
          if (pending_count >= MAX_ENTITIES) break;
          SpawnPayload pl = g_payloads[rule->payloads_offset + p];
          int32_t start_v = pending_cursor;
          for (int32_t b = 0; b != pl.bindings_count; b++) {
            InitBinding ib = g_bindings[pl.bindings_offset + b];
            EVAL_RET_T v = FN(eval)(ib.code_offset, ib.code_len, curr, next, i, -1);
            g_pending_init_slots[pending_cursor] = ib.slot;
            ((STORE_T*)g_pending_init_vals)[pending_cursor] = FN(clamp_store)(TO_COMP(v));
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
      EVAL_RET_T trig = FN(eval)(rule->cond_offset, rule->cond_len, curr, next, i, -1);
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
          curr[s * MAX_ENTITIES + dead_idx] = curr[s * MAX_ENTITIES + last_idx];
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
      curr[s * MAX_ENTITIES + new_idx] = 0;
    }

    const TemplateSpec* tpl = &g_templates[ps.template_idx];
    for (int32_t b = 0; b != tpl->init_count; b++) {
      InitBinding ib = g_bindings[tpl->init_offset + b];
      curr[ib.slot * MAX_ENTITIES + new_idx] = FN(clamp_store)(TO_COMP(g_constants[ib.code_offset]));
    }

    for (int32_t b = 0; b != ps.init_count; b++) {
      int32_t slot = g_pending_init_slots[ps.init_offset + b];
      curr[slot * MAX_ENTITIES + new_idx] = ((STORE_T*)g_pending_init_vals)[ps.init_offset + b];
    }

    push_event(1, ps.parent_uid, new_uid, ps.template_idx);
  }

  return energy;
}

static void FN(step_tick)(void) {
  int32_t n = g_entity_count;
  uint64_t tick_energy = 0;
  g_event_count = 0;

  STORE_T* curr = (STORE_T*)g_curr_raw;
  STORE_T* next = (STORE_T*)g_next_raw;

  // 1. Internal parameter evolution
  for (int32_t i = 0; i != n; i++) {
    const TemplateSpec* tpl = &g_templates[g_entities[i].template_idx];
    for (int32_t s = 0; s != tpl->steps_count; s++) {
      ParamStep st = g_steps[tpl->steps_offset + s];
      EVAL_RET_T val = FN(eval)(st.code_offset, st.code_len, curr, next, i, -1);
      next[st.slot_index * MAX_ENTITIES + i] = FN(clamp_store)(TO_COMP(val));
      tick_energy += (uint64_t)(st.ops_count + 1);
    }
  }

  // 2. External field inflow
  for (int32_t src = 0; src != n; src++) {
    const TemplateSpec* src_tpl = &g_templates[g_entities[src].template_idx];
    if (src_tpl->fields_count == 0) continue;

    for (int32_t f = 0; f != src_tpl->fields_count; f++) {
      FieldRule fld = g_fields[src_tpl->fields_offset + f];
      STORE_T* target_col = next + fld.target_slot * MAX_ENTITIES;

      for (int32_t dst = 0; dst != n; dst++) {
        if (src == dst) continue;
        if (!has_slot(&g_templates[g_entities[dst].template_idx], fld.target_slot)) continue;

        if (fld.has_cutoff) {
          EVAL_RET_T metric = FN(eval)(
              fld.cutoff_offset, fld.cutoff_len, curr, next, dst, src);
          if (metric > (EVAL_RET_T)fld.cutoff_threshold) continue;
        }

        EVAL_RET_T delta = FN(eval)(fld.code_offset, fld.code_len, curr, next, dst, src);
        COMP_T sum = FN(sat_add)(TO_COMP(target_col[dst]), TO_COMP(delta));
        target_col[dst] = FN(clamp_store)(sum);
        tick_energy += (uint64_t)(fld.ops_count + 2);
      }
    }
  }

  // 3. Swap double buffers
  void* tmp = g_curr_raw;
  g_curr_raw = g_next_raw;
  g_next_raw = tmp;
  g_tick++;

  // 4. Lifecycle
  tick_energy += FN(process_lifecycle)();

  g_last_tick_energy = tick_energy;
  g_total_energy += tick_energy;
}

static void FN(project_render)(int32_t active_lens_idx) {
  int32_t n = g_entity_count;
  const STORE_T* curr = (const STORE_T*)g_curr_raw;
  const STORE_T* next = (const STORE_T*)g_next_raw;

  for (int32_t i = 0; i != n; i++) {
    const TemplateSpec* tpl = &g_templates[g_entities[i].template_idx];
    __int128 x = (__int128)FN(eval)(tpl->pos_x_off, tpl->pos_x_len, curr, next, i, -1);
    __int128 y = (__int128)FN(eval)(tpl->pos_y_off, tpl->pos_y_len, curr, next, i, -1);
    __int128 z = (__int128)FN(eval)(tpl->pos_z_off, tpl->pos_z_len, curr, next, i, -1);

    int32_t l_idx = (active_lens_idx >= 0 && tpl->lenses_count > active_lens_idx)
        ? active_lens_idx
        : 0;
    LensCode lc = g_lenses[tpl->lenses_offset + l_idx];
    uint32_t r = clamp_byte((int64_t)FN(eval)(lc.r_offset, lc.r_len, curr, next, i, -1));
    uint32_t g = clamp_byte((int64_t)FN(eval)(lc.g_offset, lc.g_len, curr, next, i, -1));
    uint32_t b = clamp_byte((int64_t)FN(eval)(lc.b_offset, lc.b_len, curr, next, i, -1));

    int32_t out_base = i * 4;
    g_render_out[out_base + 0] = x;
    g_render_out[out_base + 1] = y;
    g_render_out[out_base + 2] = z;
    g_render_out[out_base + 3] = (__int128)((r << 16) | (g << 8) | b);
  }
}
