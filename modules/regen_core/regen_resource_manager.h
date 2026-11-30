/**************************************************************************/
/*  regen_resource_manager.h                                              */
/**************************************************************************/
/* ReGen Engine resource cache facade.                                    */
/* Copyright (c) 2026 ReGen contributors.                                 */
/* Distributed under the MIT License.                                     */
/**************************************************************************/

#pragma once

#include "core/io/resource.h"
#include "core/os/mutex.h"
#include "core/object/ref_counted.h"
#include "core/templates/hash_map.h"

class ReGenResourceManager : public RefCounted {
	GDCLASS(ReGenResourceManager, RefCounted);

	Mutex mutex;
	HashMap<String, Ref<Resource>> cache;

protected:
	static void _bind_methods();

public:
	Ref<Resource> load_resource(const String &p_path);
	Ref<Resource> get_cached_resource(const String &p_path) const;
	bool unload_resource(const String &p_path);
	void clear_cache();
	int get_cached_resource_count() const;
};
