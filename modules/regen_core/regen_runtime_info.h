/**************************************************************************/
/*  regen_runtime_info.h                                                  */
/**************************************************************************/
/* ReGen Engine runtime identity API.                                    */
/* Copyright (c) 2026 ReGen contributors.                                */
/* Distributed under the MIT License.                                    */
/**************************************************************************/

#pragma once

#include "core/object/ref_counted.h"

class ReGenRuntimeInfo : public RefCounted {
    GDCLASS(ReGenRuntimeInfo, RefCounted);

protected:
    static void _bind_methods();

public:
    String get_product_name() const;
    String get_product_version() const;
    String get_upstream_name() const;
    String get_upstream_version() const;
};
