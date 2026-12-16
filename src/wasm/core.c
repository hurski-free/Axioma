#include "vm_types.h"
#include "int256.h"

static __int128 g_constants[4096];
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

// Raw byte-aligned buffers reinterpreted as int16_t*, int32_t*, int64_t*, int128_t* per profile
static int64_t g_buf_a[MAX_SLOTS * MAX_ENTITIES * 2];
static int64_t g_buf_b[MAX_SLOTS * MAX_ENTITIES * 2];
static int64_t g_buf_c[MAX_SLOTS * MAX_ENTITIES * 2];

static void* g_curr_raw = (void*)g_buf_a;
static void* g_next_raw = (void*)g_buf_b;
static void* g_work_raw = (void*)g_buf_c;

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
static int64_t g_pending_init_vals[MAX_ENTITIES * 32];
static int32_t g_bucket_lists[MAX_SLOTS][MAX_ENTITIES];
static int32_t g_bucket_counts[MAX_SLOTS];

static RawEvent g_events[MAX_EVENTS];
static int32_t g_event_count = 0;
static __int128 g_render_out[MAX_ENTITIES * 4];

static inline int32_t has_slot(const TemplateSpec* tpl, int32_t slot) {
  return (tpl->owned_mask[slot >> 5] >> (slot & 31)) & 1;
}

static inline uint32_t clamp_byte(int64_t v) {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return (uint32_t)v;
}

static inline void push_event(int32_t type, int32_t p_uid, int32_t s_uid, int32_t tpl_idx) {
  if (g_event_count != MAX_EVENTS) {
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

// 1. Instantiate Axioma_16_32 (int16_t storage, int32_t compute)
#define KERNEL_BITS 16
#define FN(name) name##_16
#define STORE_T int16_t
#define COMP_T int32_t
#define EVAL_RET_T int32_t
#define TO_COMP(x) ((int32_t)(x))
#define STORE_MIN (-32768)
#define STORE_MAX 32767
#define COMP_MIN (-2147483647 - 1)
#define COMP_MAX 2147483647
#include "vm_kernel.inc"
#undef KERNEL_BITS
#undef FN
#undef STORE_T
#undef COMP_T
#undef EVAL_RET_T
#undef TO_COMP
#undef STORE_MIN
#undef STORE_MAX
#undef COMP_MIN
#undef COMP_MAX

// 2. Instantiate Axioma_32_64 (int32_t storage, int64_t compute)
#define KERNEL_BITS 32
#define FN(name) name##_32
#define STORE_T int32_t
#define COMP_T int64_t
#define EVAL_RET_T int64_t
#define TO_COMP(x) ((int64_t)(x))
#define STORE_MIN (-2147483647 - 1)
#define STORE_MAX 2147483647
#define COMP_MIN (-9223372036854775807LL - 1)
#define COMP_MAX 9223372036854775807LL
#include "vm_kernel.inc"
#undef KERNEL_BITS
#undef FN
#undef STORE_T
#undef COMP_T
#undef EVAL_RET_T
#undef TO_COMP
#undef STORE_MIN
#undef STORE_MAX
#undef COMP_MIN
#undef COMP_MAX

// 3. Instantiate Axioma_64_128 (int64_t storage, __int128 compute)
#define KERNEL_BITS 64
#define FN(name) name##_64
#define STORE_T int64_t
#define COMP_T __int128
#define EVAL_RET_T __int128
#define TO_COMP(x) ((__int128)(x))
#define STORE_MIN ((__int128)(-9223372036854775807LL) - 1)
#define STORE_MAX ((__int128)9223372036854775807LL)
#define COMP_MIN (-((((__int128)1) << 126) - 1) - 1)
#define COMP_MAX ((((__int128)1) << 126) - 1)
#include "vm_kernel.inc"
#undef KERNEL_BITS
#undef FN
#undef STORE_T
#undef COMP_T
#undef EVAL_RET_T
#undef TO_COMP
#undef STORE_MIN
#undef STORE_MAX
#undef COMP_MIN
#undef COMP_MAX

// 4. Instantiate Axioma_128_256 (__int128 storage, i256_t compute)
#define KERNEL_BITS 128
#define FN(name) name##_128
#define STORE_T __int128
#define COMP_T i256_t
#define EVAL_RET_T __int128
// #define TO_COMP(x) i256_from_i128((__int128)(x))
#define TO_COMP(x) ({ i256_t _t; i256_from_i128(&_t, (__int128)(x)); _t; })
#define STORE_MIN 0
#define STORE_MAX 0
#define COMP_MIN 0
#define COMP_MAX 0
#include "vm_kernel.inc"
#undef KERNEL_BITS
#undef FN
#undef STORE_T
#undef COMP_T
#undef EVAL_RET_T
#undef TO_COMP
#undef STORE_MIN
#undef STORE_MAX
#undef COMP_MIN
#undef COMP_MAX

// Function pointers bound once per world configuration (zero branching during ticks)
static void (*fn_reset_world)(void) = reset_world_32;
static void (*fn_step_tick)(void) = step_tick_32;
static void (*fn_project_render)(int32_t) = project_render_32;

void configure_profile(int32_t storage_bits, int32_t total_slots, int32_t initial_count) {
  g_storage_bits = storage_bits;
  g_total_slots = total_slots;
  g_initial_count = initial_count;

  if (storage_bits == 16) {
    fn_reset_world = reset_world_16;
    fn_step_tick = step_tick_16;
    fn_project_render = project_render_16;
  } else if (storage_bits == 32) {
    fn_reset_world = reset_world_32;
    fn_step_tick = step_tick_32;
    fn_project_render = project_render_32;
  } else if (storage_bits == 64) {
    fn_reset_world = reset_world_64;
    fn_step_tick = step_tick_64;
    fn_project_render = project_render_64;
  } else {
    fn_reset_world = reset_world_128;
    fn_step_tick = step_tick_128;
    fn_project_render = project_render_128;
  }

  fn_reset_world();
}

void reset_world(void) {
  fn_reset_world();
}

void step_tick(void) {
  fn_step_tick();
}

void project_render(int32_t active_lens_idx) {
  fn_project_render(active_lens_idx);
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
uintptr_t ptr_curr_buf(void) { return (uintptr_t)g_curr_raw; }
uintptr_t ptr_entities(void) { return (uintptr_t)g_entities; }
uintptr_t ptr_events(void) { return (uintptr_t)g_events; }
uintptr_t ptr_render_out(void) { return (uintptr_t)g_render_out; }

int32_t get_max_entities(void) { return MAX_ENTITIES; }
int32_t get_entity_count(void) { return g_entity_count; }
int32_t get_event_count(void) { return g_event_count; }
uint32_t get_tick(void) { return g_tick; }
uint64_t get_last_tick_energy(void) { return g_last_tick_energy; }
uint64_t get_total_energy(void) { return g_total_energy; }
