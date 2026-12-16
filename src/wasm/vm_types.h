#ifndef AXIOMA_VM_TYPES_H
#define AXIOMA_VM_TYPES_H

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

#endif
