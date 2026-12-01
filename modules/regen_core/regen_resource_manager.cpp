/**************************************************************************/
/*  regen_resource_manager.cpp                                              */
/**************************************************************************/
/*                         This file is part of:                          */
/*                             GODOT ENGINE                               */
/*                        https://godotengine.org                         */
/**************************************************************************/
/* Copyright (c) 2014-present Godot Engine contributors (see AUTHORS.md). */
/* Copyright (c) 2007-2014 Juan Linietsky, Ariel Manzur.                  */
/*                                                                        */
/* Permission is hereby granted, free of charge, to any person obtaining  */
/* a copy of this software and associated documentation files (the        */
/* "Software"), to deal in the Software without restriction, including    */
/* without limitation the rights to use, copy, modify, merge, publish,    */
/* distribute, sublicense, and/or sell copies of the Software, and to     */
/* permit persons to whom the Software is furnished to do so, subject to  */
/* the following conditions:                                              */
/*                                                                        */
/* The above copyright notice and this permission notice shall be         */
/* included in all copies or substantial portions of the Software.        */
/*                                                                        */
/* THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,        */
/* EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF     */
/* MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. */
/* IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY   */
/* CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,   */
/* TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE      */
/* SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.                 */
/**************************************************************************/
#include "regen_resource_manager.h"

#include "core/error/error_macros.h"
#include "core/io/resource_loader.h"
#include "core/object/class_db.h"

void ReGenResourceManager::_bind_methods() {
	ClassDB::bind_method(D_METHOD("load_resource", "path"), &ReGenResourceManager::load_resource);
	ClassDB::bind_method(D_METHOD("get_cached_resource", "path"), &ReGenResourceManager::get_cached_resource);
	ClassDB::bind_method(D_METHOD("unload_resource", "path"), &ReGenResourceManager::unload_resource);
	ClassDB::bind_method(D_METHOD("clear_cache"), &ReGenResourceManager::clear_cache);
	ClassDB::bind_method(D_METHOD("get_cached_resource_count"), &ReGenResourceManager::get_cached_resource_count);
}

Ref<Resource> ReGenResourceManager::load_resource(const String &p_path) {
	ERR_FAIL_COND_V(p_path.is_empty(), Ref<Resource>());

	{
		MutexLock lock(mutex);
		if (cache.has(p_path)) {
			return cache.get(p_path);
		}
	}

	// Resource loading is performed outside the cache lock. A second lookup
	// below resolves concurrent requests for the same path.
	Ref<Resource> loaded = ResourceLoader::load(p_path);
	if (loaded.is_null()) {
		return Ref<Resource>();
	}

	MutexLock lock(mutex);
	if (cache.has(p_path)) {
		return cache.get(p_path);
	}
	cache.insert(p_path, loaded);
	return loaded;
}

Ref<Resource> ReGenResourceManager::get_cached_resource(const String &p_path) const {
	MutexLock lock(mutex);
	if (!cache.has(p_path)) {
		return Ref<Resource>();
	}
	return cache.get(p_path);
}

bool ReGenResourceManager::unload_resource(const String &p_path) {
	MutexLock lock(mutex);
	return cache.erase(p_path);
}

void ReGenResourceManager::clear_cache() {
	MutexLock lock(mutex);
	cache.clear();
}

int ReGenResourceManager::get_cached_resource_count() const {
	MutexLock lock(mutex);
	return static_cast<int>(cache.size());
}
